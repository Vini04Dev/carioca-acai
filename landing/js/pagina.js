// A apresentação: cada seção é um palco preso na tela, e a rolagem decide em que ponto a cena está.
import { criarAbertura } from './abertura.js';
import { limitar, misturar, suave, trecho } from './contas.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];

// Cada link pode já chegar no cardápio com um produto escolhido.
for (const link of $$('[data-cardapio]'))
    link.href = `./cardapio/index.html${link.dataset.cardapio && `?${link.dataset.cardapio}`}`;

const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const secoes = Object.fromEntries(['abertura', 'montagem', 'calcadao', 'fim'].map((id) => [id, $(`#${id}`)]));
const chamada = $('.chamada');
const passos = $$('.passo');
const cheio = $('.cheio');
const frutas = $$('.fruta');
const nomes = $('.nomes');
const linhas = $$('.nomes p');
const copo = $('.copo');
const trilho = $('.trilho');
const irmaos = $('.irmaos');
const coqueiros = $('.coqueiros');
const piso = $('.piso div');
const montanha = $('.montanha');
const marcos = $$('.marco');
const estrada = $('#estrada');
const sol = $('.sol');
const cristo = $('.cristo');
const cume = $('.cume');
const viajante = $('.viajante');
const convite = $('.convite-orla div');
const fila = $('.fila');
const produtos = $$('.fila a');
const desfile = { x: 0, alvo: null, ritmo: 1, segura: false, espera: false };
const ponteiro = { x: 0, y: 0, sx: 0, sy: 0 };
const LADRILHO = 480; // largura do ladrilho de Ipanema em .piso
const ROSA = [255, 185, 198];
const CEU = [158, 223, 230]; // o fundo da montagem termina na cor do céu da praia
const SUBIR = 0.72; // parte da montanha usada para subir; o resto é o zoom no Cristo
const ALTURA = 6.8; // quantas telas de rolagem a montanha dura

// Medidas da tela, refeitas em medir().
let vw, vh, largTrilho, altMontanha, alturaSol, rosto, lugarCopo, lugarOrla;
let alturas = [];
let topos = {};

// Estado da animação.
let rio;
let rolagem = scrollY;
let antes = 0;

// ---------- Medidas ----------

/** A montanha é desenhada no tamanho real da tela, para a estrada e o Cristo não deformarem. */
function desenharMontanha() {
    const w = vw,
        h = altMontanha,
        cume = Math.max(vh * 0.62, 380),
        ombro = Math.min(w * 0.56, 400);
    for (const svg of $$('svg', montanha)) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const meio = w / 2,
        topo = Math.max(70, w * 0.06);
    const chao = cume + vh * 0.09,
        pe = Math.max(ombro + 60, w * 0.75);
    $('#morro').setAttribute(
        'd',
        `M${meio - topo} ${cume}Q${meio} ${cume - 22} ${meio + topo} ${cume}C${meio + topo * 1.5} ${chao} ${meio + ombro * 0.8} ${chao} ${meio + ombro} ${chao + vh * 0.12}S${meio + pe} ${h * 0.7} ${meio + pe} ${h}H${meio - pe}C${meio - pe} ${h * 0.7} ${meio - ombro - 20} ${chao + vh * 0.3} ${meio - ombro} ${chao + vh * 0.12}S${meio - topo * 1.5} ${chao} ${meio - topo} ${cume}Z`,
    );
    // A estrada vem de baixo, pelo meio da tela, e termina reta: passa pelo centro do texto e chega aos pés do Cristo.
    const voltas = 6,
        pe0 = h - vh * 0.3,
        reta = cume + vh * 0.13 + $('.cume').offsetHeight + vh * 0.12;
    let d = `M${meio} ${h + 20}V${pe0}`,
        xAnterior = meio,
        yAnterior = pe0;
    for (let i = 1; i <= voltas; i++) {
        const y = misturar(pe0, reta, i / voltas);
        const x = i === voltas ? meio : meio + (i % 2 ? 1 : -1) * Math.min(w, 1500) * misturar(0.17, 0.06, i / voltas);
        const dy = (yAnterior - y) * 0.5;
        d += `C${xAnterior} ${yAnterior - dy} ${x} ${y + dy} ${x} ${y}`;
        [xAnterior, yAnterior] = [x, y];
    }
    d += `V${cume - 8}`;
    for (const via of $$('.via')) via.setAttribute('d', d);
    const total = estrada.getTotalLength();
    estrada.style.strokeDasharray = total;
    // Comprimento e posição de cada ponto da estrada, para a ponta amarela acompanhar a tela.
    alturas = Array.from({ length: 361 }, (_, i) => {
        const l = (total * i) / 360;
        return [l, estrada.getPointAtLength(l).y];
    });
    $('.cristo').style.top = `${cume - $('.cristo').offsetHeight + 4}px`;
    alturaSol = cume - $('.cristo').offsetHeight * 0.72;
    rosto = cume - $('.cristo').offsetHeight * 0.93;
    sol.style.top = `${alturaSol}px`;
}

/** Guarda tamanhos e posições, para a rolagem não precisar perguntar ao navegador. */
function medir() {
    vw = document.documentElement.clientWidth;
    vh = innerHeight;
    largTrilho = trilho.scrollWidth;
    if (!calmo) secoes.calcadao.style.height = `${vh + largTrilho - vw + vh * ALTURA}px`; // na orla, um pixel rolado é um pixel andado; depois vem a montanha
    altMontanha = montanha.offsetHeight;
    desenharMontanha();
    for (const [nome, el] of Object.entries(secoes)) topos[nome] = el.offsetTop;
    // Pé do copo (centro da base) nos dois lugares, sem contar as transformações.
    const pe = (el) => ({
        x: el.offsetLeft + el.offsetWidth / 2,
        y: el.offsetTop + el.offsetHeight,
        h: el.offsetHeight,
    });
    lugarCopo = pe(copo);
    lugarOrla = pe(viajante);
    topos.pagina = document.documentElement.scrollHeight;
    rio?.medir();
    if (calmo) rio?.desenhar(0);
}

// ---------- Cenas ----------

/** Quanto da seção já passou, de 0 a 1. */
const dentro = (nome) => limitar((rolagem - topos[nome]) / Math.max(1, secoes[nome].offsetHeight - vh));

/** A seção aparece na tela agora? */
const visivel = (nome) => rolagem > topos[nome] - vh && rolagem < topos[nome] + secoes[nome].offsetHeight;

/** O Rio, a aproximação e a logo. */
function moverAbertura() {
    const p = dentro('abertura');
    rio?.desenhar(trecho(p, 0.02, 0.86), { x: ponteiro.sx, y: ponteiro.sy });
    const sai = trecho(p, 0.03, 0.14);
    chamada.style.opacity = 1 - sai;
    chamada.style.transform = `translateY(${sai * 60}px)`;
    chamada.style.visibility = sai === 1 ? 'hidden' : '';
}

/** Coloca o copo entre o lugar dele na montagem (t = 0) e o lugar na calçada (t = 1). */
function pousar(el, casa, t, y, giroCopo) {
    const alvo = (k) => misturar(lugarCopo[k], lugarOrla[k], t);
    el.style.transform = `translate(${alvo('x') - casa.x}px,${alvo('y') - casa.y + y}px) scale(${alvo('h') / casa.h}) rotate(${giroCopo}deg)`;
}

/** O copo enche, ganha as frutas e desce até a orla. */
function moverMontagem(agora) {
    // A última tela da seção é a orla subindo por trás, com o copo descendo até ela.
    const p = limitar((rolagem - topos.montagem) / (topos.calcadao - vh - topos.montagem)),
        desce = trecho(rolagem, topos.calcadao - vh, topos.calcadao);
    passos.forEach((el, i) => {
        const inicio = [-0.1, 0.26, 0.48, 0.72][i],
            fim = [0.26, 0.48, 0.72, 2][i];
        const v =
            trecho(p, inicio, inicio + 0.05) * (1 - (i === 3 ? trecho(desce, 0, 0.3) : trecho(p, fim - 0.05, fim)));
        el.style.opacity = v;
        el.style.transform = `translateY(${(p < inicio + 0.06 ? 1 : -1) * (i === 3 && desce ? 3 : 1) * (1 - v) * 40}px)`;
    });
    // O açaí sobe até a altura do creme, espera, e depois o creme enche o resto (medido na foto).
    const nivel = misturar(101, 60, suave(trecho(p, 0.03, 0.22))) - 45 * suave(trecho(p, 0.28, 0.44));
    // Quanto mais cheio, mais o copo balança e mais forte o açaí bate nas paredes; antes da fruta, sossega.
    const cheia = trecho(p, 0.02, 0.4),
        agito = trecho(p, 0, 0.04) * (1 - suave(trecho(p, 0.42, 0.5)));
    const balanco = Math.sin(agora * 0.0034) * agito * misturar(1.2, 3.6, cheia);
    const forca = agito * misturar(0.7, 2.4, cheia),
        tomba = Math.cos(agora * 0.0034 + 0.5) * agito * misturar(1.5, 7, cheia);
    const borda = Array.from({ length: 33 }, (_, i) => {
        const x = i / 32,
            onda = Math.sin(x * 9 + agora * 0.006) + 0.55 * Math.sin(x * 17 - agora * 0.0085);
        return `${x * 100}% ${Math.max(15, nivel + onda * forca + (x - 0.5) * tomba)}%`;
    });
    cheio.style.clipPath = nivel < 15.1 && !agito ? 'none' : `polygon(${borda.join()},100% 101%,0 101%)`;
    frutas.forEach((el, i) => {
        const t = trecho(p, 0.5 + i * 0.07, 0.62 + i * 0.07),
            falta = (1 - t) ** 2;
        el.style.opacity = trecho(t, 0, 0.3);
        el.style.transform = `translateY(${-falta * 42 - Math.sin(trecho(t, 0.72, 1) * Math.PI) * 1.6}%) rotate(${falta * (i ? 16 : -18)}deg)`;
    });
    // As listras continuam andando enquanto a orla chega, cada vez mais fora de foco.
    const some = trecho(rolagem, topos.calcadao - vh * 1.35, topos.calcadao - vh * 0.5);
    nomes.style.opacity = trecho(p, 0.7, 0.8) * (1 - some ** 1.5);
    nomes.style.filter = some ? `blur(${(some * 22).toFixed(1)}px)` : '';
    nomes.style.visibility = some === 1 ? 'hidden' : '';
    linhas.forEach((el, i) => {
        el.style.transform = `translateX(${(i % 2 ? -1 : 1) * (misturar(-26, 6, trecho(p, 0.66, 1)) + desce * 9) - (i % 2 ? 22 : 8)}%)`;
    });
    const entra = (1 - suave(trecho(rolagem, topos.montagem - vh * 0.7, topos.montagem))) * 0.3 * lugarCopo.h;
    pousar(
        copo,
        lugarCopo,
        suave(desce),
        entra,
        balanco + ponteiro.sx * 1.5 * (1 - desce) + Math.sin(desce * Math.PI) * 5,
    );
    convite.style.opacity = vw < vh ? trecho(desce, 0.6, 0.95) : 1; // no celular o copo passa na frente do texto
    // Quando a orla assume a tela, o copo passa a ser o dela, no mesmo lugar, e segue com a calçada.
    const naOrla = scrollY >= topos.calcadao;
    copo.style.visibility = naOrla ? 'hidden' : '';
    viajante.style.visibility = naOrla ? '' : 'hidden';
    pousar(viajante, lugarOrla, suave(desce), 0, 0);
    const cor = suave(trecho(p, 0.86, 1));
    secoes.montagem.style.backgroundColor = `rgb(${ROSA.map((v, i) => Math.round(misturar(v, CEU[i], cor)))})`;
}

/** A rolagem vira passeio para o lado. Cada camada anda num ritmo, para dar profundidade. */
function moverCalcadao() {
    const fim = largTrilho - vw,
        desvio = limitar(rolagem - topos.calcadao, 0, fim);
    trilho.style.transform = `translate3d(${-desvio}px,0,0)`;
    irmaos.style.transform = `translate3d(${-desvio * 0.05}px,0,0)`;
    coqueiros.style.transform = `translate3d(${-desvio}px,0,0)`;
    piso.style.transform = `rotateX(58deg) translate3d(${-((desvio * 0.86) % LADRILHO)}px,0,0)`;
    moverMontanha(desvio, fim);
}

/**
 * A montanha é o último painel da orla: entra pela direita junto com o resto e, quando
 * encosta, a câmera passa a subir. Por isso a estrada é uma linha só, da calçada ao cume.
 */
function moverMontanha(desvio, fim) {
    const lado = fim - desvio;
    const p = limitar((rolagem - topos.calcadao - fim) / (vh * ALTURA));
    montanha.style.visibility = lado > vw ? 'hidden' : '';
    if (lado > vw) return;
    const sobe = trecho(p, 0, SUBIR),
        zoom = trecho(p, SUBIR + 0.05, 0.97);
    const andar = -(altMontanha - vh) * suave(sobe),
        s = Math.exp(suave(zoom) * Math.log(5));
    const subiu = altMontanha - vh + andar; // quanto falta de montanha acima da tela
    // Zoom: o rosto do Cristo vai para o meio da tela enquanto tudo cresce em volta dele.
    const alvo = misturar(rosto - subiu, vh / 2, suave(zoom));
    montanha.style.transform =
        zoom > 0
            ? `translate3d(0,${alvo}px,0) scale(${s}) translate3d(0,${-rosto}px,0)`
            : `translate3d(${lado}px,${-subiu}px,0)`;
    // O sol cresce um pouco mais que a cena e, no fim, a luz engole a estátua.
    sol.style.transform = `translate(-50%,-50%) scale(${misturar(0.55, 1, suave(trecho(sobe, 0.6, 1))) * (1 + zoom * 1.2)})`;
    cristo.style.opacity = 1 - suave(trecho(zoom, 0.55, 0.92));
    cume.style.opacity = 1 - trecho(zoom, 0, 0.14);
    // A ponta amarela entra pela borda de baixo quando a subida começa e vai até o meio da tela.
    const l = ate(subiu + vh * misturar(1.04, 0.5, suave(trecho(sobe, 0, 0.22))));
    estrada.style.strokeDashoffset = alturas.at(-1)[0] - l;
    for (const el of marcos) el.classList.toggle('chegou', el.offsetTop - subiu > vh * 0.1 && lado < 1);
}

/** Comprimento da estrada quando ela chega à altura `y`. */
function ate(y) {
    const i = alturas.findIndex((a) => a[1] <= y);
    if (i < 1) return alturas.at(i)[0];
    const [a, b] = [alturas[i - 1], alturas[i]];
    return misturar(a[0], b[0], (a[1] - y) / (a[1] - b[1] || 1));
}

// ---------- Desfile dos produtos ----------

/** Distância entre um produto e o próximo: a fila inteira é sempre mais larga que a tela. */
const passoDaFila = () => Math.max(vw * (calmo ? 0.19 : 0.26), fila.clientHeight * 0.72);

/** Anda a fila para o lado. São recortes planos: ficam de frente, do mesmo tamanho, e só gingam sobre a base. */
function moverFim(agora = 0, dt = 0) {
    const passo = passoDaFila(),
        total = passo * produtos.length;
    // Para e volta a andar aos poucos, sem tranco.
    desfile.ritmo += ((desfile.espera || desfile.segura ? 0 : 1) - desfile.ritmo) * (1 - Math.exp(-dt / 250));
    if (desfile.alvo !== null) desfile.x += (desfile.alvo - desfile.x) * (1 - Math.exp(-dt / 160));
    else if (!desfile.segura) desfile.x -= dt * 0.045 * desfile.ritmo;
    produtos.forEach((el, i) => {
        // O produto do meio da lista começa no centro; quem sai de um lado volta pelo outro.
        const x = (((((i - 2) * passo + desfile.x + total / 2) % total) + total) % total) - total / 2;
        el.style.transform = `translate(-50%,0) translateX(${x}px)`;
        if (calmo) return;
        const ginga = agora * 0.0021 + i * 1.9;
        el.firstElementChild.style.transform = `translateY(${-Math.abs(Math.sin(ginga)) * 9}px) rotate(${Math.cos(ginga) * 2.2}deg)`;
    });
}

/** Arrastar leva a fila junto; o mouse em cima ou o Tab fazem ela esperar. */
function ligarFila() {
    let x = null,
        andou = 0;
    fila.addEventListener('dragstart', (e) => e.preventDefault());
    fila.addEventListener('pointerdown', (e) => {
        x = e.clientX;
        andou = 0;
        desfile.segura = true;
        desfile.alvo = null;
    });
    addEventListener('pointermove', (e) => {
        if (x === null) return;
        desfile.x += e.clientX - x;
        andou += Math.abs(e.clientX - x);
        x = e.clientX;
        if (calmo) moverFim();
    });
    for (const tipo of ['pointerup', 'pointercancel'])
        addEventListener(tipo, () => {
            x = null;
            desfile.segura = false;
        });
    // Quem arrastou não queria abrir o produto.
    fila.addEventListener('click', (e) => {
        if (andou > 6) e.preventDefault();
    });
    fila.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') desfile.espera = true;
    });
    fila.addEventListener('pointerleave', () => {
        desfile.espera = fila.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    });
    produtos.forEach((el, i) =>
        el.addEventListener('focus', () => {
            if (!el.matches(':focus-visible')) return;
            const total = passoDaFila() * produtos.length,
                falta = -(i - 2) * passoDaFila() - desfile.x;
            desfile.espera = true;
            desfile.alvo = desfile.x + falta - Math.round(falta / total) * total;
            if (calmo) {
                desfile.x = desfile.alvo;
                moverFim();
            }
        }),
    );
    fila.addEventListener('focusout', () => {
        desfile.espera = false;
        desfile.alvo = null;
    });
}

/** Um quadro: suaviza a rolagem e o ponteiro e move só as cenas visíveis. */
function animar(agora) {
    requestAnimationFrame(animar);
    const dt = Math.min(50, agora - antes || 16),
        k = 1 - Math.exp(-dt / 80);
    antes = agora;
    rolagem += (scrollY - rolagem) * k;
    if (Math.abs(scrollY - rolagem) < 0.3) rolagem = scrollY;
    ponteiro.sx += (ponteiro.x - ponteiro.sx) * k * 0.5;
    ponteiro.sy += (ponteiro.y - ponteiro.sy) * k * 0.5;
    // Só mexe no que está na tela, e uma vez a mais ao sair, para a cena terminar no lugar.
    for (const [nome, mover] of Object.entries({
        abertura: moverAbertura,
        montagem: moverMontagem,
        calcadao: moverCalcadao,
        fim: moverFim,
    })) {
        const agoraVisivel = visivel(nome);
        if (agoraVisivel || mover.estava) mover(agora, dt);
        mover.estava = agoraVisivel;
    }
}

// ---------- Início ----------

/** Espera as fontes e a abertura, mede tudo e liga a animação. */
async function comecar() {
    if (!calmo) document.body.classList.add('movimento');
    await Promise.all([
        document.fonts.ready,
        criarAbertura($('#rio'))
            .then((r) => {
                rio = r;
            })
            .catch((falha) => console.warn('Sem a abertura:', falha.message)),
    ]);
    medir();
    // Imagens e fontes que chegam depois mudam as medidas.
    new ResizeObserver(() => {
        if (document.documentElement.scrollHeight !== topos.pagina || trilho.scrollWidth !== largTrilho) medir();
    }).observe(document.body);
    addEventListener('resize', () => {
        medir();
        if (calmo) moverFim();
    });
    ligarFila();
    moverFim();
    if (calmo) return;
    addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
            ponteiro.x = (e.clientX / vw) * 2 - 1;
            ponteiro.y = (e.clientY / vh) * 2 - 1;
        }
    });
    // Tab até um link fora da tela: em vez de o navegador empurrar o palco, a página rola até ele.
    secoes.calcadao.addEventListener('focusin', (e) => {
        const p = e.target.closest('.painel');
        if (!p || !e.target.matches(':focus-visible')) return;
        // No quadro seguinte, depois da rolagem do próprio navegador.
        requestAnimationFrame(() =>
            scrollTo({ top: topos.calcadao + limitar(p.offsetLeft + p.offsetWidth / 2 - vw / 2, 0, largTrilho - vw) }),
        );
    });
    // A montanha está dentro de um palco preso: o atalho rola até o primeiro passo dela.
    $('a[href="#como-pedir"]').addEventListener('click', (e) => {
        e.preventDefault();
        scrollTo({ top: topos.calcadao + largTrilho - vw + vh * ALTURA * SUBIR * 0.1 });
    });
    for (const mover of [moverAbertura, moverMontagem, moverCalcadao]) mover(0);
    requestAnimationFrame(animar);
    // Decodifica as fotos antes de elas aparecerem, para a rolagem não engasgar.
    for (const img of $$('main img')) img.decode().catch(() => {});
}
comecar();
