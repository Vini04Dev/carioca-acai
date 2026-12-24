// As rotas da API. Recebe o banco e a senha de fora, para os testes usarem um banco em memória.
const { randomUUID } = require('node:crypto');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const regras = require('../frontend/js/regras.js');
const { grupos } = require('../frontend/js/dados-iniciais.js');
const { salvar } = require('./banco');
const { criarSessoes } = require('./sessao');
const documentacao = require('./documentacao');

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Monta o Express: rotas do cliente, rotas da loja (com sessão) e o tratamento de erros. */
function criarApp({ banco, senhaAdmin, proxies = 0 }) {
    const app = express();
    app.disable('x-powered-by');
    // Quantos servidores a hospedagem põe na frente. Errar para mais deixa o visitante fingir outro IP.
    app.set('trust proxy', proxies);
    app.use(express.json({ limit: '400kb' }));

    const lerCardapio = async () => {
        const [produtos, opcoes] = await Promise.all([
            banco.query('SELECT * FROM produtos ORDER BY id'),
            banco.query('SELECT * FROM opcoes ORDER BY id'),
        ]);
        return { produtos: produtos.rows, opcoes: opcoes.rows, grupos };
    };
    const lerConfig = async () => (await banco.query('SELECT dados FROM config')).rows[0].dados;
    const rota = (tarefa) => (req, res, next) => tarefa(req, res).catch(next);
    const naoExiste = (res) => res.status(404).json({ erro: 'Não encontrado.' });

    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(documentacao));

    app.get('/api/saude', async (req, res) => {
        try {
            await banco.query('SELECT 1');
            res.json({ ok: true });
        } catch {
            res.status(503).json({ ok: false });
        }
    });

    // ---------- Cliente ----------

    app.get(
        '/api/cardapio',
        rota(async (req, res) => {
            const [cardapio, config] = await Promise.all([lerCardapio(), lerConfig()]);
            res.json({ ...cardapio, produtos: cardapio.produtos.filter((p) => p.ativo), config });
        }),
    );

    app.post(
        '/api/pedidos',
        rota(async (req, res) => {
            const [cardapio, config] = await Promise.all([lerCardapio(), lerConfig()]);
            const pedido = regras.montarPedido(cardapio, config, req.body);
            const { id, chave, total } = await salvar(banco, 'pedidos', { ...pedido, chave: randomUUID() });
            res.status(201).json({ id, chave, total });
        }),
    );

    // A chave é aleatória: só quem fez o pedido consegue acompanhar. O endereço não volta.
    app.get(
        '/api/pedidos/:chave',
        rota(async (req, res) => {
            if (!UUID.test(req.params.chave)) return naoExiste(res);
            const { rows } = await banco.query(
                'SELECT id, cliente, tipo, pagamento, itens, total, status, motivo, criado_em FROM pedidos WHERE chave = $1',
                [req.params.chave],
            );
            return rows[0] ? res.json(rows[0]) : naoExiste(res);
        }),
    );

    // ---------- Loja ----------

    const sessoes = criarSessoes(senhaAdmin);
    app.post('/api/loja/entrar', sessoes.entrar);
    app.post('/api/loja/sair', sessoes.sair);

    const loja = express.Router();
    app.use('/api/loja', sessoes.exigir, loja);
    loja.param('id', (req, res, next, id) => (/^\d{1,9}$/.test(id) ? next() : naoExiste(res)));

    loja.get(
        '/cardapio',
        rota(async (req, res) => {
            const [cardapio, config] = await Promise.all([lerCardapio(), lerConfig()]);
            res.json({ ...cardapio, config });
        }),
    );

    loja.get(
        '/pedidos',
        rota(async (req, res) => {
            const { rows } = await banco.query('SELECT * FROM pedidos ORDER BY id DESC LIMIT 100');
            res.json(rows);
        }),
    );

    loja.get(
        '/resumo',
        rota(async (req, res) => {
            const dias = regras.lerPeriodo(req.query.dias);
            const { rows } = await banco.query(
                'SELECT total, status, itens, pagamento, tipo, criado_em FROM pedidos WHERE criado_em >= $1',
                [regras.inicioDasVendas(dias).toISOString()],
            );
            res.json(regras.resumirVendas(rows, dias));
        }),
    );

    loja.put(
        '/pedidos/:id',
        rota(async (req, res) => {
            const { rows } = await banco.query('SELECT status FROM pedidos WHERE id = $1', [req.params.id]);
            if (!rows[0]) return naoExiste(res);
            const { status, motivo } = regras.validarMudanca(rows[0].status, req.body);
            // O status antigo no WHERE impede que dois aparelhos mudem o mesmo pedido ao mesmo tempo.
            const mudou = await banco.query(
                'UPDATE pedidos SET status = $1, motivo = $2 WHERE id = $3 AND status = $4 RETURNING *',
                [status, motivo, req.params.id, rows[0].status],
            );
            if (!mudou.rows[0])
                return res.status(409).json({ erro: 'Este pedido já foi atualizado em outro aparelho.' });
            res.json(mudou.rows[0]);
        }),
    );

    for (const [tabela, validar] of [
        ['produtos', regras.validarProduto],
        ['opcoes', regras.validarOpcao],
    ]) {
        loja.post(
            `/${tabela}`,
            rota(async (req, res) => {
                res.status(201).json(await salvar(banco, tabela, validar(req.body, grupos)));
            }),
        );
        loja.put(
            `/${tabela}/:id`,
            rota(async (req, res) => {
                const linha = await salvar(banco, tabela, validar(req.body, grupos), req.params.id);
                return linha ? res.json(linha) : naoExiste(res);
            }),
        );
        loja.delete(
            `/${tabela}/:id`,
            rota(async (req, res) => {
                const { rows } = await banco.query(`DELETE FROM ${tabela} WHERE id = $1 RETURNING id`, [req.params.id]);
                return rows[0] ? res.json({ ok: true }) : naoExiste(res);
            }),
        );
    }

    loja.put(
        '/config',
        rota(async (req, res) => {
            const { dados } = await salvar(banco, 'config', { dados: regras.validarConfig(req.body) }, 1);
            res.json(dados);
        }),
    );

    app.use('/api', (req, res) => naoExiste(res));

    app.use((falha, req, res, next) => {
        if (res.headersSent) return next(falha);
        if (falha instanceof regras.Invalido) return res.status(400).json({ erro: falha.message });
        if (falha.status >= 400 && falha.status < 500)
            return res.status(falha.status).json({ erro: 'Dados em formato inválido.' });
        console.error('Erro:', falha);
        res.status(500).json({ erro: 'Não foi possível concluir. Tente de novo.' });
    });

    return app;
}

module.exports = { criarApp };
