FROM node:24-bookworm-slim AS build

WORKDIR /app

ARG PNPM_VERSION=11.25.0
RUN corepack enable && corepack install --global "pnpm@${PNPM_VERSION}"

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src/ ./src/
RUN pnpm run build && pnpm prune --prod

FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY proto/ ./proto/

USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]