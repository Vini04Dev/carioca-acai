const express = require('express');
const cors = require('cors');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const { Pool } = require('pg');

const app = express();
const port = 3000;

// ================================================================
// BANCO DE DADOS (com retry)
// ================================================================
const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'postgres',
    database: 'carioca',
    connectionTimeoutMillis: 5000,
});

// Função para tentar conectar ao banco com retry
async function connectWithRetry(maxRetries = 10, delay = 2000) {
    for (let i = 0; i < maxRetries; i++) {
        try {
            await pool.query('SELECT 1');
            console.log('Conectado ao PostgreSQL!');
            return true;
        } catch (err) {
            console.log(`Tentativa ${i + 1}/${maxRetries} - Aguardando banco...`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    console.log('❌ Falha ao conectar ao banco após várias tentativas');
    return false;
}

// Criar tabela
async function initDb() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS pedidos (
                id SERIAL PRIMARY KEY,
                itens JSONB,
                total DECIMAL(10,2),
                created_at TIMESTAMP DEFAULT NOW()
            )
        `);
        console.log('Tabela pedidos criada/verificada');
    } catch (err) {
        console.error('Erro ao criar tabela:', err.message);
    }
}

// ================================================================
// SWAGGER
// ================================================================
const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Carioca Açaí API',
            version: '1.0.0',
            description: 'API para salvar pedidos'
        },
        servers: [{ url: 'http://localhost:8080' }]
    },
    apis: ['./server.js']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ================================================================
// MIDDLEWARES
// ================================================================
app.use(cors());
app.use(express.json());

// ================================================================
// ROTAS
// ================================================================

/**
 * @swagger
 * /pedidos:
 *   post:
 *     summary: Salva um pedido
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               itens: { type: array }
 *               total: { type: number }
 *     responses:
 *       201:
 *         description: Pedido salvo
 */
app.post('/pedidos', async (req, res) => {
    try {
        const { itens, total } = req.body;
        
        const result = await pool.query(
            `INSERT INTO pedidos (itens, total) VALUES ($1, $2) RETURNING id`,
            [JSON.stringify(itens), total]
        );
        
        res.status(201).json({
            success: true,
            message: 'Pedido salvo!',
            pedido_id: result.rows[0].id
        });
    } catch (error) {
        console.error('Erro:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @swagger
 * /pedidos:
 *   get:
 *     summary: Lista todos os pedidos
 *     responses:
 *       200:
 *         description: Lista de pedidos
 */
app.get('/pedidos', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM pedidos ORDER BY created_at DESC');
        res.json({ success: true, data: result.rows });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ================================================================
// INICIAR SERVIDOR
// ================================================================
async function startServer() {
    const dbConnected = await connectWithRetry();
    if (dbConnected) {
        await initDb();
    } else {
        console.log('⚠️ Servidor iniciando sem banco de dados!');
    }
    
    app.listen(port, () => {
        console.log(`API rodando em http://localhost:${port}`);
        console.log(`Swagger: http://localhost:${port}/api-docs`);
    });
}

startServer();