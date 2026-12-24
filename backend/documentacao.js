// Descrição da API no formato OpenAPI, mostrada em /api/docs.

/** Corpo em JSON, com um exemplo pronto para testar na página. */
const corpo = (exemplo) => ({ required: true, content: { 'application/json': { example: exemplo } } });

/** Código de sucesso e os erros que a rota pode devolver. */
const respostas = (certo, ...erros) =>
    Object.fromEntries(
        [
            [certo, 'Tudo certo'],
            ...erros.map((e) => [
                e,
                {
                    400: 'Dados inválidos',
                    401: 'Falta entrar com a senha',
                    404: 'Não encontrado',
                    409: 'Já alterado em outro aparelho',
                    429: 'Muitas tentativas',
                    503: 'Banco fora do ar',
                }[e],
            ]),
        ].map(([codigo, description]) => [codigo, { description }]),
    );
const id = [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }];
const cliente = (summary, resto) => ({ tags: ['Cliente'], summary, ...resto });
const loja = (summary, resto) => ({ tags: ['Loja'], summary, security: [{ sessao: [] }], ...resto });

/** As três rotas de um cadastro: criar, alterar e excluir. */
const cadastro = (nome, exemplo) => ({
    [`/loja/${nome}`]: {
        post: loja(`Cadastra em ${nome}`, { requestBody: corpo(exemplo), responses: respostas(201, 400, 401) }),
    },
    [`/loja/${nome}/{id}`]: {
        put: loja(`Altera em ${nome}`, {
            parameters: id,
            requestBody: corpo(exemplo),
            responses: respostas(200, 400, 401, 404),
        }),
        delete: loja(`Exclui de ${nome}`, { parameters: id, responses: respostas(200, 401, 404) }),
    },
});

module.exports = {
    openapi: '3.0.0',
    info: {
        title: 'Carioca Açaí API',
        version: '2.0.0',
        description: 'Cardápio, pedidos e painel da loja. Preços em centavos.',
    },
    servers: [{ url: '/api' }],
    components: { securitySchemes: { sessao: { type: 'apiKey', in: 'cookie', name: 'carioca_loja' } } },
    paths: {
        '/saude': { get: cliente('Informa se a API alcança o banco', { responses: respostas(200, 503) }) },
        '/cardapio': { get: cliente('Produtos à venda, acompanhamentos e horário', { responses: respostas(200) }) },
        '/pedidos': {
            post: cliente('Faz um pedido. O servidor calcula o total', {
                requestBody: corpo({
                    cliente: 'Ana',
                    tipo: 'retirada',
                    pagamento: 'pix',
                    itens: [{ produto: 1, variacao: '550 ml', opcoes: [1, 2], quantidade: 1 }],
                }),
                responses: respostas(201, 400),
            }),
        },
        '/pedidos/{chave}': {
            get: cliente('Acompanha um pedido', {
                parameters: [{ name: 'chave', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
                responses: respostas(200, 404),
            }),
        },
        '/loja/entrar': {
            post: {
                tags: ['Loja'],
                summary: 'Abre a sessão do dono',
                requestBody: corpo({ senha: '...' }),
                responses: respostas(200, 401, 429),
            },
        },
        '/loja/sair': { post: { tags: ['Loja'], summary: 'Encerra a sessão', responses: respostas(200) } },
        '/loja/cardapio': {
            get: loja('Cardápio completo, com o que está fora de venda', { responses: respostas(200, 401) }),
        },
        '/loja/pedidos': { get: loja('Os 100 pedidos mais recentes', { responses: respostas(200, 401) }) },
        '/loja/resumo': {
            get: loja('Vendas de hoje, de 7 ou de 30 dias', {
                parameters: [
                    { name: 'dias', in: 'query', required: true, schema: { type: 'integer', enum: [1, 7, 30] } },
                ],
                responses: respostas(200, 400, 401),
            }),
        },
        '/loja/pedidos/{id}': {
            put: loja('Aceita, recusa ou avança um pedido', {
                parameters: id,
                requestBody: corpo({ status: 'aceito' }),
                responses: respostas(200, 400, 401, 404, 409),
            }),
        },
        ...cadastro('produtos', {
            nome: 'Açaí',
            descricao: '',
            imagem: 'img/acai.webp',
            variacoes: [{ nome: '550 ml', preco: 2100 }],
            grupos: ['acompanhamentos'],
            ativo: true,
        }),
        ...cadastro('opcoes', { nome: 'Banana', grupo: 'acompanhamentos', preco: 0, disponivel: true }),
        '/loja/config': {
            put: loja('Altera os horários e pausa os pedidos', {
                requestBody: corpo({
                    pausada: false,
                    horarios: Array(7).fill({ aberto: true, abre: '14:00', fecha: '22:00' }),
                }),
                responses: respostas(200, 400, 401),
            }),
        },
    },
};
