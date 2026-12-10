FROM node:24-bookworm-slim
WORKDIR /app
RUN npm install --global pnpm@10.24.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY db/ ./db/
USER node
EXPOSE 3001
CMD ["node", "src/index.ts"]
