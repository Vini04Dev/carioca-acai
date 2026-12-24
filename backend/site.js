// O site inteiro num endereço só: apresentação em /, cardápio em /cardapio e API em /api.
const path = require('node:path');
const express = require('express');
const { criarApp } = require('./app');

const pasta = (nome) => express.static(path.join(__dirname, '..', nome));

/** Junta as páginas e a API. Na demonstração não há banco: a loja fica no navegador de quem visita. */
function criarSite({ banco, senhaAdmin, proxies, demonstracao = false }) {
    const site = express();
    site.disable('x-powered-by');
    if (!demonstracao) {
        // O arquivo da pasta liga a demonstração. Aqui há API, então ele responde desligado.
        site.get('/cardapio/js/ambiente.js', (req, res) => res.type('js').send('export const DEMONSTRACAO = false;'));
    }
    site.use('/cardapio', pasta('frontend'));
    site.use(pasta('landing'));
    if (!demonstracao) site.use(criarApp({ banco, senhaAdmin, proxies }));
    return site;
}

module.exports = { criarSite };
