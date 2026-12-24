// Roda tudo sem Docker: Postgres em memória a apresentação numa porta e o cardápio na seguinte. Só para desenvolvimento.
const path = require('node:path');
const express = require('express');
const { PGlite } = require('@electric-sql/pglite');
const { criarApp } = require('./app');
const { prepararBanco } = require('./banco');

const porta = Number(process.env.PORT) || 8080;
(async () => {
    const banco = new PGlite();
    await prepararBanco(banco);
    const site = express();
    site.get('/js/ambiente.js', (req, res) => res.type('js').send('export const DEMONSTRACAO = false;'));
    site.use(express.static(path.join(__dirname, '../frontend')));
    site.use(criarApp({ banco, senhaAdmin: process.env.SENHA_DA_LOJA || 'acai-local' }));
    site.listen(porta + 1, '127.0.0.1', () =>
        console.log(`Cardápio em http://localhost:${porta + 1} e painel em /painel.html`),
    );
    express()
        .use(express.static(path.join(__dirname, '../landing')))
        .listen(porta, '127.0.0.1', () => console.log(`Apresentação em http://localhost:${porta}`));
})();
