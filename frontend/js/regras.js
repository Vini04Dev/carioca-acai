// Regras da loja, usadas pela API e pelo modo demonstração.
// Todo preço é um número inteiro de centavos.

export const FUSO = 'America/Sao_Paulo';
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const PAGAMENTOS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão' };
/** "Pix" é nome próprio; os outros vão em minúscula no meio da frase. */
export const pagoEm = (tipo) => (tipo === 'pix' ? 'Pix' : PAGAMENTOS[tipo].toLowerCase());
export const STATUS = {
    novo: 'Aguardando a loja',
    aceito: 'Em preparo',
    pronto: 'Pronto',
    concluido: 'Concluído',
    recusado: 'Recusado',
};
/** Para onde cada pedido pode ir. O que não está aqui é recusado. */
const PROXIMOS = {
    novo: ['aceito', 'recusado'],
    aceito: ['pronto', 'recusado'],
    pronto: ['concluido'],
    concluido: [],
    recusado: [],
};

const LIMITE_ITENS = 30;
const LIMITE_TOTAL = 200000; // R$ 2.000,00
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const IMAGEM = /^(img\/[\w-]+\.webp|data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+)$/;

/** Erro de quem preencheu: a mensagem pode ir direto para a tela. */
export class Invalido extends Error {}
const exigir = (condicao, mensagem) => {
    if (!condicao) throw new Invalido(mensagem);
};

/** Limpa um texto e confere o tamanho. */
const texto = (valor, nome, { min = 1, max = 80 } = {}) => {
    const limpo = typeof valor === 'string' ? valor.trim() : '';
    exigir(limpo.length >= min, `Preencha: ${nome}.`);
    exigir(limpo.length <= max, `${nome}: use até ${max} letras.`);
    return limpo;
};

/** Confere um preço em centavos, até R$ 1.000,00. */
const preco = (valor, nome, min = 0) => {
    exigir(Number.isInteger(valor) && valor >= min && valor <= 100000, `${nome}: preço inválido.`);
    return valor;
};

/** "14:30" vira 870. */
const minutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

// ---------- Horário ----------

/** Dia da semana (0 é domingo) e minuto do dia no fuso da loja, não no de quem visita. */
export function relogio(agora) {
    const partes = new Intl.DateTimeFormat('en-US', {
        timeZone: FUSO,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(agora);
    const ler = (tipo) => partes.find((p) => p.type === tipo).value;
    return {
        dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(ler('weekday')),
        minuto: Number(ler('hour')) * 60 + Number(ler('minute')),
    };
}

/** Fechar em horário igual ou menor que o de abrir significa fechar no dia seguinte. */
const duracao = (h) => {
    const d = minutos(h.fecha) - minutos(h.abre);
    return d > 0 ? d : d + 1440;
};

/** Diz se a loja recebe pedidos agora e o texto que o cliente lê. */
export function situacaoDaLoja(config, agora = new Date()) {
    if (config.pausada) return { aberta: false, texto: 'Pedidos pausados por alguns minutos' };
    const { dia, minuto } = relogio(agora);
    const hoje = config.horarios[dia];
    const ontem = config.horarios[(dia + 6) % 7];

    if (hoje.aberto && minuto >= minutos(hoje.abre) && minuto - minutos(hoje.abre) < duracao(hoje)) {
        return { aberta: true, texto: duracao(hoje) === 1440 ? 'Aberto agora' : `Aberto até ${hoje.fecha}` };
    }
    if (ontem.aberto && minuto + 1440 - minutos(ontem.abre) < duracao(ontem)) {
        return { aberta: true, texto: `Aberto até ${ontem.fecha}` };
    }
    for (let i = 0; i < 8; i++) {
        const h = config.horarios[(dia + i) % 7];
        if (!h.aberto || (i === 0 && minuto >= minutos(h.abre))) continue;
        const quando = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : DIAS[(dia + i) % 7].toLowerCase();
        return { aberta: false, texto: `Fechado, abre ${quando} às ${h.abre}` };
    }
    return { aberta: false, texto: 'Fechado no momento' };
}

// ---------- Pedido ----------

/** Confere um item contra o cardápio e calcula o preço. O valor nunca vem do navegador. */
export function calcularItem(cardapio, item) {
    const produto = cardapio.produtos.find((p) => p.id === item?.produto && p.ativo);
    exigir(produto, 'Um dos produtos saiu do cardápio. Remova-o da sacola.');
    const variacao = produto.variacoes.find((v) => v.nome === item.variacao);
    exigir(variacao, `${produto.nome}: escolha uma das versões disponíveis.`);
    exigir(
        Number.isInteger(item.quantidade) && item.quantidade >= 1 && item.quantidade <= 50,
        'A quantidade deve ser de 1 a 50.',
    );
    const ids = item.opcoes ?? [];
    exigir(Array.isArray(ids) && new Set(ids).size === ids.length, 'Acompanhamentos repetidos no pedido.');

    let unitario = variacao.preco;
    const detalhes = [];
    let usados = 0;
    for (const idGrupo of produto.grupos) {
        const grupo = cardapio.grupos.find((g) => g.id === idGrupo);
        const escolhidas = cardapio.opcoes.filter((o) => o.grupo === idGrupo && ids.includes(o.id));
        usados += escolhidas.length;
        const esgotada = escolhidas.find((o) => !o.disponivel);
        exigir(!esgotada, `${esgotada?.nome} acabou. Troque por outra opção.`);
        // O mínimo não pode travar a venda se a loja ficou sem opções no grupo.
        const restantes = cardapio.opcoes.filter((o) => o.grupo === idGrupo && o.disponivel).length;
        const minimo = Math.min(grupo.min, restantes);
        exigir(escolhidas.length >= minimo, `${grupo.nome}: escolha pelo menos ${minimo}.`);
        exigir(escolhidas.length <= grupo.max, `${grupo.nome}: escolha no máximo ${grupo.max}.`);
        unitario += escolhidas.reduce((soma, o) => soma + o.preco, 0);
        unitario += Math.max(0, escolhidas.length - grupo.gratis) * grupo.extra;
        detalhes.push(...escolhidas.map((o) => o.nome));
    }
    exigir(usados === ids.length, `${produto.nome}: há um acompanhamento que não existe mais.`);
    return {
        nome: `${produto.nome}, ${variacao.nome}`,
        detalhes,
        quantidade: item.quantidade,
        unitario,
        subtotal: unitario * item.quantidade,
    };
}

/** Confere o pedido inteiro e devolve só o que pode ser gravado. */
export function montarPedido(cardapio, config, corpo, agora = new Date()) {
    const situacao = situacaoDaLoja(config, agora);
    exigir(situacao.aberta, `A loja não está recebendo pedidos. ${situacao.texto}.`);
    exigir(Array.isArray(corpo?.itens) && corpo.itens.length > 0, 'A sacola está vazia.');
    exigir(corpo.itens.length <= LIMITE_ITENS, `O pedido aceita até ${LIMITE_ITENS} itens.`);
    exigir(['entrega', 'retirada'].includes(corpo.tipo), 'Escolha entrega ou retirada.');
    exigir(Object.hasOwn(PAGAMENTOS, corpo.pagamento), 'Escolha a forma de pagamento.');
    const itens = corpo.itens.map((item) => calcularItem(cardapio, item));
    const total = itens.reduce((soma, i) => soma + i.subtotal, 0);
    exigir(total <= LIMITE_TOTAL, 'O total passa do limite por pedido. Divida em mais de um.');
    return {
        cliente: texto(corpo.cliente, 'seu nome', { max: 60 }),
        tipo: corpo.tipo,
        endereco: corpo.tipo === 'entrega' ? texto(corpo.endereco, 'endereço de entrega', { min: 5, max: 160 }) : '',
        observacao: texto(corpo.observacao ?? '', 'observação', { min: 0, max: 200 }),
        pagamento: corpo.pagamento,
        itens,
        total,
    };
}

/** Confere se o pedido pode mudar de situação. Recusar exige um motivo. */
export function validarMudanca(statusAtual, { status, motivo } = {}) {
    exigir(
        PROXIMOS[statusAtual]?.includes(status),
        `Um pedido em "${STATUS[statusAtual]}" não pode ir para esse status.`,
    );
    return { status, motivo: status === 'recusado' ? texto(motivo, 'motivo da recusa', { max: 120 }) : '' };
}

// ---------- Vendas ----------

export const PERIODOS = { 1: 'Hoje', 7: '7 dias', 30: '30 dias' };
const UM_DIA = 864e5;
const formatoDia = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});
/** Data no fuso da loja, como 2026-12-24. */
export const diaNaLoja = (data) => formatoDia.format(new Date(data));
const somarDias = (dia, n) => new Date(Date.parse(dia) + n * UM_DIA).toISOString().slice(0, 10);

/** Aceita só os períodos que o painel oferece. */
export function lerPeriodo(valor) {
    exigir(Object.hasOwn(PERIODOS, String(valor)), 'Escolha hoje, 7 ou 30 dias.');
    return Number(valor);
}
/** De quando em diante buscar pedidos: o período pedido, o anterior a ele e uma folga de um dia. */
export const inicioDasVendas = (dias, agora = new Date()) => new Date(agora.getTime() - (2 * dias + 1) * UM_DIA);

/** Soma as vendas dos últimos dias. Só conta o que a loja aceitou; compara com o período anterior até a mesma hora. */
export function resumirVendas(pedidos, dias, agora = new Date()) {
    const hoje = diaNaLoja(agora);
    const datas = Array.from({ length: dias }, (_, i) => somarDias(hoje, i + 1 - dias));
    const antesDisso = new Set(datas.map((d) => somarDias(d, -dias)));
    const vazio = () => ({ total: 0, quantidade: 0 });
    const somar = (alvo, total, quantidade = 1) => {
        alvo.total += total;
        alvo.quantidade += quantidade;
    };
    const porDia = new Map(datas.map((d) => [d, vazio()]));
    const porHora = Array.from({ length: 24 }, vazio);
    const contagem = { produtos: {}, opcoes: {}, pagamentos: {}, tipos: {} };
    const contar = (onde, nome, total, quantidade) => somar((contagem[onde][nome] ??= vazio()), total, quantidade);
    const [vendas, anterior] = [vazio(), vazio()];
    let recusados = 0;

    for (const p of pedidos) {
        const quando = new Date(p.criado_em);
        const doDia = porDia.get(diaNaLoja(quando));
        if (doDia && p.status === 'recusado') recusados += 1;
        if (p.status === 'recusado' || p.status === 'novo') continue;
        if (!doDia) {
            if (antesDisso.has(diaNaLoja(quando)) && quando.getTime() <= agora.getTime() - dias * UM_DIA)
                somar(anterior, p.total);
            continue;
        }
        for (const alvo of [vendas, doDia, porHora[Math.floor(relogio(quando).minuto / 60)]]) somar(alvo, p.total);
        contar('pagamentos', p.pagamento, p.total);
        contar('tipos', p.tipo, p.total);
        for (const item of p.itens) {
            contar('produtos', item.nome, item.subtotal, item.quantidade);
            for (const nome of item.detalhes) contar('opcoes', nome, 0, item.quantidade);
        }
    }
    const ordenar = (onde, limite) =>
        Object.entries(contagem[onde])
            .map(([nome, v]) => ({ nome, ...v }))
            .sort((a, b) => b.quantidade - a.quantidade || b.total - a.total || a.nome.localeCompare(b.nome))
            .slice(0, limite);
    return {
        dias,
        ...vendas,
        media: vendas.quantidade ? Math.round(vendas.total / vendas.quantidade) : 0,
        recusados,
        anterior,
        porDia: [...porDia].map(([dia, v]) => ({ dia, ...v })),
        porHora,
        produtos: ordenar('produtos', 6),
        opcoes: ordenar('opcoes', 6),
        pagamentos: ordenar('pagamentos', 3),
        tipos: ordenar('tipos', 2),
    };
}

// ---------- Cadastro ----------

/** Confere um produto do painel antes de gravar. */
export function validarProduto(dados, grupos) {
    const variacoes = dados?.variacoes;
    exigir(Array.isArray(variacoes) && variacoes.length > 0, 'Cadastre ao menos um tamanho ou sabor.');
    exigir(variacoes.length <= 20, 'Use até 20 tamanhos ou sabores.');
    const limpas = variacoes.map((v) => ({
        nome: texto(v?.nome, 'nome do tamanho ou sabor', { max: 40 }),
        preco: preco(v?.preco, v?.nome, 1),
    }));
    exigir(new Set(limpas.map((v) => v.nome)).size === limpas.length, 'Há tamanhos ou sabores com o mesmo nome.');
    const escolhidos = dados.grupos ?? [];
    exigir(
        Array.isArray(escolhidos) && escolhidos.every((id) => grupos.some((g) => g.id === id)),
        'Grupo de acompanhamentos inválido.',
    );
    exigir(
        typeof dados.imagem === 'string' && dados.imagem.length <= 300000 && IMAGEM.test(dados.imagem),
        'Escolha uma foto de até 200 KB.',
    );
    return {
        nome: texto(dados.nome, 'nome do produto', { max: 50 }),
        descricao: texto(dados.descricao ?? '', 'descrição', { min: 0, max: 140 }),
        imagem: dados.imagem,
        ativo: dados.ativo !== false,
        variacoes: limpas,
        grupos: [...new Set(escolhidos)],
    };
}

/** Confere um acompanhamento do painel antes de gravar. */
export function validarOpcao(dados, grupos) {
    exigir(
        grupos.some((g) => g.id === dados?.grupo),
        'Escolha o grupo do acompanhamento.',
    );
    return {
        nome: texto(dados.nome, 'nome do acompanhamento', { max: 40 }),
        grupo: dados.grupo,
        preco: preco(dados.preco ?? 0, 'Acompanhamento'),
        disponivel: dados.disponivel !== false,
    };
}

/** Confere os sete dias de horário e a pausa dos pedidos. */
export function validarConfig(dados) {
    exigir(Array.isArray(dados?.horarios) && dados.horarios.length === 7, 'Informe os sete dias da semana.');
    return {
        pausada: dados.pausada === true,
        horarios: dados.horarios.map((h, i) => {
            exigir(HORA.test(h?.abre) && HORA.test(h?.fecha), `${DIAS[i]}: informe a hora de abrir e a de fechar.`);
            return { aberto: h.aberto === true, abre: h.abre, fecha: h.fecha };
        }),
    };
}
