# YouTube audio worker — Node + yt-dlp + ffmpeg + deno.
FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      curl \
      ca-certificates \
      unzip \
      python3 \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp (latest stable)
RUN curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
      -o /usr/local/bin/yt-dlp && chmod +x /usr/local/bin/yt-dlp

# deno — required JS runtime for YouTube signature deciphering (prevents 403s)
RUN curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh -s -- -y \
    && deno --version

WORKDIR /app
COPY package.json server.mjs ./

ENV PORT=8787
EXPOSE 8787

CMD ["node", "server.mjs"]
