const PAGAMENTO_MAXIMO = 10000;
const ITENS_MAXIMO = 50;

const texto = (valor, limite) =>
    typeof valor === 'string' && valor.trim().length > 0 && valor.trim().length <= limite;

/** Confere o pedido recebido e calcula o total em centavos, sem confiar no total do navegador. */
function validarPedido(corpo) {
    const itens = corpo?.itens;
    if (!Array.isArray(itens) || itens.length === 0) return { erro: 'O pedido precisa ter ao menos um item.' };
    if (itens.length > ITENS_MAXIMO) return { erro: `O pedido aceita no máximo ${ITENS_MAXIMO} itens.` };

    const limpos = [];
    let centavos = 0;
    for (const item of itens) {
        if (!texto(item?.nome, 120)) return { erro: 'Todo item precisa de um nome de até 120 letras.' };
        if (!Number.isInteger(item.quantidade) || item.quantidade < 1 || item.quantidade > 100) {
            return { erro: 'A quantidade deve ser um número inteiro de 1 a 100.' };
        }
        if (typeof item.preco !== 'number' || !Number.isFinite(item.preco) || item.preco <= 0) {
            return { erro: 'O preço deve ser um número maior que zero.' };
        }
        const descricao = item.descricao ?? '';
        if (typeof descricao !== 'string' || descricao.length > 500) {
            return { erro: 'A descrição aceita até 500 letras.' };
        }
        centavos += Math.round(item.preco * 100) * item.quantidade;
        limpos.push({ nome: item.nome.trim(), quantidade: item.quantidade, preco: item.preco, descricao });
    }
    if (centavos > PAGAMENTO_MAXIMO * 100) return { erro: 'O total do pedido passa do limite aceito.' };
    return { itens: limpos, total: centavos / 100 };
}

module.exports = { validarPedido };
