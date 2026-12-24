// A abertura: o Rio de longe, a câmera avança entre os morros, o Cristo chega e vira o "i" da logo.
// Tudo é desenhado num canvas. A unidade dos morros é a altura da tela, e o ponto (0, 0) é o pé do Cristo.
import { misturar, sorte, suave, trecho } from './contas.js';

const CORES = { fundo: '#ffb9c6', selo: [153, 0, 153], sol: [255, 236, 190], poente: [255, 128, 110] };
const PERTO = 11; // quantas vezes o Corcovado cresce até a câmera chegar

/** Ondulação suave em três tamanhos, para a pedra parecer pedra de longe e de perto. */
function rugas(x, semente) {
    let soma = 0;
    for (const [passo, peso] of [
        [24, 1],
        [75, 0.45],
        [230, 0.2],
    ]) {
        const i = Math.floor(x * passo),
            t = suave(x * passo - i);
        soma += (misturar(sorte(i + semente), sorte(i + 1 + semente), t) - 0.5) * peso;
    }
    return soma;
}
/** Contorno de morro: pontos ligados em curva, com pedra ou copas de árvore na borda. */
function crista(pontos, aspereza, semente, { copas = 0, passo = 0.006 } = {}) {
    const linha = [];
    let andou = 0;
    for (let i = 0; i < pontos.length - 1; i++) {
        const [a, b, c, d] = [pontos[i - 1] ?? pontos[i], pontos[i], pontos[i + 1], pontos[i + 2] ?? pontos[i + 1]];
        const trecho = Math.hypot(c[0] - b[0], c[1] - b[1]),
            passos = Math.max(4, Math.ceil(trecho / passo));
        for (let p = 0; p < passos; p++) {
            const t = p / passos,
                t2 = t * t,
                t3 = t2 * t;
            const eixo = (k) =>
                0.5 *
                (2 * b[k] +
                    (c[k] - a[k]) * t +
                    (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
                    (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
            const onde = andou + trecho * t;
            const folhas = copas * Math.sqrt(Math.abs(Math.sin(onde * 62 + sorte(Math.floor(onde * 9) + semente))));
            linha.push([eixo(0), eixo(1) + rugas(onde, semente) * aspereza - folhas]);
        }
        andou += trecho;
    }
    linha.push(pontos.at(-1));
    return linha;
}

/** Fecha um contorno por baixo, para dar para pintar. */
function forma(linha, base = 3) {
    const f = new Path2D();
    linha.forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)));
    f.lineTo(linha.at(-1)[0], base);
    f.lineTo(linha[0][0], base);
    f.closePath();
    return f;
}
/** O lado sem sol de um morro: começa no cume e se apaga para a direita. */
function sombra([x, y], [xPe, yPe], largura, semente) {
    const f = new Path2D(),
        borda = crista(
            [
                [x, y - 0.05],
                [misturar(x, xPe, 0.35) + 0.012, misturar(y, yPe, 0.3)],
                [misturar(x, xPe, 0.6) - 0.01, misturar(y, yPe, 0.62)],
                [xPe, yPe],
            ],
            0.012,
            semente,
            { passo: 0.003 },
        );
    borda.forEach((p, i) => (i ? f.lineTo(...p) : f.moveTo(...p)));
    f.lineTo(xPe + largura, yPe);
    f.lineTo(x + largura, y - 0.05);
    f.closePath();
    return { forma: f, de: x, ate: x + largura };
}

/** Tronco e folhas de uma palmeira, com a base em (x, y). */
function palmeira(x, y, altura, inclina, semente) {
    const f = new Path2D(),
        topo = [x + inclina, y - altura],
        g = altura * 0.028;
    f.moveTo(x - g, y);
    f.quadraticCurveTo(x - g + inclina * 0.2, y - altura * 0.6, topo[0] - g * 0.5, topo[1]);
    f.lineTo(topo[0] + g * 0.5, topo[1]);
    f.quadraticCurveTo(x + g + inclina * 0.3, y - altura * 0.6, x + g, y);
    f.closePath();
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI * (0.02 + (i / 9) * 0.96) + (sorte(i + semente) - 0.5) * 0.25,
            c = altura * (0.42 + sorte(i + semente + 4) * 0.12);
        const fim = [topo[0] + Math.cos(a) * c, topo[1] + Math.sin(a) * c * 0.55 + c * 0.42];
        const meio = [topo[0] + Math.cos(a) * c * 0.62, topo[1] + Math.sin(a) * c * 0.8 - c * 0.08];
        f.moveTo(...topo);
        f.quadraticCurveTo(meio[0], meio[1] - c * 0.05, ...fim);
        f.quadraticCurveTo(meio[0], meio[1] + c * 0.17, ...topo);
    }
    return f;
}

// longe: distância da câmera (o Corcovado está em 100). cor: no alto e na névoa do pé.

/** Os morros, do mais longe ao mais perto. */
function criarMorros() {
    const serra = crista(
        [
            [-2.6, 0.16],
            [-2.1, 0.09],
            [-1.7, 0.13],
            [-1.2, 0.07],
            [-0.8, 0.12],
            [-0.35, 0.09],
            [0.3, 0.12],
            [0.8, 0.08],
            [1.3, 0.13],
            [1.9, 0.08],
            [2.6, 0.15],
        ],
        0.02,
        1,
    );
    const corcovado = crista(
        [
            [-1.5, 0.33],
            [-1, 0.27],
            [-0.62, 0.215],
            [-0.4, 0.17],
            [-0.22, 0.12],
            [-0.1, 0.055],
            [-0.035, 0.006],
            [0, 0],
            [0.03, 0.004],
            [0.06, 0.05],
            [0.1, 0.13],
            [0.2, 0.18],
            [0.42, 0.215],
            [0.8, 0.26],
            [1.5, 0.33],
        ],
        0.016,
        5,
        { passo: 0.0012 },
    )
        // O platô do Cristo é liso: a pedra só enruga dali para fora.
        .map(([x, y]) => [
            x,
            Math.abs(x) < 0.009
                ? 0
                : Math.max(
                      y,
                      (Math.abs(x) - 0.009) * 0.16 + rugas(x + 5, 3) * 0.004 * trecho(Math.abs(x), 0.009, 0.03),
                  ),
        ]);
    const irmaos = crista(
        [
            [-2.6, 0.2],
            [-1.95, 0.14],
            [-1.5, 0.16],
            [-1.22, 0.05],
            [-1.08, -0.035],
            [-1.0, -0.02],
            [-0.92, 0.065],
            [-0.85, 0.075],
            [-0.76, 0.03],
            [-0.69, 0.045],
            [-0.6, 0.15],
            [-0.45, 0.24],
            [-0.2, 0.32],
            [0.1, 0.4],
        ],
        0.014,
        9,
    );
    const acucar = crista(
        [
            [0.05, 0.4],
            [0.3, 0.3],
            [0.42, 0.21],
            [0.52, 0.185],
            [0.62, 0.2],
            [0.7, 0.225],
            [0.755, 0.17],
            [0.79, 0.05],
            [0.85, -0.02],
            [0.92, -0.035],
            [0.985, -0.005],
            [1.04, 0.09],
            [1.09, 0.2],
            [1.25, 0.28],
            [1.6, 0.25],
            [2.6, 0.3],
        ],
        0.01,
        13,
    );
    const mata = crista(
        [
            [-2.6, 0.08],
            [-1.7, 0.15],
            [-1.2, 0.2],
            [-0.7, 0.24],
            [-0.3, 0.3],
            [0.15, 0.36],
            [0.5, 0.33],
            [0.95, 0.28],
            [1.4, 0.2],
            [2.6, 0.1],
        ],
        0.03,
        21,
        { copas: 0.012 },
    );
    const perto = crista(
        [
            [-2.6, 0.24],
            [-1.5, 0.34],
            [-0.9, 0.42],
            [-0.3, 0.47],
            [0.3, 0.5],
            [0.9, 0.44],
            [1.5, 0.33],
            [2.6, 0.2],
        ],
        0.03,
        33,
        { copas: 0.02 },
    );
    const cabo = new Path2D();
    cabo.moveTo(0.52, 0.185);
    cabo.quadraticCurveTo(0.72, 0.12, 0.88, -0.028);
    return [
        { longe: 170, forma: forma(serra), cor: ['#eba3b4', '#ffd0b4'], pe: 0.3 },
        {
            longe: 100,
            forma: forma(corcovado),
            cor: ['#a9558f', '#e2909f'],
            pe: 0.4,
            sombras: [sombra([0.012, 0.002], [0.09, 0.42], 0.75, 3)],
            tom: '92,24,104',
            cristo: true,
        },
        {
            longe: 62,
            canto: [-1.0, 0.12],
            forma: forma(irmaos),
            cor: ['#8a3a86', '#b7608f'],
            pe: 0.42,
            sombras: [sombra([-1.06, -0.034], [-1.0, 0.4], 0.26, 7), sombra([-0.74, 0.031], [-0.7, 0.4], 0.5, 11)],
            tom: '59,8,66',
        },
        {
            longe: 44,
            forma: forma(acucar),
            cor: ['#74277a', '#a3467f'],
            canto: [0.92, 0.84],
            pe: 0.44,
            sombras: [sombra([0.93, -0.034], [0.95, 0.42], 0.6, 17), sombra([0.53, 0.186], [0.56, 0.42], 0.24, 19)],
            tom: '43,5,49',
            cabo,
        },
        { longe: 25, forma: forma(mata), cor: ['#52135f', '#8d3480'], pe: 0.75 },
        {
            longe: 13,
            forma: forma(perto),
            cor: ['#330a40', '#3b0842'],
            pe: 0.8,
            palmas: [
                palmeira(-0.98, 0.45, 0.3, 0.05, 2),
                palmeira(-0.86, 0.46, 0.21, -0.03, 8),
                palmeira(1.02, 0.45, 0.33, -0.06, 5),
            ],
        },
    ];
}

/** Prepara a cena e devolve as funções de desenhar e de medir de novo. */
export async function criarAbertura(tela) {
    const pincel = tela.getContext('2d');
    const [pecas, relevo] = await Promise.all([
        fetch('img/logo.json').then((r) => r.json()),
        new Promise((ok, erro) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.onerror = erro;
            i.src = 'img/cristo-relevo.webp';
        }),
    ]);
    const logo = Object.fromEntries(Object.entries(pecas).map(([k, d]) => [k, new Path2D(d)]));
    const morros = criarMorros();
    // O contorno do selo em raios, para o sol redondo ondular até virar selo.
    const contorno = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    contorno.setAttribute('d', pecas.selo);
    const tamanho = contorno.getTotalLength();
    const bordaSelo = Array.from({ length: 240 }, (_, i) => {
        const p = contorno.getPointAtLength((i / 240) * tamanho);
        return [p.x - 246, p.y - 249];
    });
    let w = 0,
        h = 0;

    function medir() {
        const caixa = tela.getBoundingClientRect(),
            dpr = Math.min(devicePixelRatio, 2);
        w = caixa.width;
        h = caixa.height;
        tela.width = Math.round(w * dpr);
        tela.height = Math.round(h * dpr);
        pincel.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /** t: 0 no Rio de longe, 1 com a logo inteira. */
    function desenhar(t, ponteiro = { x: 0, y: 0 }) {
        const c = pincel,
            emPe = w < h;
        const voo = suave(trecho(t, 0, 0.62));
        const forma2d = suave(trecho(t, 0.6, 0.78));
        const letras = trecho(t, 0.68, 0.94);
        const plano = suave(trecho(t, 0.52, 0.74));

        // Tamanho final: o selo cabe na tela. Em u, uma unidade da logo.
        const uFinal = Math.min(h * 0.74, w * 0.84) / 480;
        const crescer = PERTO ** voo;
        const uPerto = uFinal * 1.75,
            uLonge = uPerto / PERTO;
        const u = uLonge * crescer * misturar(1, 1 / 1.75, suave(trecho(t, 0.6, 0.86)));
        // Pé do Cristo na tela: começa no alto, termina onde a logo o quer.
        const x = misturar(w * (emPe ? 0.5 : 0.56), w / 2, voo) - ponteiro.x * 10 * (1 - voo);
        const y0 = h * (emPe ? 0.36 : 0.4),
            yFim = h / 2 + (302 - 249) * uFinal;
        const y = misturar(misturar(y0, h * 0.82, voo ** 1.6), yFim, suave(trecho(t, 0.6, 0.86)));
        const centro = [x, y - (302 - 249) * u]; // centro do selo

        const ceu = c.createLinearGradient(0, 0, 0, h * 0.75);
        ceu.addColorStop(0, '#f78fae');
        ceu.addColorStop(0.45, '#ffb49f');
        ceu.addColorStop(1, '#ffe0a6');
        c.fillStyle = ceu;
        c.fillRect(0, 0, w, h);
        if (plano > 0) {
            c.globalAlpha = plano;
            c.fillStyle = CORES.fundo;
            c.fillRect(0, 0, w, h);
            c.globalAlpha = 1;
        }

        // O sol atrás do Cristo vira o selo.
        const raio = 238 * u * misturar(1.15, 1, forma2d),
            vira = suave(trecho(t, 0.5, 0.72));
        // Passa pelo laranja, para o meio do caminho não ficar cinza.
        const cor = CORES.sol.map((v, i) =>
            Math.round(
                vira < 0.4
                    ? misturar(v, CORES.poente[i], vira / 0.4)
                    : misturar(CORES.poente[i], CORES.selo[i], (vira - 0.4) / 0.6),
            ),
        );
        if (vira < 1) {
            const brilho = c.createRadialGradient(...centro, raio * 0.6, ...centro, raio * 2.4);
            brilho.addColorStop(0, `rgba(255,240,200,${0.75 * (1 - vira)})`);
            brilho.addColorStop(1, 'rgba(255,240,200,0)');
            c.fillStyle = brilho;
            c.fillRect(0, 0, w, h);
        }
        c.fillStyle = `rgb(${cor})`;
        c.beginPath();
        for (const [px, py] of bordaSelo) {
            const r = Math.hypot(px, py),
                k = misturar(raio / r, u, forma2d);
            c.lineTo(centro[0] + px * k, centro[1] + py * k);
        }
        c.fill();

        // Morros, do mais longe ao mais perto. Quem a câmera já passou não é desenhado.
        const andou = 100 * (1 - 1 / crescer);
        const desce = suave(trecho(t, 0.56, 0.74)) * h * 1.1;
        const pintarCristo = () => {
            c.save();
            c.translate(x, y);
            c.scale(u, u);
            c.translate(-245, -302);
            if (forma2d < 1) c.drawImage(relevo, 192, 175, 106, 127);
            c.globalAlpha = Math.max(forma2d, 1 - trecho(voo, 0, 0.3));
            c.fillStyle = '#fff';
            c.fill(logo.cristo, 'evenodd');
            c.restore();
        };
        for (const m of morros) {
            const falta = m.longe - andou;
            if (falta <= m.longe * 0.02) continue;
            const s = (m.longe / falta) * h;
            // Pão de Açúcar e Dois Irmãos ficam sempre nos cantos, seja qual for a largura da tela.
            const [canto, lugar] = m.canto ?? [],
                dx = m.canto ? (w * lugar - w * (emPe ? 0.5 : 0.56)) / h - canto : 0,
                dy = m.canto && emPe ? 0.07 : 0;
            c.save();
            c.translate(x - ((ponteiro.x * 900) / falta) * (1 - voo), y + desce);
            c.scale(s, s);
            c.translate(dx, dy);
            // Some de leve ao passar rente à câmera.
            c.globalAlpha = m.cristo ? 1 : trecho(falta / m.longe, 0.03, 0.14);
            const g = c.createLinearGradient(0, -0.04, 0, m.pe);
            g.addColorStop(0, m.cor[0]);
            g.addColorStop(1, m.cor[1]);
            if (m.palmas) {
                c.fillStyle = m.cor[0];
                for (const p of m.palmas) c.fill(p);
            }
            c.fillStyle = g;
            c.fill(m.forma);
            if (m.sombras) {
                c.clip(m.forma);
                for (const f of m.sombras) {
                    const apaga = c.createLinearGradient(f.de, 0, f.ate, 0);
                    apaga.addColorStop(0, `rgba(${m.tom},.42)`);
                    apaga.addColorStop(1, `rgba(${m.tom},0)`);
                    c.fillStyle = apaga;
                    c.fill(f.forma);
                }
            }
            c.restore();
            if (m.cabo && !emPe) {
                c.save();
                c.translate(x - ((ponteiro.x * 900) / falta) * (1 - voo), y + desce);
                c.scale(s, s);
                c.translate(dx, dy);
                c.lineWidth = 0.0016;
                c.strokeStyle = 'rgba(59,8,66,.6)';
                c.stroke(m.cabo);
                c.restore();
            }
            if (m.cristo && !desce) pintarCristo();
        }
        if (desce) pintarCristo();

        // As letras chegam dos dois lados e o arco se abre a partir do meio.
        if (letras > 0) {
            const entra = (a, b) => suave(trecho(letras, a, b));
            c.fillStyle = '#fff';
            const peca = (qual, dx, alfa) => {
                c.save();
                c.translate(centro[0] + dx, centro[1]);
                c.scale(u, u);
                c.translate(-246, -249);
                c.globalAlpha = alfa;
                c.fill(logo[qual], 'evenodd');
                c.restore();
            };
            const n = entra(0, 0.55);
            peca('car', -(1 - n) * w * 0.3, n);
            peca('oca', (1 - n) * w * 0.3, n);
            const a = entra(0.4, 1);
            if (a > 0) {
                c.save();
                c.beginPath();
                c.moveTo(...centro);
                c.arc(...centro, 300 * u, -Math.PI / 2 - Math.PI * a, -Math.PI / 2 + Math.PI * a);
                c.closePath();
                c.clip();
                peca('moldura', 0, 1);
                peca('arco', 0, 1);
                c.restore();
            }
        }
    }
    medir();
    return { desenhar, medir };
}
