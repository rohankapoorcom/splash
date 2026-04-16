FROM node:24-alpine

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY public/ ./public/

EXPOSE 3000

USER node

CMD ["node", "server.js"]
