// A loja inteira no navegador: mesmas rotas e mesmas regras da API, guardadas em localStorage.
import * as regras from './regras.js';
import { configInicial, grupos, opcoesIniciais, produtosIniciais } from './dados-iniciais.js';
import { guardado } from './util.js';

const LOCAL = 'carioca_demonstracao_2'; // mudar o número recomeça a demonstração de todo mundo
const GUARDADOS = 600; // os pedidos mais antigos saem, para caber no localStorage
const numerar = (lista) => lista.map((item, i) => ({ id: i + 1, ...item }));

/** A loja como ela começa: cardápio inicial, dois meses de vendas e três pedidos em aberto. */
function lojaNova() {
    const loja = {
        // Aberta o dia todo, para quem visita de qualquer fuso conseguir testar.
        config: {
            pausada: false,
            horarios: configInicial.horarios.map(() => ({ aberto: true, abre: '00:00', fecha: '00:00' })),
        },
        produtos: numerar(produtosIniciais),
        opcoes: numerar(opcoesIniciais),
        pedidos: [],
    };
    const opcao = (nome) => loja.opcoes.find((o) => o.nome === nome).id;
    const exemplo = (minutosAtras, status, corpo) =>
        loja.pedidos.push({
            ...regras.montarPedido({ ...loja, grupos }, loja.config, corpo),
            id: loja.pedidos.length + 1,
            chave: crypto.randomUUID(),
            status,
            motivo: '',
            criado_em: new Date(Date.now() - minutosAtras * 60000).toISOString(),
        });
    // Dois meses de vendas inventadas, para o painel ter o que mostrar. O sorteio é fixo: sai sempre igual.
    let semente = 7;
    const sorte = () => {
        semente = (semente * 16807) % 2147483647;
        return semente / 2147483647;
    };
    const um = (lista) => lista[Math.floor(sorte() ** 1.4 * lista.length)];
    const PREFERIDOS = [
        'Leite Ninho',
        'Morango',
        'Banana',
        'Granola',
        'Paçoca',
        'Leite Condensado',
        'Ovomaltine',
        'Kiwi',
        'Nutella',
        'Confete',
    ];
    const acai = () => ({
        produto: 1,
        variacao: um(['550 ml', '330 ml', '770 ml']),
        quantidade: 1,
        opcoes: [...new Set([um(PREFERIDOS), um(PREFERIDOS), um(PREFERIDOS), um(PREFERIDOS), 'Banana'])].map(opcao),
    });
    const FEITOS = [
        acai,
        acai,
        () => ({
            produto: 2,
            variacao: um(['Ninho com Nutella', 'Paçoquinha', 'Morango com Nutella', 'Pudim']),
            quantidade: 1 + Math.floor(sorte() * 3),
        }),
        () => ({ produto: 4, variacao: um(['Brigadeiro', 'Red Velvet', 'Mousse de Maracujá']), quantidade: 1 }),
        () => ({
            produto: 3,
            variacao: um(['400 ml', '500 ml']),
            quantidade: 1,
            opcoes: loja.opcoes
                .filter((o) => o.grupo === 'frutas')
                .slice(0, 3)
                .map((o) => o.id),
        }),
        () => ({ produto: 5, variacao: '400 ml', quantidade: 1 }),
    ];
    for (let atras = 59; atras >= 0; atras--) {
        const dia = regras.diaNaLoja(Date.now() - atras * 864e5);
        const cheio = [0, 5, 6].includes(new Date(dia).getUTCDay()) ? 5 : 0;
        const minutos = Array.from({ length: 4 + cheio + Math.floor(sorte() * 4) }, () =>
            Math.round(840 + ((sorte() + sorte()) / 2) * 530),
        ).sort((a, b) => a - b);
        for (const m of minutos) {
            const passou = (Date.now() - Date.parse(`${dia}T00:00:00-03:00`)) / 60000 - m;
            const corpo = {
                cliente: `Cliente de exemplo ${loja.pedidos.length + 1}`,
                tipo: um(['entrega', 'retirada']),
                endereco: 'Rua Exemplo, 100',
                pagamento: um(['pix', 'cartao', 'dinheiro']),
                itens: sorte() < 0.3 ? [um(FEITOS)(), um(FEITOS)()] : [um(FEITOS)()],
            };
            const recusado = sorte() < 0.04;
            if (passou < 60) continue;
            exemplo(passou, recusado ? 'recusado' : 'concluido', corpo);
            if (recusado) loja.pedidos.at(-1).motivo = 'Endereço fora da área de entrega';
        }
    }
    exemplo(38, 'pronto', {
        cliente: 'Cliente de exemplo A',
        tipo: 'entrega',
        endereco: 'Rua Exemplo, 25',
        pagamento: 'dinheiro',
        itens: [{ produto: 4, variacao: 'Brigadeiro', quantidade: 2 }],
    });
    exemplo(24, 'aceito', {
        cliente: 'Cliente de exemplo B',
        tipo: 'retirada',
        pagamento: 'cartao',
        itens: [{ produto: 2, variacao: 'Ninho com Nutella', quantidade: 3 }],
    });
    exemplo(6, 'novo', {
        cliente: 'Cliente de exemplo C',
        tipo: 'entrega',
        endereco: 'Rua Exemplo, 100',
        observacao: 'Portão verde',
        pagamento: 'pix',
        itens: [
            {
                produto: 1,
                variacao: '550 ml',
                quantidade: 1,
                opcoes: ['Banana', 'Morango', 'Granola', 'Leite Ninho', 'Nutella'].map(opcao),
            },
        ],
    });
    return loja;
}

const erro = (mensagem, status) => Object.assign(new Error(mensagem), { status });

/** Faz o papel da API: recebe a mesma chamada e devolve a mesma resposta. */
export async function responder(metodo, caminho, corpo) {
    const salva = guardado.ler(LOCAL);
    const loja = salva ?? lojaNova();
    const gravar = (resposta) => {
        try {
            guardado.gravar(LOCAL, loja);
        } catch {
            throw erro('O navegador ficou sem espaço para a demonstração. Use uma foto menor.', 507);
        }
        return structuredClone(resposta);
    };
    // Consultar não regrava nada, a não ser na primeira visita.
    const ler = (resposta) => (salva ? structuredClone(resposta) : gravar(resposta));
    const [rota, busca] = caminho.split('?');
    const [area, recurso, id] = rota.split('/').slice(1);
    const cardapio = { produtos: loja.produtos, opcoes: loja.opcoes, grupos };

    if (rota === '/cardapio')
        return ler({ ...cardapio, produtos: loja.produtos.filter((p) => p.ativo), config: loja.config });
    if (area === 'pedidos' && metodo === 'POST') {
        const pedido = {
            ...regras.montarPedido(cardapio, loja.config, corpo),
            chave: crypto.randomUUID(),
            id: (loja.pedidos.at(-1)?.id ?? 0) + 1,
            status: 'novo',
            motivo: '',
            criado_em: new Date().toISOString(),
        };
        loja.pedidos = [...loja.pedidos, pedido].slice(-GUARDADOS);
        return gravar(pedido);
    }
    if (area === 'pedidos') {
        const pedido = loja.pedidos.find((p) => p.chave === recurso);
        if (!pedido) throw erro('Não encontrado.', 404);
        return pedido;
    }

    if (recurso === 'entrar' || recurso === 'sair') return { ok: true };
    if (recurso === 'recomecar') {
        Object.assign(loja, lojaNova());
        return gravar({ ok: true });
    }
    if (recurso === 'cardapio') return ler({ ...cardapio, config: loja.config });
    if (recurso === 'config') {
        loja.config = regras.validarConfig(corpo);
        return gravar(loja.config);
    }
    if (recurso === 'pedidos' && metodo === 'GET') return ler(loja.pedidos.slice(-100).reverse());
    if (recurso === 'resumo')
        return ler(regras.resumirVendas(loja.pedidos, regras.lerPeriodo(new URLSearchParams(busca).get('dias'))));

    const lista = loja[recurso];
    const posicao = lista.findIndex((item) => item.id === Number(id));
    if (id && posicao < 0) throw erro('Não encontrado.', 404);
    if (recurso === 'pedidos')
        return gravar(Object.assign(lista[posicao], regras.validarMudanca(lista[posicao].status, corpo)));
    if (metodo === 'DELETE') {
        lista.splice(posicao, 1);
        return gravar({ ok: true });
    }
    const dados = (recurso === 'produtos' ? regras.validarProduto : regras.validarOpcao)(corpo, grupos);
    if (id) return gravar(Object.assign(lista[posicao], dados));
    const novo = { id: Math.max(0, ...lista.map((item) => item.id)) + 1, ...dados };
    lista.push(novo);
    return gravar(novo);
}
