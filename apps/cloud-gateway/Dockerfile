FROM node:24-bookworm-slim AS build
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/cloud-contracts packages/cloud-contracts
COPY packages/cloud-db packages/cloud-db
COPY apps/cloud-gateway apps/cloud-gateway
RUN pnpm install --frozen-lockfile --filter @open-design/cloud-gateway...
RUN pnpm --filter @open-design/cloud-gateway build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/apps/cloud-gateway/dist ./dist
COPY --from=build /repo/apps/cloud-gateway/node_modules ./node_modules
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://localhost:3001/healthz || exit 1
CMD ["node", "dist/index.js"]
