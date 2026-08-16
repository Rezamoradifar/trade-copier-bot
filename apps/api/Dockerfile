# Build context must be the repo root (npm workspaces need packages/* alongside apps/*).
FROM node:20-slim
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages ./packages
COPY apps/api ./apps/api

RUN npm install
RUN npm run build --workspace=@trade-copier/shared \
 && npm run build --workspace=@trade-copier/db \
 && npm run build --workspace=@trade-copier/api

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
