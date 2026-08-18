#!/bin/sh
set -e
echo "[Aqzal POS] Sync database schema..."
npx prisma db push
if [ "${AUTO_SEED:-true}" = "true" ]; then
  echo "[Aqzal POS] Seed core/sample data (idempotent)..."
  npx tsx prisma/seed.ts
fi
echo "[Aqzal POS] Starting Next.js..."
exec npm run start
