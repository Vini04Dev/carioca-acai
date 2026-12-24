// Cardápio de partida, com os produtos e preços do projeto original (em centavos).
const dia = (abre, fecha) => ({ aberto: true, abre, fecha });

/** Vários acompanhamentos do mesmo grupo e preço. */
const lista = (grupo, nomes, preco = 0) => nomes.map((nome) => ({ grupo, nome, preco, disponivel: true }));

/** Vários sabores ou tamanhos que custam igual. */
const mesmoPreco = (preco, ...nomes) => nomes.map((nome) => ({ nome, preco }));

export const configInicial = {
    pausada: false,
    horarios: [
        dia('14:00', '23:00'),
        dia('14:00', '22:00'),
        dia('14:00', '22:00'),
        dia('14:00', '22:00'),
        dia('14:00', '23:00'),
        dia('13:00', '00:00'),
        dia('13:00', '00:00'),
    ],
};

// gratis: quantos entram no preço. extra: quanto custa cada um além disso.
export const grupos = [
    { id: 'acompanhamentos', nome: 'Acompanhamentos', min: 1, max: 7, gratis: 4, extra: 300 },
    { id: 'sorvetes', nome: 'Sorvete', min: 0, max: 1, gratis: 1, extra: 0 },
    { id: 'especiais', nome: 'Especiais', min: 0, max: 3, gratis: 3, extra: 0 },
    { id: 'frutas', nome: 'Frutas do copo', min: 1, max: 4, gratis: 4, extra: 0 },
    { id: 'complementos', nome: 'Complementos do copo', min: 0, max: 2, gratis: 2, extra: 0 },
];

export const opcoesIniciais = [
    ...lista('acompanhamentos', [
        'Banana',
        'Morango',
        'Kiwi',
        'Uva',
        'Manga',
        'Salada de Frutas',
        'Leite Ninho',
        'Ovomaltine',
        'Aveia',
        'Castanha',
        'Granola',
        'Paçoca',
        'Amendoim',
        'Sucrilhos',
        'Chocoball (chocolate)',
        'Chocoball (mesclado)',
        'Coco Ralado',
        'Confete',
        'Granulado',
        'Gotas de Chocolate',
        'Sonho de Valsa',
        'Ouro Branco',
        'Leite Condensado',
        'Mel',
        'Cobertura de Chocolate',
        'Cobertura de Morango',
        'Mousse de Morango',
        'Mousse de Maracujá',
        'Mousse de Limão',
    ]),
    ...lista('sorvetes', ['Creme', 'Sensação', 'Bombom Branco']),
    ...lista('especiais', ['Creme de Leitinho', 'Creme de Ovomaltine', 'Nutella'], 600),
    ...lista('frutas', ['Mamão', 'Morango', 'Banana', 'Uva', 'Manga']),
    ...lista('complementos', ['Leite Condensado', 'Mel', 'Granola']),
];

/** Um produto à venda, com a foto em img/. */
const produto = (nome, imagem, descricao, variacoes, gruposDoProduto = []) => ({
    nome,
    imagem: `img/${imagem}.webp`,
    descricao,
    variacoes,
    grupos: gruposDoProduto,
    ativo: true,
});

export const produtosIniciais = [
    produto(
        'Açaí',
        'acai',
        'Monte do seu jeito: quatro acompanhamentos já estão no preço.',
        [
            { nome: '330 ml', preco: 1900 },
            { nome: '550 ml', preco: 2100 },
            { nome: '770 ml', preco: 2300 },
        ],
        ['acompanhamentos', 'sorvetes', 'especiais'],
    ),
    produto('Sacolé', 'sacole', 'Gourmet e recheado, em cinco sabores.', [
        ...mesmoPreco(700, 'Paçoquinha', 'Açaí com Leite Condensado'),
        ...mesmoPreco(800, 'Morango com Nutella', 'Ninho com Nutella', 'Pudim'),
    ]),
    produto(
        'Copo de Frutas',
        'copofrutas',
        'Até quatro frutas e dois complementos.',
        [
            { nome: '400 ml', preco: 1600 },
            { nome: '500 ml', preco: 1800 },
        ],
        ['frutas', 'complementos'],
    ),
    produto(
        'Bolo de Fatia',
        'bolo',
        'Uma fatia generosa.',
        mesmoPreco(1200, 'Red Velvet', 'Brigadeiro', 'Mousse de Morango', 'Mousse de Maracujá'),
    ),
    produto('Chocolate Quente', 'choco', 'Cremoso, na garrafa.', mesmoPreco(1800, '400 ml')),
    produto('Chocolate Quente + Pão', 'chocopao', 'A garrafa com uma caixinha de pães.', mesmoPreco(2200, 'Combo')),
];
