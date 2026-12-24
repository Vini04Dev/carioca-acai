// Login do painel. As sessões ficam na memória: reiniciar a API pede a senha de novo.
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');

const DURACAO = 12 * 60 * 60 * 1000; // 12 horas de painel aberto
const JANELA = 15 * 60 * 1000; // tempo de espera de quem errou demais
const TENTATIVAS = 10; // erros por IP dentro da janela
const NOME = 'carioca_loja'; // nome do cookie

/** Resumos têm sempre o mesmo tamanho, como o timingSafeEqual exige. */
const resumo = (valor) => createHash('sha256').update(String(valor)).digest();

/** Login do dono: uma senha, sessão em cookie que o JavaScript da página não lê. */
function criarSessoes(senha) {
    const abertas = new Map();
    const falhasPorIp = new Map();
    const chaveDe = (req) =>
        (req.get('cookie') || '')
            .split('; ')
            .find((c) => c.startsWith(`${NOME}=`))
            ?.slice(NOME.length + 1);
    const cookie = { httpOnly: true, sameSite: 'strict', path: '/api' };

    return {
        entrar(req, res) {
            for (const [ip, f] of falhasPorIp) if (Date.now() - f.desde > JANELA) falhasPorIp.delete(ip);
            const falhas = falhasPorIp.get(req.ip) ?? { total: 0, desde: Date.now() };
            if (falhas.total >= TENTATIVAS)
                return res.status(429).json({ erro: 'Muitas tentativas. Espere 15 minutos.' });
            if (!senha || !timingSafeEqual(resumo(req.body?.senha), resumo(senha))) {
                falhasPorIp.set(req.ip, { ...falhas, total: falhas.total + 1 });
                return res.status(401).json({ erro: 'Senha incorreta.' });
            }
            falhasPorIp.delete(req.ip);
            for (const [chave, fim] of abertas) if (fim < Date.now()) abertas.delete(chave);
            const chave = randomBytes(32).toString('hex');
            abertas.set(chave, Date.now() + DURACAO);
            res.cookie(NOME, chave, { ...cookie, maxAge: DURACAO, secure: req.secure }).json({ ok: true });
        },
        sair(req, res) {
            abertas.delete(chaveDe(req));
            res.clearCookie(NOME, cookie).json({ ok: true });
        },
        exigir(req, res, next) {
            if ((abertas.get(chaveDe(req)) ?? 0) > Date.now()) return next();
            res.status(401).json({ erro: 'Entre com a senha da loja.' });
        },
    };
}

module.exports = { criarSessoes };
