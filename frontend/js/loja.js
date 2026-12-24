// O cardápio do cliente: lista de produtos, montagem do item e sacola.
import { api } from './api.js';
import { DEMONSTRACAO } from './ambiente.js';
import { DIAS, PAGAMENTOS, calcularItem, relogio, situacaoDaLoja } from './regras.js';
import { $, $$, avisar, guardado, html, prepararDialogo, real, repetir } from './util.js';

let cardapio;
let sacola = guardado.ler('carioca_sacola', []);
const montagem = $('#montagem');
const dialogoSacola = $('#sacola');
[montagem, dialogoSacola].forEach(prepararDialogo);

const opcoesDo = (idGrupo) => cardapio.opcoes.filter((o) => o.grupo === idGrupo);
const grupoDe = (id) => cardapio.grupos.find((g) => g.id === id);

// ---------- Página ----------

/** Desenha a situação da loja, os produtos e os horários. */
function mostrarPagina() {
    const situacao = situacaoDaLoja(cardapio.config);
    $('#situacao').textContent = situacao.texto;
    $('#situacao').classList.toggle('aberta', situacao.aberta);

    $('#produtos').innerHTML = cardapio.produtos.length
        ? html`${cardapio.produtos.map((p) => {
              const precos = p.variacoes.map((v) => v.preco);
              const varia = Math.min(...precos) !== Math.max(...precos);
              return html`<button class="produto" type="button" data-produto="${p.id}">
            <img src="${p.imagem}" alt="" loading="lazy">
            <span><h3>${p.nome}</h3><p>${p.descricao}</p><strong>${varia && 'A partir de '}${real(Math.min(...precos))}</strong></span>
        </button>`;
          })}`
        : 'O cardápio está sendo atualizado. Volte daqui a pouco.';
    $('#montar').hidden = !cardapio.produtos.length;
    $('#montar').textContent = cardapio.produtos[0]?.nome === 'Açaí' ? 'Montar meu açaí' : 'Começar o pedido';

    const { dia: hoje } = relogio(new Date());
    $('#horarios').innerHTML = html`${[1, 2, 3, 4, 5, 6, 0].map((i) => {
        const h = cardapio.config.horarios[i];
        const faixa = !h.aberto ? 'Fechado' : h.abre === h.fecha ? 'O dia todo' : `${h.abre} às ${h.fecha}`;
        return html`<tr class="${i === hoje && 'hoje'}"><td>${DIAS[i]}</td><td>${faixa}</td></tr>`;
    })}`;
    contar();
}

/** Atualiza o número da sacola e o atalho para o último pedido. */
function contar() {
    const quantos = sacola.reduce((soma, i) => soma + i.quantidade, 0);
    $('#contagem').textContent = quantos || '';
    const ultimo = guardado.ler('carioca_ultimo_pedido');
    $('#ultimo-pedido').hidden = !ultimo;
    if (ultimo) $('#ultimo-pedido').href = `pedido.html?chave=${ultimo}`;
}

function gravarSacola() {
    guardado.gravar('carioca_sacola', sacola);
    contar();
}

// ---------- Montagem ----------

/** Explica em uma frase quantas opções dá para escolher e quanto custa a mais. */
function regraDoGrupo(g) {
    const partes = [g.min ? `Escolha de ${g.min} a ${g.max}` : `Se quiser, escolha até ${g.max}`];
    if (g.extra) partes.push(`${g.gratis} já no preço, cada extra ${real(g.extra)}`);
    return `${partes.join('. ')}.`;
}

/** Abre a escolha de tamanho e acompanhamentos, com o preço mudando a cada toque. */
function abrirMontagem(produto, tamanho) {
    const inicial = Math.max(
        0,
        produto.variacoes.findIndex((v) => v.nome === tamanho),
    );
    montagem.innerHTML = html`<form>
        <div class="topo-dialogo"><h2 id="titulo-montagem">${produto.nome}</h2><button class="fechar" type="button" data-fechar aria-label="Fechar">×</button></div>
        <div class="corpo-dialogo">
            <div class="produto-escolhido"><img src="${produto.imagem}" alt=""><p>${produto.descricao}</p></div>
            <fieldset><legend>${produto.grupos.length ? 'Tamanho' : 'Versão'}</legend><div class="marcas">
                ${produto.variacoes.map((v, i) => html`<label class="marca"><input type="radio" name="variacao" value="${v.nome}" ${i === inicial && 'checked'}><span>${v.nome}, ${real(v.preco)}</span></label>`)}
            </div></fieldset>
            ${produto.grupos.map(grupoDe).map(
                (
                    g,
                ) => html`<fieldset data-grupo="${g.id}"><legend>${g.nome}<small>${regraDoGrupo(g)} <b data-conta></b></small></legend><div class="marcas">
                ${opcoesDo(g.id).map((o) => html`<label class="marca"><input type="checkbox" name="opcao" value="${o.id}" ${!o.disponivel && 'disabled'}><span>${o.disponivel ? html`${o.nome}${o.preco > 0 && ` + ${real(o.preco)}`}` : html`<span class="acabou">${o.nome}</span> acabou`}</span></label>`)}
            </div></fieldset>`,
            )}
        </div>
        <div class="pe-dialogo">
            <div class="quantidade"><button type="button" data-soma="-1" aria-label="Menos um">−</button><output name="quantidade">1</output><button type="button" data-soma="1" aria-label="Mais um">+</button></div>
            <button class="botao" type="submit"></button>
        </div>
    </form>`;
    const form = $('form', montagem);
    const montado = () => ({
        produto: produto.id,
        variacao: form.elements.variacao.value ?? $('[name=variacao]:checked', form).value,
        opcoes: $$('[name=opcao]:checked', form).map((c) => Number(c.value)),
        quantidade: Number(form.elements.quantidade.value),
    });

    function atualizar() {
        for (const campo of $$('[data-grupo]', form)) {
            const g = grupoDe(campo.dataset.grupo);
            const caixas = $$('input', campo);
            const marcadas = caixas.filter((c) => c.checked).length;
            const cheio = marcadas >= g.max;
            for (const c of caixas) {
                const esgotada = !cardapio.opcoes.find((o) => o.id === Number(c.value))?.disponivel;
                c.disabled = esgotada || (cheio && !c.checked && g.max > 1);
            }
            $('[data-conta]', campo).textContent = marcadas ? `${marcadas} de ${g.max}` : '';
        }
        // O preço aparece mesmo antes de cumprir o mínimo.
        const semMinimo = { ...cardapio, grupos: cardapio.grupos.map((g) => ({ ...g, min: 0 })) };
        $('[type=submit]', form).textContent = `Pôr na sacola, ${real(calcularItem(semMinimo, montado()).subtotal)}`;
    }

    form.addEventListener('change', (e) => {
        const campo = e.target.closest('[data-grupo]');
        // Em grupo de uma opção só, marcar outra troca a escolha.
        if (campo && e.target.checked && grupoDe(campo.dataset.grupo).max === 1) {
            $$('input', campo).forEach((c) => {
                c.checked = c === e.target;
            });
        }
        atualizar();
    });
    form.addEventListener('click', (e) => {
        const soma = Number(e.target.dataset.soma);
        if (!soma) return;
        form.elements.quantidade.value = Math.min(50, Math.max(1, Number(form.elements.quantidade.value) + soma));
        atualizar();
    });
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const item = montado();
        try {
            calcularItem(cardapio, item);
        } catch (falha) {
            return avisar(falha.message, true);
        }
        sacola.push(item);
        gravarSacola();
        montagem.close();
        avisar(`${produto.nome} está na sacola.`);
    });
    atualizar();
    montagem.showModal();
}

// ---------- Sacola ----------

const dados = guardado.ler('carioca_dados', { cliente: '', tipo: 'entrega', endereco: '', pagamento: 'pix' });
dados.observacao = '';

/** Desenha a sacola e os dados do pedido. Item que saiu do cardápio aparece com o motivo. */
function mostrarSacola() {
    const situacao = situacaoDaLoja(cardapio.config);
    const itens = sacola.map((item) => {
        try {
            return calcularItem(cardapio, item);
        } catch (falha) {
            return { falha: falha.message };
        }
    });
    const total = itens.reduce((soma, i) => soma + (i.subtotal ?? 0), 0);
    const comFalha = itens.some((i) => i.falha);
    const topo = html`<div class="topo-dialogo"><h2 id="titulo-sacola">Sua sacola</h2><button class="fechar" type="button" data-fechar aria-label="Fechar">×</button></div>`;

    if (!sacola.length) {
        dialogoSacola.innerHTML = html`${topo}<div class="corpo-dialogo vazio"><div><h3>Ainda não tem nada aqui</h3><p>Escolha um produto do cardápio para começar.</p><button class="botao" type="button" data-fechar>Ver o cardápio</button></div></div>`;
        return;
    }
    const radios = (nome, opcoes) =>
        html`<div class="marcas">${Object.entries(opcoes).map(([valor, rotulo]) => html`<label class="marca"><input type="radio" name="${nome}" value="${valor}" ${dados[nome] === valor && 'checked'}><span>${rotulo}</span></label>`)}</div>`;
    dialogoSacola.innerHTML = html`<form>${topo}
        <div class="corpo-dialogo">
            <div>${itens.map((item, i) => {
                const nome = cardapio.produtos.find((p) => p.id === sacola[i].produto)?.nome ?? 'Produto';
                return html`<div class="item">
                    <div><b>${item.nome ?? nome}</b>${item.falha ? html`<p class="falha">${item.falha}</p>` : html`<p>${item.detalhes.join(', ')}</p>`}</div>
                    <strong>${!item.falha && real(item.subtotal)}</strong>
                    <div class="quantidade"><button type="button" data-item="${i}" data-soma="-1" aria-label="Menos um ${nome}">−</button><output>${sacola[i].quantidade}</output><button type="button" data-item="${i}" data-soma="1" aria-label="Mais um ${nome}">+</button></div>
                    <button class="link" type="button" data-remover="${i}">Remover</button>
                </div>`;
            })}</div>
            <label class="campo">Seu nome<input name="cliente" value="${dados.cliente}" maxlength="60" autocomplete="name" required></label>
            <fieldset><legend>Como quer receber?</legend>${radios('tipo', { entrega: 'Entrega', retirada: 'Retirar na loja' })}</fieldset>
            <label class="campo" ${dados.tipo !== 'entrega' && 'hidden'}>Endereço de entrega<input name="endereco" value="${dados.endereco}" minlength="5" maxlength="160" autocomplete="street-address" ${dados.tipo === 'entrega' && 'required'}></label>
            <label class="campo">Observação (se precisar)<textarea name="observacao" rows="2" maxlength="200" placeholder="Portão verde, troco para 50">${dados.observacao}</textarea></label>
            <fieldset><legend>Pagamento<small>Na entrega ou na retirada.</small></legend>${radios('pagamento', PAGAMENTOS)}</fieldset>
        </div>
        <div class="pe-dialogo">
            <span class="total">Total ${real(total)}</span>
            <button class="botao" type="submit" ${(!situacao.aberta || comFalha) && 'disabled'}>${situacao.aberta ? 'Enviar pedido' : situacao.texto}</button>
        </div>
    </form>`;
}

dialogoSacola.addEventListener('input', (e) => {
    if (!e.target.name) return;
    dados[e.target.name] = e.target.value;
    guardado.gravar('carioca_dados', { ...dados, observacao: undefined });
    if (e.target.name === 'tipo') {
        const endereco = $('[name=endereco]', dialogoSacola);
        endereco.required = dados.tipo === 'entrega';
        endereco.closest('label').hidden = !endereco.required;
    }
});
dialogoSacola.addEventListener('click', (e) => {
    const { item, soma, remover } = e.target.dataset;
    if (remover !== undefined) sacola.splice(Number(remover), 1);
    else if (item !== undefined)
        sacola[item].quantidade = Math.min(50, Math.max(1, sacola[item].quantidade + Number(soma)));
    else return;
    gravarSacola();
    mostrarSacola();
    (item !== undefined
        ? $(`[data-item="${item}"][data-soma="${soma}"]`, dialogoSacola)
        : $('[data-fechar]', dialogoSacola)
    )?.focus();
});
dialogoSacola.addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = $('[type=submit]', dialogoSacola);
    botao.disabled = true;
    try {
        const { chave } = await api('POST', '/pedidos', { ...dados, itens: sacola });
        sacola = [];
        gravarSacola();
        guardado.gravar('carioca_ultimo_pedido', chave);
        location.href = `pedido.html?chave=${chave}`;
    } catch (falha) {
        await carregar();
        mostrarSacola();
        avisar(falha.message, true);
    }
});

// ---------- Início ----------

/** Busca o cardápio e só redesenha se algo mudou. */
async function carregar() {
    try {
        const novo = await api('GET', '/cardapio');
        const mudou = JSON.stringify(novo) !== JSON.stringify(cardapio);
        cardapio = novo;
        if (mudou) mostrarPagina();
    } catch (falha) {
        if (!cardapio) $('#produtos').textContent = falha.message;
    }
}

// A apresentação é outro site: a porta anterior no computador, a pasta de cima quando publicado.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
$('#apresentacao').href = local ? `${location.protocol}//${location.hostname}:${Number(location.port) - 1}/` : '../';
$('#demonstracao').hidden = !DEMONSTRACAO;
$('#produtos').addEventListener('click', (e) => {
    const id = Number(e.target.closest('[data-produto]')?.dataset.produto);
    if (id) abrirMontagem(cardapio.produtos.find((p) => p.id === id));
});
$('#montar').addEventListener('click', () => abrirMontagem(cardapio.produtos[0]));
$('#abrir-sacola').addEventListener('click', async () => {
    await carregar();
    if (!cardapio) return;
    mostrarSacola();
    dialogoSacola.showModal();
});
await carregar();
// Quem vem da apresentação já chega com o produto escolhido (?produto=1&tamanho=550 ml).
const chegada = new URLSearchParams(location.search);
const pedido = cardapio?.produtos.find((p) => p.id === Number(chegada.get('produto')));
if (pedido) {
    history.replaceState(null, '', location.pathname);
    abrirMontagem(pedido, chegada.get('tamanho'));
}
// Com um diálogo aberto a tela não muda embaixo da pessoa. O servidor confere tudo de novo no envio.
repetir(() => {
    if (!$('dialog[open]')) carregar().then(() => cardapio && mostrarPagina());
}, 30000);
