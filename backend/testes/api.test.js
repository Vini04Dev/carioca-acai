const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { criarApp } = require('../app');
const { prepararBanco } = require('../banco');

let banco, servidor, base;
const item = { nome: 'Açaí 500ml', quantidade: 2, preco: 21.1, descricao: 'Nutella' };
const enviar = (corpo) => fetch(`${base}/pedidos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
});
const abrir = (app) => new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });

before(async () => {
    banco = new PGlite();
    await prepararBanco(banco);
    servidor = await abrir(criarApp({ banco, tokenAdmin: 'token-de-teste' }));
    base = `http://127.0.0.1:${servidor.address().port}/api`;
});
after(async () => { servidor.close(); await banco.close(); });

test('salva o pedido e calcula o total, ignorando o do navegador', async () => {
    const resposta = await enviar({ itens: [item, { nome: 'Pudim', quantidade: 1, preco: 8 }], total: 1 });
    assert.equal(resposta.status, 201);
    const { pedido_id, total } = await resposta.json();
    assert.equal(total, 50.2);
    const { rows } = await banco.query('SELECT * FROM pedidos WHERE id = $1', [pedido_id]);
    assert.equal(Number(rows[0].total), 50.2);
    assert.equal(rows[0].itens[0].nome, 'Açaí 500ml');
});

test('recusa pedidos inválidos', async () => {
    const invalidos = [
        {}, { itens: [] }, { itens: 'x' }, { itens: [null] },
        { itens: [{ ...item, nome: ' ' }] },
        { itens: [{ ...item, quantidade: 0 }] },
        { itens: [{ ...item, quantidade: 1.5 }] },
        { itens: [{ ...item, preco: -1 }] },
        { itens: [{ ...item, preco: '21' }] },
        { itens: [{ ...item, descricao: 'a'.repeat(501) }] },
        { itens: Array(51).fill(item) },
        { itens: [{ ...item, quantidade: 100, preco: 5000 }] },
    ];
    for (const corpo of invalidos) assert.equal((await enviar(corpo)).status, 400, JSON.stringify(corpo).slice(0, 80));
    assert.equal((await enviar('{quebrado')).status, 400);
});

test('só a loja lista os pedidos', async () => {
    assert.equal((await fetch(`${base}/pedidos`)).status, 401);
    assert.equal((await fetch(`${base}/pedidos`, { headers: { Authorization: 'Bearer errado' } })).status, 401);
    const certo = await fetch(`${base}/pedidos`, { headers: { Authorization: 'Bearer token-de-teste' } });
    assert.equal(certo.status, 200);
    assert.ok((await certo.json()).data.length >= 1);
});

test('sem token configurado, a lista fica fechada', async () => {
    const s = await abrir(criarApp({ banco }));
    const r = await fetch(`http://127.0.0.1:${s.address().port}/api/pedidos`, { headers: { Authorization: 'Bearer ' } });
    s.close();
    assert.equal(r.status, 401);
});

test('falha do banco não vaza detalhes', async (t) => {
    t.mock.method(console, 'error', () => {});
    const s = await abrir(criarApp({ banco: { query: async () => { throw new Error('senha-interna'); } } }));
    const url = `http://127.0.0.1:${s.address().port}/api`;
    const r = await fetch(`${url}/pedidos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itens: [item] }) });
    assert.equal(r.status, 500);
    assert.ok(!(await r.text()).includes('senha-interna'));
    assert.equal((await fetch(`${url}/saude`)).status, 503);
    s.close();
});

test('documentação lista as rotas', async () => {
    const r = await fetch(`${base}/docs/swagger-ui-init.js`);
    assert.equal(r.status, 200);
    const texto = await r.text();
    assert.ok(texto.includes('/pedidos') && texto.includes('/saude'));
});
