# ---------- 依赖 ----------
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- 构建 ----------
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 构建后裁剪 standalone 中本应用运行用不到的体积：sharp（未使用 next/image 优化）、字体度量表等
RUN npm run build \
 && rm -rf /app/.next/standalone/node_modules/sharp \
           /app/.next/standalone/node_modules/@img \
           /app/.next/standalone/node_modules/detect-libc \
           /app/.next/standalone/node_modules/semver \
 && rm -f /app/.next/standalone/node_modules/next/dist/server/capsize-font-metrics.json

# ---------- 运行 ----------
# 不用 node:24-alpine 整包（含 npm / yarn / corepack 等约 20MB 包管理器），只从构建阶段拿 node 可执行文件，装到最小 alpine 上
FROM alpine:3.25 AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=Asia/Shanghai \
    DATA_DIR=/app/data \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN apk add --no-cache libstdc++ tzdata ca-certificates \
 && rm -rf /var/cache/apk/* \
 && addgroup -S -g 1001 nodejs \
 && adduser -S -D -H -u 1001 -G nodejs nodejs \
 && mkdir -p /app/data \
 && chown -R nodejs:nodejs /app/data
COPY --from=builder /usr/local/bin/node /usr/local/bin/node
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nodejs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/.next/static ./.next/static
USER nodejs
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
