# One-off image used by docker-compose's `migrate` service to run
# `prisma migrate deploy` + seed against the postgres service before
# api/bot start. Build context must be the repo root.
FROM node:20-slim
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages ./packages

RUN npm install
RUN npm run generate --workspace=@trade-copier/db

CMD ["sh", "-c", "npm run migrate --workspace=@trade-copier/db && npm run seed --workspace=@trade-copier/db"]
