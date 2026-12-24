// O painel do dono: pedidos, vendas, produtos, acompanhamentos e horários.
import { api } from './api.js';
import { DEMONSTRACAO } from './ambiente.js';
import { DIAS, FUSO, PAGAMENTOS, PERIODOS, STATUS, pagoEm, situacaoDaLoja } from './regras.js';
import { $, $$, avisar, escreverPreco, guardado, html, lerPreco, prepararDialogo, real, repetir } from './util.js';

const ABAS = {
    pedidos: 'Pedidos',
    vendas: 'Vendas',
    produtos: 'Produtos',
    opcoes: 'Acompanhamentos',
    horarios: 'Horários',
};
const FOTOS = ['acai', 'sacole', 'copofrutas', 'bolo', 'choco', 'chocopao'].map((f) => `img/${f}.webp`);
const dialogo = $('#dialogo');
prepararDialogo(dialogo);
let loja, pedidos, resumo, retrato;
let som = guardado.ler('carioca_som', true);
/** Filtros da tela. Ficam fora do desenho para sobreviver a cada atualização. */
const vista = { tipo: 'todos', pedido: '', opcao: '', acabou: false, encerrados: false, periodo: 7 };
const abaAtual = () => (Object.hasOwn(ABAS, location.hash.slice(1)) ? location.hash.slice(1) : 'pedidos');

// ---------- Entrada ----------

/** Pede a senha da loja. Na demonstração, basta entrar. */
function telaDeEntrada() {
    loja = undefined;
    document.title = 'Painel da Carioca Açaí';
    $('#tela').innerHTML = html`<main class="porta"><form class="entrada" id="entrada">
        <img src="img/logo.webp" alt="Carioca, açaí e sacolé gourmet">
        <h1>Painel da loja</h1>
        ${!DEMONSTRACAO && html`<label class="campo">Senha<input type="password" name="senha" autocomplete="current-password" required autofocus></label>`}
        <button class="botao">${DEMONSTRACAO ? 'Entrar como dono' : 'Entrar'}</button>
        <a href="index.html">Ir para o cardápio</a>
    </form></main>`;
}

/** Faz a chamada, mostra o erro e volta para a entrada se a sessão acabou. */
async function tentar(tarefa) {
    try {
        return await tarefa();
    } catch (falha) {
        if (falha.status === 401 && loja) {
            dialogo.close();
            telaDeEntrada();
        }
        avisar(falha.message, true);
    }
}

/** Relê a loja, os pedidos e as vendas, e avisa quando chega pedido novo. */
async function buscar() {
    const ultimo = pedidos?.[0]?.id ?? 0;
    const conhecia = Boolean(loja);
    const dias = abaAtual() === 'vendas' ? vista.periodo : 1;
    [loja, pedidos, resumo] = await Promise.all([
        api('GET', '/loja/cardapio'),
        api('GET', '/loja/pedidos'),
        api('GET', `/loja/resumo?dias=${dias}`),
    ]);
    const chegou = conhecia && pedidos.find((p) => p.status === 'novo' && p.id > ultimo);
    if (chegou) {
        tocar();
        avisar(`Pedido novo de ${chegou.cliente}.`);
    }
}

/** Relê tudo e redesenha. */
async function atualizar() {
    await buscar();
    desenhar();
}
/** Grava uma mudança, relê a loja e confirma na tela. */
const gravar = (metodo, caminho, corpo, mensagem) =>
    tentar(async () => {
        await api(metodo, caminho, corpo);
        dialogo.close();
        await atualizar();
        avisar(mensagem);
    });

// ---------- Telas ----------

const desenho = (d) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONES = {
    pedidos: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    vendas: 'M4 20h16M7 16v-5M12 16V5M17 16v-8',
    produtos: 'M6 8h12l-1.6 13H7.6zM5 8h14M9 8l1-5h5',
    opcoes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    horarios: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
};

/** Desenha o painel inteiro na aba atual. */
function desenhar() {
    retrato = JSON.stringify([loja, pedidos, resumo]);
    const aba = abaAtual();
    const novos = pedidos.filter((p) => p.status === 'novo').length;
    const situacao = situacaoDaLoja(loja.config);
    document.title = `${novos ? `(${novos}) ` : ''}Painel da Carioca Açaí`;
    const foco = lembrarFoco();
    $('#tela').innerHTML = html`<div class="painel">
        <header class="lado">
            <a class="logo" href="index.html"><img src="img/logo-nome.svg" alt="Carioca, ver o cardápio"></a>
            <nav class="abas" aria-label="Partes do painel">${Object.entries(ABAS).map(([id, nome]) => html`<button type="button" data-aba="${id}" aria-label="${nome}${id === 'pedidos' && novos > 0 ? `, ${plural(novos, 'novo', 'novos')}` : ''}" ${id === aba && 'aria-current=page'}>${desenho(ICONES[id])}<span>${id === 'opcoes' ? html`Acomp<i>anhamentos</i>` : nome}</span>${id === 'pedidos' && novos > 0 && html`<b>${novos}</b>`}</button>`)}</nav>
            <div class="loja">
                <span class="situacao ${situacao.aberta && 'aberta'}">${situacao.texto}</span>
                <label class="chave"><input type="checkbox" role="switch" data-pausa ${!loja.config.pausada && 'checked'}>Receber pedidos</label>
                <label class="chave extra"><input type="checkbox" role="switch" data-som ${som && 'checked'}><span>Som<i> de pedido novo</i></span></label>
                <button class="link" type="button" data-sair>Sair</button>
            </div>
        </header>
        <main>${{ pedidos: telaPedidos, vendas: telaVendas, produtos: telaProdutos, opcoes: telaOpcoes, horarios: telaHorarios }[aba]()}</main>
    </div>`;
    filtrar();
    contarTempo();
    if (aba === 'horarios') desenharReguas();
    foco();
}

/** Redesenhar troca os elementos: guarda onde estava o foco e devolve para o mesmo lugar. */
function lembrarFoco() {
    const el = document.activeElement;
    if (!$('#tela').contains(el)) return () => {};
    const [dado] = Object.entries(el.dataset).map(
        ([k, v]) => `[data-${k.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)}="${CSS.escape(v)}"]`,
    );
    const seletor = el.id ? `#${el.id}` : dado;
    const cursor = el.type === 'search' ? el.selectionStart : null;
    return () => {
        const novo = seletor && $(seletor, $('#tela'));
        novo?.focus({ preventScroll: true });
        if (novo && cursor !== null) novo.setSelectionRange(cursor, cursor);
    };
}

/** Dia e hora no fuso da loja. */
const hora = (data) =>
    new Date(data).toLocaleString('pt-BR', {
        timeZone: FUSO,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Um número grande com o nome em cima e uma nota embaixo. */
const indicador = (nome, valor, nota, classe = '') =>
    html`<div class="indicador ${classe}"><dt>${nome}</dt><dd>${valor}${nota && html`<small>${nota}</small>`}</dd></div>`;

// ---------- Pedidos ----------

/** Depois de quantos minutos a espera passa a preocupar. Pronto não conta: já está com o cliente ou a caminho. */
const DEMORA = { novo: 10, aceito: 40 };
function contarTempo() {
    for (const el of $$('[data-desde]')) {
        const min = Math.max(0, Math.floor((Date.now() - new Date(el.dataset.desde)) / 60000));
        el.textContent =
            min < 1
                ? 'agora'
                : min < 60
                  ? `há ${min} min`
                  : min < 1440
                    ? `há ${Math.floor(min / 60)} h`
                    : hora(el.dataset.desde);
        el.classList.toggle('demorou', min >= (DEMORA[el.dataset.fase] ?? Infinity));
    }
}

/** Um pedido em aberto, com o botão do próximo passo. */
function cartao(p) {
    const avancar = {
        novo: ['aceito', 'Aceitar'],
        aceito: ['pronto', p.tipo === 'entrega' ? 'Saiu para entrega' : 'Pronto para retirar'],
        pronto: ['concluido', 'Concluir'],
    }[p.status];
    return html`<article class="pedido ${p.status}" data-tipo="${p.tipo}">
        <header><div><b>${p.cliente}</b><small>Pedido ${p.id}, ${p.tipo === 'entrega' ? 'entrega' : 'retirada'}</small></div><time data-desde="${p.criado_em}" data-fase="${p.status}" title="${hora(p.criado_em)}"></time></header>
        <ul>${p.itens.map((i) => html`<li><b>${i.quantidade}x</b><div>${i.nome}<small>${i.detalhes.join(', ')}</small></div></li>`)}</ul>
        ${p.observacao && html`<p class="recado"><b>Observação:</b> ${p.observacao}</p>`}
        ${p.tipo === 'entrega' && html`<p>${p.endereco}</p>`}
        <p class="conta"><b>${real(p.total)}</b> em ${pagoEm(p.pagamento)}</p>
        <div class="acoes"><button class="botao" type="button" data-pedido="${p.id}" data-status="${avancar[0]}">${avancar[1]}</button>
            <button class="link" type="button" data-imprimir="${p.id}">Imprimir</button>
            ${p.status !== 'pronto' && html`<button class="link perigo" type="button" data-recusar="${p.id}">Recusar</button>`}</div>
    </article>`;
}

/** Três colunas com os pedidos em aberto e a lista dos encerrados. */
function telaPedidos() {
    const de = (status) => pedidos.filter((p) => p.status === status).reverse();
    const fim = pedidos.filter((p) => ['concluido', 'recusado'].includes(p.status));
    const [novos, preparo] = [de('novo').length, de('aceito').length];
    const coluna = (titulo, status, vazio) =>
        html`<section class="coluna"><h2>${titulo} <span data-quantos></span></h2>${de(status).map(cartao)}<p class="nada" hidden>${vazio}</p></section>`;
    return html`<div class="cabeca"><h1>Pedidos</h1>
            <div class="marcas" role="group" aria-label="Mostrar">${Object.entries({ todos: 'Todos', entrega: 'Entrega', retirada: 'Retirada' }).map(([id, nome]) => html`<button class="filtro" type="button" data-mostrar="${id}" aria-pressed="${vista.tipo === id}">${nome}</button>`)}</div></div>
        <dl class="indicadores">
            ${indicador('Esperando você', novos, novos ? 'Aceite ou recuse' : 'Tudo respondido', novos ? 'chama' : '')}
            ${indicador('Em preparo', preparo, preparo ? 'Na cozinha agora' : 'Cozinha livre')}
            ${
                resumo.dias === 1 &&
                html`${indicador('Vendido hoje', real(resumo.total), plural(resumo.quantidade, 'pedido aceito', 'pedidos aceitos'))}
            ${indicador('Valor médio hoje', real(resumo.media), 'Por pedido')}`
            }
        </dl>
        <div class="quadro">
            ${coluna('Novos', 'novo', 'Os pedidos aparecem aqui assim que chegam.')}
            ${coluna('Em preparo', 'aceito', 'Aceite um pedido para começar.')}
            ${coluna('Prontos', 'pronto', 'Nada esperando entrega ou retirada.')}
        </div>
        ${
            fim.length > 0 &&
            html`<details class="caixa historico" ${vista.encerrados && 'open'}><summary>Últimos encerrados</summary>
            <label class="campo">Procurar por cliente, número ou situação<input type="search" id="busca-pedido" data-procura="pedido" value="${vista.pedido}" autocomplete="off"></label>
            <table class="tabela">
            <thead><tr><th>Pedido</th><th class="opcional">Quando</th><th>Total</th><th>Situação</th><th><span class="so-leitor">Ações</span></th></tr></thead>
            <tbody>${fim.map((p) => html`<tr data-busca-pedido="${p.id} ${p.cliente} ${STATUS[p.status]}"><td><b>${p.cliente}</b><small>Pedido ${p.id}</small></td><td class="opcional">${hora(p.criado_em)}</td><td>${real(p.total)}</td><td><span class="selo ${p.status}">${STATUS[p.status]}</span></td><td><button class="link" type="button" data-ver="${p.id}" aria-label="Ver o pedido ${p.id}">Ver</button></td></tr>`)}</tbody>
        </table><p class="nada" hidden>Nenhum pedido com essa busca.</p></details>`
        }`;
}

/** Para a busca achar "Açaí" quando a pessoa digita "acai". */
const semAcento = (t) =>
    t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

/** Esconde o que não passa nos filtros, sem redesenhar, para não atrapalhar quem está digitando. */
function filtrar() {
    for (const col of $$('.coluna')) {
        const cartoes = $$('.pedido', col);
        for (const el of cartoes) el.hidden = vista.tipo !== 'todos' && el.dataset.tipo !== vista.tipo;
        const visiveis = cartoes.filter((el) => !el.hidden).length;
        $('[data-quantos]', col).textContent = visiveis || '';
        $('.nada', col).hidden = visiveis > 0;
    }
    const linhas = $$('[data-busca-pedido]');
    for (const el of linhas) el.hidden = !semAcento(el.dataset.buscaPedido).includes(semAcento(vista.pedido.trim()));
    if (linhas.length) $('.historico .nada').hidden = linhas.some((el) => !el.hidden);

    const opcoes = $$('[data-busca-opcao]');
    for (const el of opcoes)
        el.hidden =
            !semAcento(el.dataset.buscaOpcao).includes(semAcento(vista.opcao.trim())) ||
            (vista.acabou && !el.classList.contains('fora'));
    for (const grupo of $$('.grupo'))
        grupo.hidden =
            (vista.opcao.trim() || vista.acabou) && !$$('[data-busca-opcao]', grupo).some((el) => !el.hidden);
    if (opcoes.length) $('#sem-opcao').hidden = opcoes.some((el) => !el.hidden);
}

/** Os dados do pedido, iguais na tela e no papel. */
const recibo = (p) => html`<p>Pedido ${p.id}, ${hora(p.criado_em)}</p><h3>${p.cliente}</h3>
    <p>${p.tipo === 'entrega' ? `Entregar em ${p.endereco}` : 'Retira na loja'}</p>
    <ul>${p.itens.map((i) => html`<li><b>${i.quantidade}x ${i.nome}</b><span>${real(i.subtotal)}</span><small>${i.detalhes.join(', ')}</small></li>`)}</ul>
    ${p.observacao && html`<p><b>Observação:</b> ${p.observacao}</p>`}
    <p class="total"><b>Total ${real(p.total)}</b>, em ${pagoEm(p.pagamento)}</p>`;

/** Manda só o recibo para a impressora. */
function imprimir(p) {
    $('#impressao').innerHTML = html`<h2>Carioca</h2>${recibo(p)}`;
    print();
}

/** Abre um pedido encerrado. */
function verPedido(p) {
    abrir(
        `Pedido ${p.id}`,
        html`<div class="recibo">${recibo(p)}${p.motivo && html`<p><b>Recusado:</b> ${p.motivo}</p>`}</div>`,
        html`<span class="selo ${p.status}">${STATUS[p.status]}</span><button class="botao leve" type="button" data-imprimir="${p.id}">Imprimir</button>`,
    );
}

/** Dois toques curtos, feitos na hora: não precisa de arquivo de áudio. */
function tocar() {
    if (!som) return;
    tocar.saida ??= new AudioContext();
    [
        [880, 0],
        [1175, 0.18],
    ].forEach(([nota, atraso]) => {
        const [fonte, volume] = [tocar.saida.createOscillator(), tocar.saida.createGain()];
        const inicio = tocar.saida.currentTime + atraso;
        fonte.frequency.value = nota;
        volume.gain.setValueAtTime(0.25, inicio);
        volume.gain.exponentialRampToValueAtTime(0.001, inicio + 0.35);
        fonte.connect(volume).connect(tocar.saida.destination);
        fonte.start(inicio);
        fonte.stop(inicio + 0.36);
    });
}

// ---------- Vendas ----------

/** Diferença para o período anterior, em uma frase. */
function comparar(atual, antes) {
    const quando = resumo.dias === 1 ? 'ontem até esta hora' : `os ${resumo.dias} dias anteriores`;
    if (!antes) return `Sem vendas para comparar com ${quando}`;
    const p = Math.round((atual / antes - 1) * 100);
    if (!p) return `Igual a${resumo.dias === 1 ? ' ' : ''}${quando}`;
    return html`<b class="${p > 0 ? 'subiu' : 'caiu'}">${Math.abs(p)}% a ${p > 0 ? 'mais' : 'menos'}</b> que ${resumo.dias === 1 ? quando : `n${quando}`}`;
}

/** Topo redondo para a escala do gráfico: 1, 2, 4, 5 ou 10 vezes uma potência de dez. */
function topoDaEscala(maior) {
    const base = 10 ** Math.floor(Math.log10(maior || 1));
    return [1, 2, 4, 5, 10].map((n) => n * base).find((n) => n >= maior);
}

/** Colunas de uma cor só. Passar o mouse mostra os valores; a tabela embaixo traz todos. */
function grafico(titulo, colunas, medida, escrever) {
    const topo = Math.max(topoDaEscala(Math.max(...colunas.map((c) => c[medida]))), medida === 'quantidade' ? 2 : 1000);
    const pulo = Math.ceil(colunas.length / 8);
    return html`<section class="caixa"><h2>${titulo}</h2>
        <div class="grafico" aria-hidden="true">
            <div class="escala">${[topo, topo / 2, 0].map((v) => html`<span>${escrever(v)}</span>`)}</div>
            <div class="colunas">${colunas.map(
                (c, i) => html`<div class="barra-v ${i > colunas.length / 2 && 'direita'}">
                <i style="height:${(c[medida] / topo) * 100}%"></i><span class="dica"><b>${real(c.total)}</b>${plural(c.quantidade, 'pedido', 'pedidos')}<br>${c.nome}</span>
                ${(colunas.length - 1 - i) % pulo === 0 && html`<small>${c.rotulo}</small>`}</div>`,
            )}</div>
        </div>
        <details><summary>Ver em tabela</summary><table class="tabela"><thead><tr><th>Quando</th><th>Pedidos</th><th>Total</th></tr></thead>
            <tbody>${colunas.map((c) => html`<tr><td>${c.nome}</td><td>${c.quantidade}</td><td>${real(c.total)}</td></tr>`)}</tbody></table></details>
    </section>`;
}

/** Lista com barras, da maior para a menor. */
function ranking(titulo, lista, { valor, medida = 'quantidade', nome = (i) => i.nome, foto }) {
    const maior = Math.max(...lista.map((i) => i[medida]), 1);
    return html`<section class="caixa"><h2>${titulo}</h2>${
        lista.length
            ? html`<ol class="ranking ${foto && 'com-foto'}">${lista.map(
                  (i) => html`<li>
        ${foto && html`<img src="${foto(i)}" alt="">`}<div><p><span>${nome(i)}</span><b>${valor(i)}</b></p><i style="width:${(i[medida] / maior) * 100}%"></i></div></li>`,
              )}</ol>`
            : html`<p class="nada">Sem vendas neste período.</p>`
    }</section>`;
}

/** Indicadores, gráficos e rankings do período escolhido. */
function telaVendas() {
    const r = resumo;
    const parte = (i) => `${Math.round((i.quantidade / r.quantidade) * 100)}%, ${real(i.total)}`;
    // Mostra das 13h em diante e só alarga se houve venda fora disso.
    const usadas = r.porHora.flatMap((h, i) => (h.quantidade ? [i] : []));
    const horas = r.porHora
        .map((h, i) => ({ ...h, rotulo: `${i}h`, nome: `das ${i}h às ${i + 1}h` }))
        .slice(Math.min(13, ...usadas), Math.max(23, ...usadas) + 1);
    const dias = r.porDia.map((d) => {
        const [, mes, dia] = d.dia.split('-');
        const semana = DIAS[new Date(d.dia).getUTCDay()];
        return { ...d, rotulo: r.dias === 7 ? semana.slice(0, 3) : `${dia}/${mes}`, nome: `${semana}, ${dia}/${mes}` };
    });
    const semCentavos = (v) => real(v).replace(/,00$/, '');
    const fotoDe = (i) => loja.produtos.find((p) => i.nome.startsWith(`${p.nome}, `))?.imagem ?? 'img/icone.png';
    return html`<div class="cabeca"><h1>Vendas</h1>
            <div class="marcas" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([n, nome]) => html`<button class="filtro" type="button" data-periodo="${n}" aria-pressed="${r.dias === Number(n)}">${nome}</button>`)}</div></div>
        <dl class="indicadores">
            ${indicador('Vendido', real(r.total), comparar(r.total, r.anterior.total), 'destaque')}
            ${indicador('Pedidos aceitos', r.quantidade, comparar(r.quantidade, r.anterior.quantidade))}
            ${indicador('Valor médio', real(r.media), 'Por pedido')}
            ${indicador('Recusados', r.recusados, r.recusados ? 'Não entram na soma' : 'Nenhum no período')}
        </dl>
        <div class="vendas">
            ${r.dias === 1 ? grafico('Vendas por hora', horas, 'total', semCentavos) : html`${grafico('Vendas por dia', dias, 'total', semCentavos)}${grafico('Pedidos por hora do dia', horas, 'quantidade', String)}`}
            ${ranking('Mais vendidos', r.produtos, { foto: fotoDe, valor: (i) => `${i.quantidade} un., ${real(i.total)}` })}
            ${ranking('Acompanhamentos mais pedidos', r.opcoes, { valor: (i) => plural(i.quantidade, 'vez', 'vezes') })}
            ${ranking('Como pagam', r.pagamentos, { nome: (i) => PAGAMENTOS[i.nome], valor: parte })}
            ${ranking('Entrega ou retirada', r.tipos, { nome: (i) => (i.nome === 'entrega' ? 'Entrega' : 'Retirada'), valor: parte })}
        </div>`;
}

// ---------- Cadastros e horários ----------

/** Os produtos com foto e a chave que tira ou põe à venda. */
function telaProdutos() {
    const fora = loja.produtos.filter((p) => !p.ativo).length;
    const precoDe = (p) => {
        const valores = p.variacoes.map((v) => v.preco);
        const [menor, maior] = [Math.min(...valores), Math.max(...valores)];
        return menor === maior ? real(menor) : `${real(menor)} a ${real(maior)}`;
    };
    return html`<div class="cabeca"><div><h1>Produtos</h1><p>${loja.produtos.length - fora} à venda${fora > 0 && `, ${fora} fora do cardápio`}</p></div><button class="botao" type="button" data-produto="novo">Cadastrar produto</button></div>
        <div class="vitrine">${loja.produtos.map(
            (p) => html`<article class="produto ${!p.ativo && 'fora'}">
            <div class="foto"><img src="${p.imagem}" alt=""></div>
            <h2>${p.nome}</h2><p class="valor">${precoDe(p)}</p>
            <p class="versoes">${p.variacoes.map((v) => v.nome).join(', ')}</p>
            <footer><label class="chave"><input type="checkbox" role="switch" data-ativo="${p.id}" aria-label="${p.nome} à venda" ${p.ativo && 'checked'}>${p.ativo ? 'À venda' : 'Fora do cardápio'}</label>
            <button class="link" type="button" data-produto="${p.id}" aria-label="Editar ${p.nome}">Editar</button></footer>
        </article>`,
        )}</div>`;
}

/** Os acompanhamentos por grupo, para marcar o que acabou. */
function telaOpcoes() {
    const acabaram = loja.opcoes.filter((o) => !o.disponivel).length;
    return html`<div class="cabeca"><div><h1>Acompanhamentos</h1><p>Acabou alguma coisa? Desligue aqui e ninguém mais consegue pedir.</p></div><button class="botao" type="button" data-opcao="novo">Cadastrar acompanhamento</button></div>
        <div class="busca"><label class="campo">Procurar<input type="search" id="busca-opcao" data-procura="opcao" value="${vista.opcao}" placeholder="Morango, Nutella..." autocomplete="off"></label>
            <button class="filtro" type="button" data-acabou aria-pressed="${vista.acabou}">Só o que acabou (${acabaram})</button></div>
        <p class="nada" id="sem-opcao" hidden>Nenhum acompanhamento com esse filtro.</p>
        ${loja.grupos.map((g) => {
            const usam = loja.produtos
                .filter((p) => p.grupos.includes(g.id))
                .map((p) => p.nome)
                .join(', ');
            const daqui = loja.opcoes.filter((o) => o.grupo === g.id);
            return html`<section class="grupo"><h2>${g.nome}</h2><p>${daqui.filter((o) => o.disponivel).length} de ${daqui.length} disponíveis. ${usam ? `Usado em: ${usam}.` : 'Nenhum produto usa este grupo.'}</p><div class="varias">
                ${daqui.map(
                    (o) => html`<div class="linha ${!o.disponivel && 'fora'}" data-busca-opcao="${o.nome}">
                    <label class="chave"><input type="checkbox" role="switch" aria-label="${o.nome} disponível" data-disponivel="${o.id}" ${o.disponivel && 'checked'}><span>${o.nome}<small>${o.disponivel ? o.preco > 0 && `+ ${real(o.preco)}` : 'Acabou'}</small></span></label>
                    <button class="link" type="button" data-opcao="${o.id}" aria-label="Editar ${o.nome}">Editar</button>
                </div>`,
                )}
            </div></section>`;
        })}`;
}

/** A semana da loja, começando na segunda. */
function telaHorarios() {
    return html`<div class="cabeca"><div><h1>Horários</h1><p>Fora do horário o cardápio continua visível, mas não recebe pedidos. Se fechar depois da meia-noite, informe a hora normalmente. Horas iguais valem o dia todo.</p></div>
            <button class="botao leve" type="button" data-repetir>Copiar segunda para todos os dias</button></div>
        <form id="horarios"><div class="linhas">${[1, 2, 3, 4, 5, 6, 0].map((i) => {
            const h = loja.config.horarios[i];
            return html`<div class="linha dia" data-dia="${i}"><b>${DIAS[i]}</b>
                <label class="chave"><input type="checkbox" role="switch" name="aberto" aria-label="Abre: ${DIAS[i]}" ${h.aberto && 'checked'}><span data-estado></span></label>
                <div class="regua" aria-hidden="true"><i></i></div>
                <div class="horas"><label>das <input type="time" name="abre" value="${h.abre}" aria-label="${DIAS[i]}, abre às" required></label>
                <label>às <input type="time" name="fecha" value="${h.fecha}" aria-label="${DIAS[i]}, fecha às" required></label></div></div>`;
        })}</div><p><button class="botao">Salvar horários</button></p></form>`;
}

/** Lê os campos de um dia da tela de horários. */
const lerDia = (linha) => ({
    aberto: $('[name=aberto]', linha).checked,
    abre: $('[name=abre]', linha).value,
    fecha: $('[name=fecha]', linha).value,
});
/** Pinta na régua de 24 horas o trecho em que a loja abre. O que passa da meia-noite fica cortado na borda. */
function desenharReguas() {
    for (const linha of $$('[data-dia]')) {
        const { aberto, abre, fecha } = lerDia(linha);
        const [a, f] = [abre, fecha].map((h) => Number(h.slice(0, 2)) + Number(h.slice(3)) / 60);
        const dura = f > a ? f - a : f - a + 24;
        linha.classList.toggle('fora', !aberto);
        $('[data-estado]', linha).textContent = aberto ? 'Abre' : 'Fechado';
        Object.assign($('.regua i', linha).style, {
            left: `${(a / 24) * 100}%`,
            width: aberto && abre && fecha ? `${(Math.min(dura, 24 - a) / 24) * 100}%` : 0,
        });
    }
}

// ---------- Diálogos ----------

/** Abre o diálogo com um formulário e devolve o formulário. */
function abrir(titulo, corpo, botoes) {
    dialogo.innerHTML = html`<form><div class="topo-dialogo"><h2 id="titulo-dialogo">${titulo}</h2><button class="fechar" type="button" data-fechar aria-label="Fechar">×</button></div>
        <div class="corpo-dialogo">${corpo}</div><div class="pe-dialogo">${botoes}</div></form>`;
    dialogo.showModal();
    return $('form', dialogo);
}

/** Trava o botão enquanto envia, para não gravar duas vezes. */
const aoEnviar = (form, tarefa) =>
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const botao = $('.botao:not([type=button])', form);
        botao.disabled = true;
        await tarefa();
        botao.disabled = false;
    });
/** O primeiro toque pede confirmação e o segundo exclui. */
const aoExcluir = (form, caminho, nome) =>
    $('[data-excluir]', form)?.addEventListener('click', (e) => {
        if (e.target.dataset.certeza) return gravar('DELETE', caminho, undefined, `${nome} foi excluído.`);
        e.target.dataset.certeza = '1';
        e.target.textContent = 'Toque de novo para excluir';
    });

/** Só o que já existe pode ser excluído. */
const botoesDe = (item) =>
    html`${item.id ? html`<button class="link perigo" type="button" data-excluir>Excluir</button>` : html`<span></span>`}<button class="botao">Salvar</button>`;

/** Pede o motivo antes de recusar. */
function recusar(id) {
    const form = abrir(
        `Recusar o pedido ${id}`,
        html`
        <label class="campo">Motivo<input name="motivo" maxlength="120" list="motivos" required autofocus><small>O cliente vê esta mensagem.</small></label>
        <datalist id="motivos"><option>Endereço fora da área de entrega</option><option>Acabou um dos itens</option><option>Estamos sem entregador agora</option></datalist>`,
        html`<span></span><button class="botao">Recusar pedido</button>`,
    );
    aoEnviar(form, () =>
        gravar(
            'PUT',
            `/loja/pedidos/${id}`,
            { status: 'recusado', motivo: form.elements.motivo.value },
            `Pedido ${id} recusado.`,
        ),
    );
}

/** Um tamanho ou sabor, com o preço. */
const linhaVariacao = (v = {}) =>
    html`<div class="variacao campo"><input data-nome value="${v.nome}" placeholder="500 ml" maxlength="40" aria-label="Tamanho ou sabor" required><input data-preco value="${v.preco && escreverPreco(v.preco)}" placeholder="0,00" inputmode="decimal" aria-label="Preço em reais" required><button class="fechar" type="button" data-tirar aria-label="Tirar">×</button></div>`;

/** Uma foto para escolher. */
const opcaoFoto = (foto, marcada) =>
    html`<label class="marca"><input type="radio" name="imagem" value="${foto}" ${marcada && 'checked'} aria-label="Usar esta foto"><span><img src="${foto}" alt=""></span></label>`;

/** Reduz a foto no aparelho antes de enviar, para não pesar no cardápio. */
async function reduzirFoto(arquivo) {
    const imagem = await createImageBitmap(arquivo).catch(() => {
        throw new Error('Não deu para abrir esta foto. Use JPG, PNG ou WebP.');
    });
    const escala = Math.min(1, 480 / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [imagem.width, imagem.height].map((n) => Math.max(1, Math.round(n * escala)));
    tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
    return tela.toDataURL('image/webp', 0.8);
}

/** Formulário de produto. Sem id, cadastra um novo. */
function editarProduto(p) {
    const fotos = FOTOS.includes(p.imagem) ? FOTOS : [p.imagem, ...FOTOS];
    const form = abrir(
        p.id ? 'Editar produto' : 'Cadastrar produto',
        html`
        <label class="campo">Nome<input name="nome" value="${p.nome}" maxlength="50" required></label>
        <label class="campo">Descrição<input name="descricao" value="${p.descricao}" maxlength="140"></label>
        <fieldset><legend>Foto</legend><div class="fotos">${fotos.map((f) => opcaoFoto(f, f === p.imagem))}</div>
            <label class="campo">Ou envie uma<input type="file" name="arquivo" accept="image/png,image/jpeg,image/webp"></label></fieldset>
        <fieldset><legend>Tamanhos ou sabores, com o preço em reais</legend><div data-variacoes>${p.variacoes.map(linhaVariacao)}</div><button class="botao leve" type="button" data-mais>Adicionar outro</button></fieldset>
        <fieldset><legend>O que o cliente pode escolher<small>Deixe tudo desmarcado se o produto já vem pronto.</small></legend><div class="marcas">${loja.grupos.map((g) => html`<label class="marca"><input type="checkbox" name="grupo" value="${g.id}" ${p.grupos.includes(g.id) && 'checked'}><span>${g.nome}</span></label>`)}</div></fieldset>`,
        botoesDe(p),
    );
    form.addEventListener('click', (e) => {
        if (e.target.closest('[data-mais]'))
            $('[data-variacoes]', form).insertAdjacentHTML('beforeend', linhaVariacao());
        if (e.target.closest('[data-tirar]')) e.target.closest('.variacao').remove();
    });
    form.elements.arquivo.addEventListener(
        'change',
        (e) =>
            e.target.files[0] &&
            tentar(async () => {
                const foto = await reduzirFoto(e.target.files[0]);
                $('.fotos', form).insertAdjacentHTML('afterbegin', opcaoFoto(foto, true));
            }),
    );
    aoExcluir(form, `/loja/produtos/${p.id}`, p.nome);
    aoEnviar(form, () =>
        gravar(
            p.id ? 'PUT' : 'POST',
            `/loja/produtos${p.id ? `/${p.id}` : ''}`,
            {
                nome: form.elements.nome.value,
                descricao: form.elements.descricao.value,
                imagem: $('[name=imagem]:checked', form)?.value,
                ativo: p.ativo,
                variacoes: $$('.variacao', form).map((l) => ({
                    nome: $('[data-nome]', l).value,
                    preco: lerPreco($('[data-preco]', l).value),
                })),
                grupos: $$('[name=grupo]:checked', form).map((c) => c.value),
            },
            'Produto salvo.',
        ),
    );
}

/** Formulário de acompanhamento. Sem id, cadastra um novo. */
function editarOpcao(o) {
    const form = abrir(
        o.id ? 'Editar acompanhamento' : 'Cadastrar acompanhamento',
        html`
        <label class="campo">Nome<input name="nome" value="${o.nome}" maxlength="40" required></label>
        <div class="dupla"><label class="campo">Grupo<select name="grupo">${loja.grupos.map((g) => html`<option value="${g.id}" ${g.id === o.grupo && 'selected'}>${g.nome}</option>`)}</select></label>
        <label class="campo">Valor a mais, em reais<input name="preco" value="${escreverPreco(o.preco)}" inputmode="decimal" required><small>Use 0,00 se não muda o preço.</small></label></div>`,
        botoesDe(o),
    );
    aoExcluir(form, `/loja/opcoes/${o.id}`, o.nome);
    aoEnviar(form, () =>
        gravar(
            o.id ? 'PUT' : 'POST',
            `/loja/opcoes${o.id ? `/${o.id}` : ''}`,
            {
                nome: form.elements.nome.value,
                grupo: form.elements.grupo.value,
                preco: lerPreco(form.elements.preco.value),
                disponivel: o.disponivel,
            },
            'Acompanhamento salvo.',
        ),
    );
}

// ---------- Ações ----------

const achar = (lista, id) => lista.find((item) => item.id === Number(id));

$('#tela').addEventListener('click', (e) => {
    const botao = e.target.closest('button');
    if (!botao) return;
    const { mostrar, periodo, ver } = botao.dataset;
    if (mostrar) {
        vista.tipo = mostrar;
        desenhar();
    }
    if (periodo) {
        vista.periodo = Number(periodo);
        tentar(atualizar);
    }
    if (ver) verPedido(achar(pedidos, ver));
    if ('acabou' in botao.dataset) {
        vista.acabou = !vista.acabou;
        desenhar();
    }
    if ('repetir' in botao.dataset) {
        const segunda = lerDia($('[data-dia="1"]'));
        for (const linha of $$('[data-dia]')) {
            $('[name=aberto]', linha).checked = segunda.aberto;
            for (const nome of ['abre', 'fecha']) $(`[name=${nome}]`, linha).value = segunda[nome];
        }
        desenharReguas();
        avisar('Copiado. Confira e salve os horários.');
    }
    const { aba, status, pedido, recusar: aRecusar, produto, opcao } = botao.dataset;
    if (aba) location.hash = aba;
    if (pedido) {
        botao.disabled = true;
        gravar('PUT', `/loja/pedidos/${pedido}`, { status }, `Pedido ${pedido}: ${STATUS[status].toLowerCase()}.`);
    }
    if (aRecusar) recusar(aRecusar);
    if (produto)
        editarProduto(
            achar(loja.produtos, produto) ?? {
                nome: '',
                descricao: '',
                imagem: FOTOS[0],
                ativo: true,
                variacoes: [{}],
                grupos: [],
            },
        );
    if (opcao)
        editarOpcao(achar(loja.opcoes, opcao) ?? { nome: '', grupo: loja.grupos[0].id, preco: 0, disponivel: true });
    if ('sair' in botao.dataset)
        tentar(async () => {
            await api('POST', '/loja/sair', {});
            sessionStorage.removeItem('dono');
            telaDeEntrada();
        });
});

// Vale para os cartões e para o diálogo do pedido.
document.addEventListener('click', (e) => {
    const id = e.target.closest('[data-imprimir]')?.dataset.imprimir;
    if (id) imprimir(achar(pedidos, id));
});
$('#tela').addEventListener('input', (e) => {
    if (e.target.dataset.procura) {
        vista[e.target.dataset.procura] = e.target.value;
        filtrar();
    }
    if (e.target.closest('#horarios')) desenharReguas();
});
$('#tela').addEventListener(
    'toggle',
    (e) => {
        if (e.target.matches('.historico')) vista.encerrados = e.target.open;
    },
    true,
);

$('#tela').addEventListener('change', async (e) => {
    const { ativo, disponivel, pausa } = e.target.dataset;
    const ligado = e.target.checked;
    if ('som' in e.target.dataset) {
        som = ligado;
        guardado.gravar('carioca_som', som);
        tocar();
        return;
    }
    if (ativo) {
        const p = achar(loja.produtos, ativo);
        await gravar(
            'PUT',
            `/loja/produtos/${ativo}`,
            { ...p, ativo: ligado },
            `${p.nome} ${ligado ? 'voltou ao' : 'saiu do'} cardápio.`,
        );
    } else if (disponivel) {
        const o = achar(loja.opcoes, disponivel);
        await gravar(
            'PUT',
            `/loja/opcoes/${disponivel}`,
            { ...o, disponivel: ligado },
            `${o.nome}: ${ligado ? 'disponível de novo' : 'marcado como acabou'}.`,
        );
    } else if (pausa !== undefined) {
        await gravar(
            'PUT',
            '/loja/config',
            { ...loja.config, pausada: !ligado },
            ligado ? 'A loja voltou a receber pedidos.' : 'Pedidos pausados.',
        );
    } else return;
    const nome = ativo ? `[data-ativo="${ativo}"]` : disponivel ? `[data-disponivel="${disponivel}"]` : '[data-pausa]';
    if (loja) {
        desenhar();
        $(nome)?.focus();
    }
});

$('#tela').addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'entrada')
        tentar(async () => {
            await api('POST', '/loja/entrar', { senha: e.target.elements.senha?.value });
            if (DEMONSTRACAO) sessionStorage.setItem('dono', '1');
            await atualizar();
        });
    if (e.target.id === 'horarios') {
        const horarios = [];
        for (const linha of $$('[data-dia]', e.target)) {
            horarios[linha.dataset.dia] = lerDia(linha);
        }
        gravar('PUT', '/loja/config', { ...loja.config, horarios }, 'Horários salvos.');
    }
});

window.addEventListener('hashchange', () => {
    if (loja)
        tentar(async () => {
            await atualizar();
            scrollTo(0, 0);
        });
});
$('#demonstracao').hidden = !DEMONSTRACAO;
$('#recomecar').addEventListener('click', () =>
    tentar(async () => {
        await api('POST', '/loja/recomecar');
        if (loja) await atualizar();
        avisar('A demonstração voltou ao início.');
    }),
);

// Só redesenha se algo mudou, e nunca por cima de um horário ainda não salvo.
repetir(async () => {
    if (!loja || $('dialog[open]')) return;
    try {
        await buscar();
    } catch (falha) {
        if (falha.status === 401) telaDeEntrada();
        return;
    }
    if (abaAtual() !== 'horarios' && retrato !== JSON.stringify([loja, pedidos, resumo])) desenhar();
    else contarTempo();
});

if (DEMONSTRACAO && !sessionStorage.getItem('dono')) telaDeEntrada();
else await atualizar().catch(telaDeEntrada);
