# ---- Build Stage ----
FROM node:20-alpine AS builder

WORKDIR /app

# 依赖安装（利用 Docker 缓存层）
COPY package.json package-lock.json ./
RUN npm ci --only=production && \
    cp -r node_modules /tmp/node_modules && \
    npm ci

# 源码编译
COPY prisma/ ./prisma/
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src/ ./src/
RUN npm run build

# ---- Production Stage ----
FROM node:20-alpine

WORKDIR /app

# 运行时依赖：PostgreSQL 客户端（用于迁移脚本）
RUN apk add --no-cache postgresql-client

COPY --from=builder /tmp/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY package.json nest-cli.json ./

# 数据库迁移脚本
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main"]
