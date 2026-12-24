// Ajudantes de tela usados pelo cardápio e pelo painel.
const ESPECIAIS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Pronto {
    constructor(texto) {
        this.texto = texto;
    }
    toString() {
        return this.texto;
    }
}
const inserir = (v) => {
    if (Array.isArray(v)) return v.map(inserir).join('');
    if (v instanceof Pronto) return v.texto;
    return v === false || v == null ? '' : String(v).replace(/[&<>"']/g, (c) => ESPECIAIS[c]);
};
/** Monta HTML escapando todo valor inserido, menos o que já veio de outro html``. */
export const html = (partes, ...valores) => new Pronto(partes.reduce((s, p, i) => s + inserir(valores[i - 1]) + p));

export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
export const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 1250 vira "R$ 12,50". */
export const real = (centavos) => formato.format(centavos / 100);
/** "12,50" vira 1250. Devolve NaN se não for um preço. */
export const lerPreco = (texto) => {
    const limpo = String(texto)
        .trim()
        .replace(/^R\$\s*/, '')
        .replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(limpo) ? Math.round(Number(limpo) * 100) : NaN;
};

/** 1250 vira "12,50", para preencher um campo. */
export const escreverPreco = (centavos) => (centavos / 100).toFixed(2).replace('.', ',');

// Guardado aqui porque o diálogo onde ele está pode ser redesenhado.
const el = $('#aviso');

/** Mostra uma mensagem rápida no rodapé por alguns segundos. */
export function avisar(mensagem, erro = false) {
    el.textContent = mensagem;
    el.className = erro ? 'aviso visivel erro' : 'aviso visivel';
    // Um diálogo aberto fica acima de tudo, então o aviso precisa entrar nele.
    ($$('dialog[open]').at(-1) ?? document.body).append(el);
    clearTimeout(avisar.relogio);
    avisar.relogio = setTimeout(() => el.classList.remove('visivel'), 4000);
}

/** Clicar fora ou no botão de fechar encerra o diálogo. */
export function prepararDialogo(dialogo) {
    dialogo.addEventListener('click', (e) => {
        if (e.target === dialogo || e.target.closest('[data-fechar]')) dialogo.close();
    });
}

/** localStorage em JSON. Se o navegador bloquear a leitura, vale o padrão. */
export const guardado = {
    ler(nome, padrao) {
        try {
            return JSON.parse(localStorage.getItem(nome)) ?? padrao;
        } catch {
            return padrao;
        }
    },
    gravar(nome, valor) {
        localStorage.setItem(nome, JSON.stringify(valor));
    },
};

/** Repete a tarefa enquanto a aba estiver visível e quando ela volta à tela. */
export function repetir(tarefa, intervalo = 5000) {
    const rodar = () => {
        if (!document.hidden) tarefa();
    };
    setInterval(rodar, intervalo);
    document.addEventListener('visibilitychange', rodar);
    window.addEventListener('storage', rodar);
}
