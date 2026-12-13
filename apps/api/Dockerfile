# syntax=docker/dockerfile:1
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN npm ci -w apps/api --include-workspace-root=false
COPY tsconfig.base.json ./
COPY apps/api apps/api
RUN npm run db:generate -w apps/api && npm run build -w apps/api

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api ./apps/api
COPY --from=build /app/package.json ./
WORKDIR /app/apps/api
USER node
EXPOSE 3333
# Migra, popula com dados de demonstração se o banco estiver vazio e sobe a API.
CMD ["sh", "-c", "npx prisma migrate deploy && node --import tsx prisma/seed.ts && node dist/server.js"]
