# Lain RAG — runs the TypeScript server directly on Node 22 (no build step).
FROM node:22.14.0-slim

ENV NODE_ENV=production
WORKDIR /app

# Install dependencies first so this layer is cached across source changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Application sources (env comes from compose, not baked into the image).
COPY tsconfig.json ./
COPY src ./src
COPY prompts ./prompts
COPY template ./template
COPY docs ./docs

# HuggingFace embedding models are downloaded at runtime into this cache dir
# (mounted as a volume in compose so it survives restarts).
ENV HF_HOME=/app/.cache
ENV PORT=3060
EXPOSE 3060

# Run node directly (PID 1) so SIGTERM reaches the graceful-shutdown handler.
CMD ["node", "--experimental-strip-types", "src/index.ts"]
