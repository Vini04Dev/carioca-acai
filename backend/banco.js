const CRIAR_TABELA = `
    CREATE TABLE IF NOT EXISTS pedidos (
        id SERIAL PRIMARY KEY,
        itens JSONB,
        total DECIMAL(10,2),
        created_at TIMESTAMP DEFAULT NOW()
    )
`;

/** Espera o Postgres responder e garante a tabela. Desiste depois das tentativas. */
async function prepararBanco(banco, { tentativas = 10, espera = 2000 } = {}) {
    for (let i = 1; ; i++) {
        try {
            await banco.query(CRIAR_TABELA);
            return;
        } catch (falha) {
            if (i >= tentativas) throw falha;
            console.log(`Tentativa ${i}/${tentativas}: aguardando o banco...`);
            await new Promise((resolve) => setTimeout(resolve, espera));
        }
    }
}

module.exports = { prepararBanco };
