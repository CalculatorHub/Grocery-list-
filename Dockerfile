# Multi-stage Dockerfile for Coolify deployment
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json bun.lock* ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/server ./server
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/api ./api

EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]
