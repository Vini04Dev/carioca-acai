FROM node:22-alpine

WORKDIR /app/backend

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/ ./
# A API e a demonstração usam as mesmas regras e o mesmo cardápio inicial.
COPY frontend/js/regras.js frontend/js/dados-iniciais.js ../frontend/js/

USER node
EXPOSE 3000

CMD ["node", "server.js"]
