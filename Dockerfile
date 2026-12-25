FROM node:22.21.0-bookworm-slim AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/server/package.json ./packages/server/package.json
COPY packages/dashboard/package.json ./packages/dashboard/package.json
COPY packages/sdk/package.json ./packages/sdk/package.json
COPY packages/sdk-react/package.json ./packages/sdk-react/package.json

FROM base AS build
RUN npm ci --workspace=blog-monitor-server --include=dev

COPY packages/server/nest-cli.json packages/server/tsconfig*.json packages/server/ormconfig.ts ./packages/server/
COPY packages/server/src ./packages/server/src
RUN npm run build --workspace=blog-monitor-server

FROM base AS production-deps
RUN npm ci --workspace=blog-monitor-server --omit=dev \
    && mkdir -p /app/packages/server/node_modules

FROM node:22.21.0-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3006 \
    LOG_TO_STDOUT=true \
    TZ=Asia/Shanghai
WORKDIR /app

COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=production-deps /app/packages/server/node_modules ./packages/server/node_modules
COPY package.json package-lock.json ./
COPY packages/server/package.json ./packages/server/package.json
COPY --from=build /app/packages/server/dist ./packages/server/dist

RUN mkdir -p /app/packages/server/logs \
    && chown node:node /app/packages/server/logs
USER node
WORKDIR /app/packages/server
EXPOSE 3006
CMD ["node", "dist/src/main.js"]
