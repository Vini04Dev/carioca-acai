// Início da API em produção: lê o .env, conecta no Postgres e só então abre a porta.
const { Pool } = require('pg');
const { criarApp } = require('./app');
const { prepararBanco } = require('./banco');

const porta = Number(process.env.PORT) || 3000;
const banco = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionTimeoutMillis: 5000,
});
// Sem este ouvinte, uma queda do Postgres derruba o processo inteiro.
banco.on('error', (falha) => console.error('Conexão com o banco caiu:', falha.message));

prepararBanco(banco)
    .then(() => {
        criarApp({ banco, senhaAdmin: process.env.SENHA_DA_LOJA }).listen(porta, () => {
            console.log(`API rodando na porta ${porta}`);
        });
    })
    .catch((falha) => {
        console.error('Banco indisponível:', falha.message);
        process.exit(1);
    });
