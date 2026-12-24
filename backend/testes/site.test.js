// Testes do site montado: cada parte no seu endereço, com e sem a demonstração.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { criarSite } = require('../site');

async function visitar(opcoes, tarefa) {
    const servidor = await new Promise((ok) => {
        const s = criarSite(opcoes).listen(0, '127.0.0.1', () => ok(s));
    });
    try {
        await tarefa((caminho) => fetch(`http://127.0.0.1:${servidor.address().port}${caminho}`));
    } finally {
        servidor.close();
    }
}

test('apresentação, cardápio e API ficam no mesmo endereço', () =>
    visitar({ banco: { query: async () => ({ rows: [] }) }, senhaAdmin: 'senha-de-teste' }, async (abrir) => {
        assert.match(await (await abrir('/')).text(), /<canvas id="rio"/);
        assert.match(await (await abrir('/cardapio/')).text(), /id="produtos"/);
        assert.match(await (await abrir('/cardapio/js/ambiente.js')).text(), /DEMONSTRACAO = false/);
        assert.deepEqual(await (await abrir('/api/saude')).json(), { ok: true });
        assert.equal((await abrir('/api/loja/pedidos')).status, 401);
    }));

test('na demonstração não existe API', () =>
    visitar({ demonstracao: true }, async (abrir) => {
        assert.match(await (await abrir('/cardapio/js/ambiente.js')).text(), /DEMONSTRACAO = true/);
        assert.equal((await abrir('/api/saude')).status, 404);
    }));

test('o código da API e o .env não são servidos', () =>
    visitar({ demonstracao: true }, async (abrir) => {
        for (const caminho of ['/backend/app.js', '/.env', '/cardapio/..%2f.env', '/..%2fbackend%2fapp.js']) {
            assert.ok((await abrir(caminho)).status >= 400, caminho);
        }
    }));
