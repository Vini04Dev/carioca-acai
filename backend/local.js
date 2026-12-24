// Para desenvolver: o site com Postgres em memória, sem instalar banco. Tudo se perde ao fechar.
// Com --demonstracao, sobe só as páginas e a loja fica no navegador.
const { prepararBanco } = require('./banco');
const { criarSite } = require('./site');

const porta = Number(process.env.PORT) || 8080;
const demonstracao = process.argv.includes('--demonstracao');

(async () => {
    let banco;
    if (!demonstracao) {
        const { PGlite } = require('@electric-sql/pglite');
        banco = new PGlite();
        await prepararBanco(banco);
    }
    const senhaAdmin = process.env.SENHA_DA_LOJA || 'acai-local';
    criarSite({ banco, senhaAdmin, demonstracao }).listen(porta, '127.0.0.1', () => {
        const endereco = `http://localhost:${porta}`;
        console.log(`Apresentação: ${endereco}`);
        console.log(`Cardápio:     ${endereco}/cardapio/`);
        console.log(`Painel:       ${endereco}/cardapio/painel.html`);
    });
})();
