// Testes da API inteira, com Postgres em memória e chamadas HTTP de verdade.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { criarApp } = require('../app');
const { prepararBanco } = require('../banco');

let banco, servidor, base, cookie, cardapio;
const sempreAberta = Array(7).fill({ aberto: true, abre: '00:00', fecha: '00:00' });
const abrir = (app) =>
    new Promise((ok) => {
        const s = app.listen(0, '127.0.0.1', () => ok(s));
    });
async function chamar(metodo, caminho, corpo, sessao = cookie) {
    const r = await fetch(base + caminho, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...(sessao && { cookie: sessao }) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: r.status, corpo: await r.json(), cookie: r.headers.get('set-cookie') };
}
const opcao = (nome) => cardapio.opcoes.find((o) => o.nome === nome);
const pedido = (extra = {}) => ({
    cliente: 'Cliente Teste',
    tipo: 'retirada',
    pagamento: 'pix',
    itens: [{ produto: 1, variacao: '550 ml', opcoes: [opcao('Banana').id], quantidade: 1 }],
    ...extra,
});

before(async () => {
    banco = new PGlite();
    await prepararBanco(banco);
    servidor = await abrir(criarApp({ banco, senhaAdmin: 'senha-de-teste' }));
    base = `http://127.0.0.1:${servidor.address().port}/api`;
    const entrada = await chamar('POST', '/loja/entrar', { senha: 'senha-de-teste' });
    assert.match(entrada.cookie, /HttpOnly.*SameSite=Strict/);
    cookie = entrada.cookie.split(';')[0];
    assert.equal((await chamar('PUT', '/loja/config', { pausada: false, horarios: sempreAberta })).status, 200);
    cardapio = (await chamar('GET', '/cardapio')).corpo;
});
after(async () => {
    servidor.close();
    await banco.close();
});

test('preparar o banco de novo não duplica o cardápio', async () => {
    await prepararBanco(banco);
    assert.equal((await chamar('GET', '/cardapio')).corpo.produtos.length, cardapio.produtos.length);
});

test('o servidor calcula o preço e ignora o que o navegador manda', async () => {
    const opcoes = ['Kiwi', 'Mel', 'Aveia', 'Confete', 'Granola', 'Nutella'].map((n) => opcao(n).id);
    const r = await chamar(
        'POST',
        '/pedidos',
        pedido({ total: 1, itens: [{ produto: 1, variacao: '550 ml', opcoes, quantidade: 2, preco: 1 }] }),
    );
    assert.equal(r.status, 201);
    assert.equal(r.corpo.total, (2100 + 300 + 600) * 2);
});

test('o cliente acompanha o pedido pela chave, sem ver o endereço', async () => {
    const { corpo } = await chamar('POST', '/pedidos', pedido({ tipo: 'entrega', endereco: 'Rua de Teste, 10' }));
    const visto = await chamar('GET', `/pedidos/${corpo.chave}`, undefined, null);
    assert.equal(visto.corpo.status, 'novo');
    assert.ok(!JSON.stringify(visto.corpo).includes('Rua de Teste'));
    assert.equal((await chamar('GET', `/pedidos/${corpo.id}`)).status, 404);
});

test('recusa pedidos inválidos', async () => {
    const item = pedido().itens[0];
    const invalidos = [
        {},
        pedido({ itens: [] }),
        pedido({ itens: [null] }),
        pedido({ cliente: ' ' }),
        pedido({ tipo: 'entrega' }),
        pedido({ pagamento: 'toString' }),
        pedido({ itens: [{ ...item, produto: 999 }] }),
        pedido({ itens: [{ ...item, variacao: '1 litro' }] }),
        pedido({ itens: [{ ...item, quantidade: 1.5 }] }),
        pedido({ itens: [{ ...item, opcoes: [] }] }),
        pedido({ itens: [{ ...item, opcoes: [item.opcoes[0], item.opcoes[0]] }] }),
        pedido({ itens: [{ ...item, opcoes: [opcao('Mamão').id] }] }),
        pedido({ itens: Array(31).fill(item) }),
        pedido({ itens: Array(5).fill({ ...item, quantidade: 50 }) }),
    ];
    for (const corpo of invalidos)
        assert.equal((await chamar('POST', '/pedidos', corpo)).status, 400, JSON.stringify(corpo).slice(0, 120));
});

test('tudo da loja exige a senha', async () => {
    for (const [metodo, caminho] of [
        ['GET', '/loja/pedidos'],
        ['GET', '/loja/cardapio'],
        ['GET', '/loja/resumo?dias=1'],
        ['PUT', '/loja/pedidos/1'],
        ['POST', '/loja/produtos'],
        ['DELETE', '/loja/opcoes/1'],
        ['PUT', '/loja/config'],
    ]) {
        assert.equal((await chamar(metodo, caminho, metodo === 'GET' ? undefined : {}, null)).status, 401, caminho);
    }
});

test('o dono aceita, avança e não volta atrás', async () => {
    const { corpo } = await chamar('POST', '/pedidos', pedido());
    const mudar = (dados) => chamar('PUT', `/loja/pedidos/${corpo.id}`, dados);
    assert.equal((await mudar({ status: 'concluido' })).status, 400);
    for (const status of ['aceito', 'pronto', 'concluido'])
        assert.equal((await mudar({ status })).corpo.status, status);
    assert.equal((await mudar({ status: 'novo' })).status, 400);
});

test('o resumo soma só o que a loja aceitou', async () => {
    const ver = async () => (await chamar('GET', '/loja/resumo?dias=7')).corpo;
    const antes = await ver();
    const { corpo } = await chamar('POST', '/pedidos', pedido());
    assert.equal((await ver()).quantidade, antes.quantidade);
    await chamar('PUT', `/loja/pedidos/${corpo.id}`, { status: 'aceito' });
    const depois = await ver();
    assert.equal(depois.quantidade, antes.quantidade + 1);
    assert.equal(depois.total, antes.total + 2100);
    assert.equal(depois.porDia.length, 7);
    for (const ruim of ['', '?dias=2', '?dias=toString'])
        assert.equal((await chamar('GET', `/loja/resumo${ruim}`)).status, 400, ruim);
});

test('recusar pede um motivo, que o cliente vê', async () => {
    const { corpo } = await chamar('POST', '/pedidos', pedido());
    assert.equal((await chamar('PUT', `/loja/pedidos/${corpo.id}`, { status: 'recusado' })).status, 400);
    await chamar('PUT', `/loja/pedidos/${corpo.id}`, { status: 'recusado', motivo: 'Acabou o açaí' });
    assert.equal((await chamar('GET', `/pedidos/${corpo.chave}`)).corpo.motivo, 'Acabou o açaí');
});

test('acompanhamento que acabou não pode ser pedido', async () => {
    const banana = opcao('Banana');
    await chamar('PUT', `/loja/opcoes/${banana.id}`, { ...banana, disponivel: false });
    const r = await chamar('POST', '/pedidos', pedido());
    assert.equal(r.status, 400);
    assert.match(r.corpo.erro, /Banana acabou/);
    await chamar('PUT', `/loja/opcoes/${banana.id}`, banana);
});

test('o dono cadastra, tira de venda e exclui um produto', async () => {
    const novo = {
        nome: 'Vitamina',
        descricao: '',
        imagem: 'img/acai.webp',
        variacoes: [{ nome: '400 ml', preco: 1500 }],
        grupos: [],
        ativo: true,
    };
    const { status, corpo } = await chamar('POST', '/loja/produtos', novo);
    assert.equal(status, 201);
    const naVitrine = async () => (await chamar('GET', '/cardapio')).corpo.produtos.some((p) => p.id === corpo.id);
    assert.ok(await naVitrine());
    await chamar('PUT', `/loja/produtos/${corpo.id}`, { ...novo, ativo: false });
    assert.ok(!(await naVitrine()));
    assert.equal((await chamar('DELETE', `/loja/produtos/${corpo.id}`)).status, 200);
    assert.equal((await chamar('PUT', `/loja/produtos/${corpo.id}`, novo)).status, 404);
    for (const ruim of [
        { nome: '' },
        { variacoes: [] },
        { variacoes: [{ nome: 'P', preco: 0 }] },
        { grupos: ['x'] },
        { imagem: 'javascript:alert(1)' },
    ]) {
        assert.equal((await chamar('POST', '/loja/produtos', { ...novo, ...ruim })).status, 400, JSON.stringify(ruim));
    }
});

test('loja pausada não recebe pedidos', async () => {
    await chamar('PUT', '/loja/config', { pausada: true, horarios: sempreAberta });
    assert.equal((await chamar('POST', '/pedidos', pedido())).status, 400);
    await chamar('PUT', '/loja/config', { pausada: false, horarios: sempreAberta });
});

test('senha errada trava depois de dez tentativas; sem senha configurada ninguém entra', async () => {
    const s = await abrir(criarApp({ banco, senhaAdmin: 'certa' }));
    const semSenha = await abrir(criarApp({ banco }));
    const tentar = async (srv, corpo) =>
        (
            await fetch(`http://127.0.0.1:${srv.address().port}/api/loja/entrar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(corpo),
            })
        ).status;
    for (let i = 0; i < 10; i++) assert.equal(await tentar(s, { senha: 'errada' }), 401);
    assert.equal(await tentar(s, { senha: 'certa' }), 429);
    assert.equal(await tentar(semSenha, {}), 401);
    s.close();
    semSenha.close();
});

test('falha do banco não vaza detalhes', async (t) => {
    t.mock.method(console, 'error', () => {});
    const s = await abrir(
        criarApp({
            banco: {
                query: async () => {
                    throw new Error('senha-interna');
                },
            },
        }),
    );
    const url = `http://127.0.0.1:${s.address().port}/api`;
    const r = await fetch(`${url}/cardapio`);
    assert.equal(r.status, 500);
    assert.ok(!(await r.text()).includes('senha-interna'));
    assert.equal((await fetch(`${url}/saude`)).status, 503);
    s.close();
});
