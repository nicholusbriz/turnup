// YouTube audio download worker.
//
// Setup on your VM:
//   1. Install Node.js 18+, yt-dlp, and ffmpeg:
//        curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp && chmod +x /usr/local/bin/yt-dlp
//        sudo apt install ffmpeg        # Debian/Ubuntu
//        # yt-dlp needs a JS runtime (deno) for YouTube signature deciphering:
//        curl -fsSL https://deno.land/install.sh | sh
//        sudo mv ~/.deno/bin/deno /usr/local/bin/deno
//   2. Set env vars:
//        WORKER_SECRET=some-long-random-string
//        PORT=8787
//        YTDLP_PATH=/usr/local/bin/yt-dlp   (optional, default: "yt-dlp" on PATH)
//   3. Run:  node server.mjs   (use pm2/systemd to keep it alive)
//   4. Expose it publicly (nginx reverse proxy, or Cloudflare Tunnel).
//
// Endpoints:
//   GET  /health                      -> { ok: true }
//   POST /download  { "url": "..." }  -> audio stream (m4a preferred, webm fallback)
//        Authorization: Bearer <WORKER_SECRET>

import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, createReadStream, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT || 8787);
const SECRET = process.env.WORKER_SECRET || "";
const YTDLP = process.env.YTDLP_PATH || "yt-dlp";
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
// Deno path override; when unset yt-dlp auto-detects `deno` on PATH.
const JS_RUNTIME_ARGS = process.env.DENO_PATH
  ? ["--js-runtimes", `deno:${process.env.DENO_PATH}`]
  : [];

function send(res, status, body) {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(data);
}

function authorized(req) {
  if (!SECRET) return false;
  return (req.headers.authorization || "") === `Bearer ${SECRET}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1_000_000) req.destroy();
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const YT_HOSTS = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/;

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && YT_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

function probe(url) {
  const res = spawnSync(
    YTDLP,
    [
      "--dump-single-json",
      "--no-playlist",
      "--no-warnings",
      ...JS_RUNTIME_ARGS,
      url,
    ],
    { maxBuffer: 64 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    throw new Error(res.stderr?.toString().slice(0, 300) || "yt-dlp probe failed");
  }
  return JSON.parse(res.stdout.toString());
}

function sanitize(s) {
  return String(s || "track")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let errTail = "";
    child.stderr.on("data", (c) => {
      errTail = (errTail + c.toString()).slice(-2000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}: ${errTail}`));
    });
  });
}

async function handleDownload(req, res) {
  if (!authorized(req)) return send(res, 401, { error: "Unauthorized" });

  let payload;
  try {
    payload = JSON.parse((await readBody(req)) || "{}");
  } catch {
    return send(res, 400, { error: "Invalid JSON body" });
  }

  const { url, previewSeconds = 0 } = payload;
  if (!url || !isYouTubeUrl(url)) {
    return send(res, 400, { error: "A valid YouTube URL is required" });
  }
  const preview = Math.min(Math.max(Number(previewSeconds) || 0, 0), 120);

  let meta;
  try {
    meta = probe(url);
  } catch (err) {
    return send(res, 502, { error: `Could not read video info: ${err.message}` });
  }

  const title = String(meta.title || "YouTube audio");
  const author = String(meta.uploader || meta.channel || "Unknown");
  const fileName = `${sanitize(title)} - ${sanitize(author)}.mp3`;

  // Download bestaudio to a temp file, convert to MP3, then stream it.
  const workDir = mkdtempSync(join(tmpdir(), "yt-worker-"));
  try {
    const dlArgs = [
      "--no-playlist",
      "--no-warnings",
      "-f",
      "bestaudio/best",
      ...JS_RUNTIME_ARGS,
    ];
    if (preview > 0) {
      const secs = Math.floor(preview);
      const end = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
      dlArgs.push(
        "--download-sections",
        `*00:00-${end}`,
        "--force-keyframes-at-cuts"
      );
    }
    dlArgs.push(
      "--paths",
      workDir,
      "-o",
      "audio.%(ext)s",
      url
    );
    await run(YTDLP, dlArgs);

    const srcFile = readdirSync(workDir).find((f) => f !== "audio.mp3");
    if (!srcFile) throw new Error("yt-dlp produced no audio file");

    const mp3Path = join(workDir, "audio.mp3");
    await run(FFMPEG, [
      "-y",
      "-i",
      join(workDir, srcFile),
      "-vn",
      "-codec:a",
      "libmp3lame",
      "-q:a",
      "2",
      mp3Path,
    ]);

    res.writeHead(200, {
      "Content-Type": "audio/mpeg",
      "Content-Disposition": `${preview ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "X-Video-Title": encodeURIComponent(title),
      "X-Video-Author": encodeURIComponent(author),
      "X-Video-Duration": String(Math.round(meta.duration || 0)),
    });

    const stream = createReadStream(mp3Path);
    const cleanup = () => rmSync(workDir, { recursive: true, force: true });
    stream.on("close", cleanup);
    stream.on("error", cleanup);
    stream.pipe(res);
  } catch (err) {
    rmSync(workDir, { recursive: true, force: true });
    throw err;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/health") {
    return send(res, 200, { ok: true });
  }
  if (url.pathname === "/download" && req.method === "POST") {
    try {
      return await handleDownload(req, res);
    } catch (err) {
      console.error("download error:", err);
      return send(res, 500, { error: "Internal error" });
    }
  }
  return send(res, 404, { error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`YouTube worker listening on :${PORT}`);
  if (!SECRET) console.warn("WARNING: WORKER_SECRET is not set — all requests will be rejected.");
});
