# Carioca Açaí

Website, digital menu and order dashboard for an açaí shop in São Sebastião do Paraíso, Brazil.

Customers build their açaí on their phone and follow the order as it is prepared. The owner receives orders instantly, marks what is sold out and sees how much was sold.

![Landing page: Rio's mountains at sunset](docs/apresentacao.webp)

> Demo project: no order reaches a real shop, and some product photos were generated with AI. The interface is in Brazilian Portuguese.

## Features

**Customer**
- Builds the order with size, toppings and extras, with the price updating at every choice
- Chooses delivery or pickup and the payment method
- Tracks the order through a private link

**Owner**
- Receives orders in columns, with a sound alert and printing
- Sees sales for today, 7 and 30 days, peak hours and best sellers
- Edits products, prices and opening hours, and turns off what ran out

**Landing page**
- Scroll-driven animations made with Canvas and CSS, no libraries
- Reduced-motion version for those who prefer it

## Tech stack

- **Front end:** plain HTML, CSS and JavaScript, with ES modules
- **API:** Node.js, Express and Postgres, documented with OpenAPI
- **Tests:** `node:test`, with in-memory Postgres (PGlite)

## Running locally

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/Vini04Dev/carioca-acai.git
cd carioca-acai/backend
npm ci
npm run local
```

| Address | What it is |
|---|---|
| http://localhost:8080 | Landing page |
| http://localhost:8080/cardapio/ | Menu |
| http://localhost:8080/cardapio/painel.html | Owner dashboard (local password: `acai-local`) |
| http://localhost:8080/api/docs | API docs |

`npm run local` uses an in-memory database, so everything is lost when it stops.

| Command | Purpose |
|---|---|
| `npm run demo` | Pages only: the whole shop lives in the browser, with sample sales |
| `npm test` | API, business rules and site tests |
| `npm start` | Runs on a real Postgres. First copy `.env.example` to `.env` and fill it in |

## Project structure

| Folder | Contents |
|---|---|
| `landing/` | Landing page |
| `frontend/` | Menu, order tracking and dashboard |
| `backend/` | API, database and tests |

## Design decisions

- **Prices are calculated on the server.** Any amount sent by the browser is ignored.
- **Business rules live in a single file.** `frontend/js/regras.js` handles prices, opening hours and validation for both the API and the demo.
- **Customers track orders with a random key.** The order number alone gives no access, and the address is never sent back.
- **The dashboard uses an `HttpOnly` session cookie**, with a limit on password attempts.
- **Money is always stored in cents**, to avoid rounding errors.

## Background

It started in July 2026 as an assignment for the Cloud Fundamentals course at the Federal University of Lavras (UFLA). In December it got a new visual identity, the owner dashboard and tests, and was published here.

Made by [Vinícius Santos](https://github.com/Vini04Dev).
