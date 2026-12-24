// Testes das regras puras: horário de funcionamento e soma das vendas.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resumirVendas, situacaoDaLoja } = require('../../frontend/js/regras.js');
const { configInicial } = require('../../frontend/js/dados-iniciais.js');

// 24/12/2026 é quinta-feira. Brasília está três horas atrás do UTC.
const em = (dia, hora) => situacaoDaLoja(configInicial, new Date(`2026-12-${dia}T${hora}:00-03:00`));

test('segue o horário do dia', () => {
    assert.deepEqual(em(24, '13:59'), { aberta: false, texto: 'Fechado, abre hoje às 14:00' });
    assert.deepEqual(em(24, '14:00'), { aberta: true, texto: 'Aberto até 23:00' });
    assert.deepEqual(em(24, '23:00'), { aberta: false, texto: 'Fechado, abre amanhã às 13:00' });
});
test('fechar à meia-noite vale até o fim do dia', () => {
    assert.equal(em(25, '23:59').aberta, true);
    assert.equal(em(26, '00:00').aberta, false);
});
test('horário que passa da meia-noite continua no dia seguinte', () => {
    const config = structuredClone(configInicial);
    config.horarios[5] = { aberto: true, abre: '18:00', fecha: '02:00' };
    const ver = (dia, hora) => situacaoDaLoja(config, new Date(`2026-12-${dia}T${hora}:00-03:00`)).aberta;
    assert.deepEqual([ver(26, '01:59'), ver(26, '02:00'), ver(25, '01:00')], [true, false, false]);
});
test('dia sem funcionamento e pausa', () => {
    const fechada = { pausada: false, horarios: configInicial.horarios.map((h) => ({ ...h, aberto: false })) };
    assert.equal(situacaoDaLoja(fechada).texto, 'Fechado no momento');
    assert.equal(situacaoDaLoja({ ...configInicial, pausada: true }).aberta, false);
});

const venda = (dia, hora, total, status = 'concluido') => ({
    criado_em: `2026-12-${dia}T${hora}:00-03:00`,
    total,
    status,
    pagamento: 'pix',
    tipo: 'retirada',
    itens: [{ nome: 'Açaí, 550 ml', detalhes: ['Banana'], quantidade: 2, subtotal: total }],
});
test('as vendas seguem o dia da loja, não o do servidor', () => {
    // 23h30 do dia 24 em Brasília já é dia 25 em UTC.
    const r = resumirVendas(
        [venda(24, '23:30', 1000), venda(23, '23:30', 500)],
        1,
        new Date('2026-12-24T23:45:00-03:00'),
    );
    assert.deepEqual([r.total, r.quantidade, r.porHora[23].total], [1000, 1, 1000]);
    assert.deepEqual(r.produtos, [{ nome: 'Açaí, 550 ml', total: 1000, quantidade: 2 }]);
    assert.equal(r.opcoes[0].quantidade, 2);
});
test('compara com o período anterior até a mesma hora e separa os recusados', () => {
    const pedidos = [
        venda(24, '15:00', 3000),
        venda(24, '15:10', 900, 'novo'),
        venda(24, '15:20', 800, 'recusado'),
        venda(23, '15:00', 1000),
        venda(23, '20:00', 7000),
    ];
    const r = resumirVendas(pedidos, 1, new Date('2026-12-24T16:00:00-03:00'));
    assert.deepEqual([r.total, r.media, r.recusados, r.anterior], [3000, 3000, 1, { total: 1000, quantidade: 1 }]);
});
test('sem pedidos o resumo sai zerado', () => {
    const r = resumirVendas([], 30, new Date('2026-12-24T16:00:00-03:00'));
    assert.deepEqual(
        [r.total, r.media, r.porDia.length, r.porDia[0].dia, r.porDia[29].dia],
        [0, 0, 30, '2026-11-25', '2026-12-24'],
    );
});
