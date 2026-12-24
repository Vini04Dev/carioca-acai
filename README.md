# Carioca Açaí

Site, cardápio digital e painel de pedidos para uma açaiteria de São Sebastião do Paraíso, MG.

O cliente monta o açaí pelo celular e acompanha o preparo. O dono recebe o pedido na hora, controla o que acabou e vê quanto vendeu.

| Apresentação | Passeio na orla |
|---|---|
| ![Abertura do site, com os morros do Rio ao pôr do sol](docs/apresentacao.webp) | ![Produtos no calçadão de Ipanema](docs/orla.webp) |
| **Cardápio** | **Painel do dono** |
| ![Cardápio com os produtos e preços](docs/cardapio.webp) | ![Vendas dos últimos sete dias no painel](docs/painel.webp) |

> Projeto demonstrativo. Os pedidos e as vendas das imagens são inventados, e parte das fotos dos produtos foi gerada por IA.

## O que faz

**Cliente**
- Monta o pedido com tamanho, acompanhamentos e extras, e o preço muda a cada escolha
- Escolhe entrega ou retirada e a forma de pagamento
- Acompanha o pedido por um link só dele

**Dono**
- Recebe os pedidos em colunas, com aviso sonoro e impressão
- Vê as vendas de hoje, de 7 e de 30 dias, os horários de pico e os mais vendidos
- Edita produtos, preços e horários, e desliga o que acabou

**Apresentação**
- Animações guiadas pela rolagem, feitas com Canvas e CSS, sem biblioteca
- Versão com menos movimento para quem prefere

## Tecnologias

- **Páginas:** HTML, CSS e JavaScript puros, com módulos ES
- **API:** Node.js, Express e Postgres, com documentação em OpenAPI
- **Testes:** `node:test`, com Postgres em memória (PGlite)

## Como rodar

Precisa do Node.js 22.12 ou mais novo.

```bash
git clone https://github.com/Vini04Dev/carioca-acai.git
cd carioca-acai/backend
npm ci
npm run local
```

| Endereço | O que é |
|---|---|
| http://localhost:8080 | Apresentação |
| http://localhost:8080/cardapio/ | Cardápio |
| http://localhost:8080/cardapio/painel.html | Painel do dono. A senha local é `acai-local` |
| http://localhost:8080/api/docs | Documentação da API |

O `npm run local` usa um banco em memória, então tudo se perde ao fechar.

| Comando | Para quê |
|---|---|
| `npm run demo` | Só as páginas: a loja inteira fica no navegador, com vendas de exemplo |
| `npm test` | Testes da API, das regras e do site |
| `npm start` | Com Postgres de verdade. Antes, copie `.env.example` para `.env` e preencha |

## Como está organizado

| Pasta | Conteúdo |
|---|---|
| `landing/` | Página de apresentação |
| `frontend/` | Cardápio, acompanhamento do pedido e painel |
| `backend/` | API, banco e testes |

## Decisões

- **O preço é calculado no servidor.** O valor que vem do navegador é ignorado.
- **As regras são um arquivo só.** `frontend/js/regras.js` cuida de preço, horário e validação na API e na demonstração.
- **O cliente acompanha por uma chave aleatória.** O número do pedido não dá acesso, e o endereço não volta na resposta.
- **O painel usa sessão em cookie `HttpOnly`**, com limite de tentativas de senha.
- **Dinheiro é sempre em centavos**, para não haver erro de arredondamento.

## História

Começou em julho de 2026 como trabalho da disciplina Fundamentos em Nuvem, na UFLA. Em dezembro ganhou nova identidade visual, painel do dono e testes, e foi publicado aqui.

Feito por [Vinícius Santos](https://github.com/Vini04Dev).
