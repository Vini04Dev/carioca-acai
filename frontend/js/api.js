// Porta única do front para a loja: a API de verdade ou a demonstração.
import { DEMONSTRACAO } from './ambiente.js';

/** Fala com a API ou, na demonstração, com a loja guardada no navegador. Os caminhos são os mesmos. */
export async function api(metodo, caminho, corpo) {
    if (DEMONSTRACAO) return (await import('./demonstracao.js')).responder(metodo, caminho, corpo);
    let resposta;
    try {
        resposta = await fetch(`/api${caminho}`, {
            method: metodo,
            headers: corpo ? { 'Content-Type': 'application/json' } : {},
            body: corpo && JSON.stringify(corpo),
        });
    } catch {
        throw new Error('Sem conexão com a loja. Confira a internet e tente de novo.');
    }
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok)
        throw Object.assign(new Error(dados.erro || 'A loja não respondeu. Tente de novo.'), {
            status: resposta.status,
        });
    return dados;
}
