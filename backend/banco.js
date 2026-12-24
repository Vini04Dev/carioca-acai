// Tabelas do Postgres, carga do cardápio inicial e gravação.
const { configInicial, opcoesIniciais, produtosIniciais } = require('../frontend/js/dados-iniciais.js');

const TABELAS = `
    CREATE TABLE IF NOT EXISTS config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        dados JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS produtos (
        id SERIAL PRIMARY KEY,
        nome TEXT NOT NULL,
        descricao TEXT NOT NULL,
        imagem TEXT NOT NULL,
        ativo BOOLEAN NOT NULL,
        variacoes JSONB NOT NULL,
        grupos JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS opcoes (
        id SERIAL PRIMARY KEY,
        grupo TEXT NOT NULL,
        nome TEXT NOT NULL,
        preco INTEGER NOT NULL CHECK (preco >= 0),
        disponivel BOOLEAN NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pedidos (
        id SERIAL PRIMARY KEY,
        chave UUID NOT NULL UNIQUE,
        cliente TEXT NOT NULL,
        tipo TEXT NOT NULL,
        endereco TEXT NOT NULL,
        observacao TEXT NOT NULL,
        pagamento TEXT NOT NULL,
        itens JSONB NOT NULL,
        total INTEGER NOT NULL CHECK (total > 0),
        status TEXT NOT NULL DEFAULT 'novo',
        motivo TEXT NOT NULL DEFAULT '',
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
`;

/** Grava uma linha e devolve o resultado. Tabela e colunas vêm sempre do código, nunca da requisição. */
async function salvar(banco, tabela, dados, id) {
    const colunas = Object.keys(dados);
    const valores = Object.values(dados).map((v) => (typeof v === 'object' ? JSON.stringify(v) : v));
    const marcas = colunas.map((_, i) => `$${i + 1}`);
    const sql =
        id === undefined
            ? `INSERT INTO ${tabela} (${colunas}) VALUES (${marcas}) RETURNING *`
            : `UPDATE ${tabela} SET ${colunas.map((c, i) => `${c} = ${marcas[i]}`)} WHERE id = $${colunas.length + 1} RETURNING *`;
    const { rows } = await banco.query(sql, id === undefined ? valores : [...valores, id]);
    return rows[0];
}

/** Cria o que falta e, só na primeira vez, grava o cardápio inicial. */
async function criarTabelas(banco) {
    for (const comando of TABELAS.split(';').filter((c) => c.trim())) await banco.query(comando);
    const { rows } = await banco.query('SELECT 1 FROM config');
    if (rows.length) return;
    for (const p of produtosIniciais) await salvar(banco, 'produtos', p);
    for (const o of opcoesIniciais) await salvar(banco, 'opcoes', o);
    // Por último: marca que o cardápio inicial já foi gravado.
    await salvar(banco, 'config', { id: 1, dados: configInicial });
}

/** Espera o Postgres responder antes de criar as tabelas. Desiste depois das tentativas. */
async function prepararBanco(banco, { tentativas = 10, espera = 2000 } = {}) {
    for (let i = 1; ; i++) {
        try {
            await banco.query('SELECT 1');
            break;
        } catch (falha) {
            if (i >= tentativas) throw falha;
            console.log(`Tentativa ${i}/${tentativas}: aguardando o banco...`);
            await new Promise((resolve) => setTimeout(resolve, espera));
        }
    }
    await criarTabelas(banco);
}

module.exports = { prepararBanco, salvar };
