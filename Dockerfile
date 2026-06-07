FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./
ENV DATABASE_URL=postgresql://prdkit@localhost:5432/jukebox
RUN npx prisma generate

COPY . .
RUN npm run build

# Find the compiled app CSS (not font CSS) and copy it to public/
RUN for f in .next/static/chunks/*.css; do \
      if grep -q "neo-btn" "$f" 2>/dev/null; then \
        cp "$f" public/app.css; \
        echo "Copied $(basename $f) to public/app.css"; \
        break; \
      fi; \
    done

# Production
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

USER nextjs
EXPOSE 3000

CMD ["node_modules/.bin/next", "start"]
