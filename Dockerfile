FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DEMO_MODE=false

RUN addgroup -S nodeapp && adduser -S nodeapp -G nodeapp

COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev && chown -R nodeapp:nodeapp /app
COPY --from=builder --chown=nodeapp:nodeapp /app/dist ./dist
COPY --from=builder --chown=nodeapp:nodeapp /app/server.ts ./server.ts
COPY --from=builder --chown=nodeapp:nodeapp /app/server ./server
COPY --from=builder --chown=nodeapp:nodeapp /app/src/db ./src/db
COPY --from=builder --chown=nodeapp:nodeapp /app/src/lib ./src/lib
COPY --from=builder --chown=nodeapp:nodeapp /app/src/shared ./src/shared
COPY --from=builder --chown=nodeapp:nodeapp /app/public ./public
COPY --from=builder --chown=nodeapp:nodeapp /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=builder --chown=nodeapp:nodeapp /app/tsconfig.json ./tsconfig.json

USER nodeapp
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.ts"]
