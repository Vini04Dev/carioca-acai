const { createHash, timingSafeEqual } = require('node:crypto');
const path = require('node:path');
const express = require('express');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const { validarPedido } = require('./pedido');

const resumo = (valor) => createHash('sha256').update(valor).digest();

/** Só deixa passar quem envia o token da loja. Sem token configurado, ninguém entra. */
function exigirToken(tokenAdmin) {
    return (req, res, next) => {
        const recebido = (req.get('authorization') || '').replace(/^Bearer /, '');
        if (!tokenAdmin || !timingSafeEqual(resumo(recebido), resumo(tokenAdmin))) {
            return res.status(401).json({ error: 'Acesso restrito à loja.' });
        }
        next();
    };
}

function criarApp({ banco, tokenAdmin }) {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '50kb' }));

    const documentacao = swaggerJsdoc({
        definition: {
            openapi: '3.0.0',
            info: { title: 'Carioca Açaí API', version: '1.1.0', description: 'API para salvar pedidos' },
            servers: [{ url: '/api' }],
            components: { securitySchemes: { loja: { type: 'http', scheme: 'bearer' } } },
        },
        apis: [path.join(__dirname, 'app.js')],
    });
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(documentacao));

    /**
     * @swagger
     * /saude:
     *   get:
     *     summary: Informa se a API alcança o banco
     *     responses:
     *       200: { description: Tudo certo }
     *       503: { description: Banco fora do ar }
     */
    app.get('/api/saude', async (req, res) => {
        try {
            await banco.query('SELECT 1');
            res.json({ ok: true });
        } catch {
            res.status(503).json({ ok: false });
        }
    });

    /**
     * @swagger
     * /pedidos:
     *   post:
     *     summary: Salva um pedido e calcula o total
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [itens]
     *             properties:
     *               itens:
     *                 type: array
     *                 items:
     *                   type: object
     *                   required: [nome, quantidade, preco]
     *                   properties:
     *                     nome: { type: string }
     *                     quantidade: { type: integer }
     *                     preco: { type: number }
     *                     descricao: { type: string }
     *     responses:
     *       201: { description: Pedido salvo }
     *       400: { description: Pedido inválido }
     */
    app.post('/api/pedidos', async (req, res, next) => {
        const { erro, itens, total } = validarPedido(req.body);
        if (erro) return res.status(400).json({ error: erro });
        try {
            const { rows } = await banco.query(
                'INSERT INTO pedidos (itens, total) VALUES ($1, $2) RETURNING id',
                [JSON.stringify(itens), total],
            );
            res.status(201).json({ success: true, message: 'Pedido salvo!', pedido_id: rows[0].id, total });
        } catch (falha) {
            next(falha);
        }
    });

    /**
     * @swagger
     * /pedidos:
     *   get:
     *     summary: Lista os 100 pedidos mais recentes (só a loja)
     *     security: [{ loja: [] }]
     *     responses:
     *       200: { description: Lista de pedidos }
     *       401: { description: Token ausente ou errado }
     */
    app.get('/api/pedidos', exigirToken(tokenAdmin), async (req, res, next) => {
        try {
            const { rows } = await banco.query('SELECT * FROM pedidos ORDER BY created_at DESC, id DESC LIMIT 100');
            res.json({ success: true, data: rows });
        } catch (falha) {
            next(falha);
        }
    });

    app.use((falha, req, res, next) => {
        if (res.headersSent) return next(falha);
        if (falha.status >= 400 && falha.status < 500) {
            return res.status(falha.status).json({ error: 'Pedido em formato inválido.' });
        }
        console.error('Erro:', falha);
        res.status(500).json({ error: 'Não foi possível concluir. Tente de novo.' });
    });

    return app;
}

module.exports = { criarApp };
