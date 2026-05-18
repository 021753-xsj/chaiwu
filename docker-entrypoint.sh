#!/bin/sh
set -e

# 执行数据库迁移
echo "Running database migrations..."
npx prisma migrate deploy

# 可选的种子数据（仅在数据库为空时）
echo "Checking if seed needed..."
npx prisma db seed --preview-feature 2>/dev/null || true

echo "Starting application..."
exec "$@"
