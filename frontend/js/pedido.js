// Acompanhamento do pedido pelo cliente, a partir da chave que vem no endereço.
import { api } from './api.js';
import { DEMONSTRACAO } from './ambiente.js';
import { pagoEm } from './regras.js';
import { $, html, real, repetir } from './util.js';

const chave = new URLSearchParams(location.search).get('chave');
let anterior;

const TITULOS = {
    novo: 'Pedido enviado, a loja já vai responder',
    aceito: 'Seu pedido está sendo preparado',
    concluido: 'Pedido entregue. Bom apetite!',
    recusado: 'A loja não pôde aceitar este pedido',
};

/** Desenha a situação atual, os passos e o resumo do pedido. */
function mostrar(p) {
    const entrega = p.tipo === 'entrega';
    const passos = ['novo', 'aceito', 'pronto', 'concluido'];
    const nomes = [
        'Enviado',
        'Em preparo',
        entrega ? 'Saiu para entrega' : 'Pronto para retirar',
        entrega ? 'Entregue' : 'Retirado',
    ];
    const atual = passos.indexOf(p.status);
    $('#pedido').innerHTML = html`
        <h1>${p.status === 'pronto' ? (entrega ? 'Seu pedido saiu para entrega' : 'Pronto! Pode vir buscar') : TITULOS[p.status]}</h1>
        <p>Pedido ${p.id}, de ${p.cliente}.</p>
        ${
            p.status === 'recusado'
                ? html`<p class="recusa"><b>Motivo:</b> ${p.motivo}</p><p><a class="botao" href="index.html#cardapio">Fazer outro pedido</a></p>`
                : html`<ol class="passos">${nomes.map((nome, i) => html`<li class="${i <= atual && 'feito'} ${i === atual && 'atual'}" ${i === atual && 'aria-current=step'}>${nome}</li>`)}</ol>`
        }
        <section class="resumo">
            ${p.itens.map((i) => html`<div class="item"><div><b>${i.quantidade}x ${i.nome}</b><p>${i.detalhes.join(', ')}</p></div><strong>${real(i.subtotal)}</strong></div>`)}
            <p class="total"><span>Total em ${pagoEm(p.pagamento)}</span><span>${real(p.total)}</span></p>
        </section>`;
}

/** Busca o pedido e redesenha quando a loja muda a situação. */
async function carregar() {
    try {
        const pedido = await api('GET', `/pedidos/${encodeURIComponent(chave ?? '')}`);
        if (pedido.status !== anterior) mostrar(pedido);
        anterior = pedido.status;
    } catch (falha) {
        if (anterior) return;
        $('#pedido').innerHTML =
            html`<h1>${falha.status === 404 ? 'Não achamos este pedido' : 'Não deu para buscar o pedido'}</h1><p class="explica">${falha.status === 404 ? 'Confira se o link está completo.' : falha.message}</p><a class="botao" href="index.html">Voltar ao cardápio</a>`;
    }
}

$('#demonstracao').hidden = !DEMONSTRACAO;
await carregar();
repetir(carregar);
