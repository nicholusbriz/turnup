import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, createReadStream, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

// Local yt-dlp fallback — used in `next dev` when no worker is configured.
// On Vercel this is never invoked (no yt-dlp binary exists there).
//
// Pipeline: yt-dlp downloads bestaudio to a temp file → ffmpeg converts to
// MP3 → we stream the MP3 to the client → temp dir is deleted.
// Requires yt-dlp AND ffmpeg on this machine (or YTDLP_PATH/FFMPEG_PATH).

let cachedBin: string | null | undefined;
let cachedFfmpeg: string | null | undefined;
let cachedDeno: string | null | undefined;

/** Locate a yt-dlp executable: env override → install dirs → PATH. */
function resolveYtdlp(): string | null {
  if (cachedBin !== undefined) return cachedBin;
  cachedBin = null;

  const candidates: string[] = [];
  if (process.env.YTDLP_PATH) candidates.push(process.env.YTDLP_PATH);

  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
    candidates.push(join(local, "Microsoft", "WinGet", "Links", "yt-dlp.exe"));
    const pkgRoot = join(local, "Microsoft", "WinGet", "Packages");
    try {
      for (const dir of readdirSync(pkgRoot)) {
        if (dir.startsWith("yt-dlp.yt-dlp_")) {
          candidates.push(join(pkgRoot, dir, "yt-dlp.exe"));
        }
      }
    } catch {
      // Packages dir not readable — skip
    }
    candidates.push("yt-dlp", "yt-dlp.exe");
  } else {
    candidates.push("/usr/local/bin/yt-dlp", "/usr/bin/yt-dlp", "yt-dlp");
  }

  for (const c of candidates) {
    const isPath = c.includes("/") || c.includes("\\") || c.endsWith(".exe");
    if (isPath) {
      if (!existsSync(c)) continue;
    } else {
      const probe = spawnSync(c, ["--version"], { stdio: "ignore" });
      if (probe.status !== 0) continue;
    }
    cachedBin = c;
    break;
  }
  return cachedBin;
}

/** Locate an ffmpeg executable (needed for MP3 conversion). */
function resolveFfmpeg(): string | null {
  if (cachedFfmpeg !== undefined) return cachedFfmpeg;
  cachedFfmpeg = null;

  const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(join(process.env.FFMPEG_PATH, exe), process.env.FFMPEG_PATH);

  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
    const pkgRoot = join(local, "Microsoft", "WinGet", "Packages");
    try {
      for (const dir of readdirSync(pkgRoot)) {
        if (!dir.toLowerCase().includes("ffmpeg")) continue;
        const root = join(pkgRoot, dir);
        // ffmpeg.exe can be nested a few levels deep (e.g. pkg/ffmpeg-9.1-full_build/bin/ffmpeg.exe)
        const stack = [root];
        let depth = 0;
        while (stack.length && depth < 200) {
          depth++;
          const cur = stack.pop()!;
          let entries;
          try {
            entries = readdirSync(cur, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const e of entries) {
            const p = join(cur, e.name);
            if (e.isFile() && e.name.toLowerCase() === exe.toLowerCase()) {
              candidates.push(p);
            } else if (e.isDirectory() && depth < 4) {
              stack.push(p);
            }
          }
        }
      }
    } catch { /* ignore */ }
    candidates.push("ffmpeg", "ffmpeg.exe");
  } else {
    candidates.push("/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg");
  }

  for (const c of candidates) {
    const isPath = c.includes("/") || c.includes("\\") || c.endsWith(".exe");
    if (isPath) {
      if (!existsSync(c)) continue;
    } else {
      const probe = spawnSync(c, ["-version"], { stdio: "ignore" });
      if (probe.status !== 0) continue;
    }
    // "" means ffmpeg is on PATH — yt-dlp/ffmpeg will find it themselves.
    cachedFfmpeg = isPath ? c : "";
    break;
  }
  return cachedFfmpeg;
}

/** Locate a deno executable — yt-dlp needs a JS runtime for YouTube's
 *  signature deciphering; without it downloads fail with HTTP 403. */
function resolveDeno(): string | null {
  if (cachedDeno !== undefined) return cachedDeno;
  cachedDeno = null;

  const exe = process.platform === "win32" ? "deno.exe" : "deno";
  const candidates: string[] = [];
  if (process.env.DENO_PATH) candidates.push(process.env.DENO_PATH);

  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
    const pkgRoot = join(local, "Microsoft", "WinGet", "Packages");
    try {
      for (const dir of readdirSync(pkgRoot)) {
        if (dir.startsWith("DenoLand.Deno_")) {
          candidates.push(join(pkgRoot, dir, exe));
        }
      }
    } catch { /* ignore */ }
    candidates.push("deno", "deno.exe");
  } else {
    candidates.push("/usr/bin/deno", "/usr/local/bin/deno", "deno");
  }

  for (const c of candidates) {
    const isPath = c.includes("/") || c.includes("\\") || c.endsWith(".exe");
    if (isPath) {
      if (!existsSync(c)) continue;
    } else {
      const probe = spawnSync(c, ["--version"], { stdio: "ignore" });
      if (probe.status !== 0) continue;
    }
    cachedDeno = c;
    break;
  }
  return cachedDeno;
}

export type LocalDownload = {
  stream: NodeJS.ReadableStream;
  fileName: string;
  mimeType: string;
  title: string;
  author: string;
  durationSec: number;
};

function sanitize(s: string) {
  return String(s || "track")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function probe(bin: string, url: string, extraArgs: string[] = []) {
  const res = spawnSync(
    bin,
    [
      "--dump-single-json",
      "--no-playlist",
      "--no-warnings",
      ...extraArgs,
      url,
    ],
    { maxBuffer: 64 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    const err = res.stderr?.toString().slice(0, 300);
    throw new Error(err || "yt-dlp probe failed");
  }
  return JSON.parse(res.stdout.toString());
}

function run(cmd: string, args: string[]): Promise<void> {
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

/** Download + convert to MP3, returning a readable stream of the result. */
export async function startLocalDownload(
  youtubeUrl: string,
  opts: { previewSeconds?: number } = {}
): Promise<LocalDownload> {
  const bin = resolveYtdlp();
  if (!bin) throw new Error("yt-dlp not found. Install it or set YTDLP_PATH.");
  const ffmpegLoc = resolveFfmpeg();
  if (ffmpegLoc === null) {
    throw new Error("ffmpeg not found. Install it or set FFMPEG_PATH.");
  }
  const ffmpegBin = ffmpegLoc || "ffmpeg";
  const deno = resolveDeno();
  const jsRuntimeArgs = deno ? ["--js-runtimes", `deno:${deno}`] : [];

  const meta = probe(bin, youtubeUrl, jsRuntimeArgs);
  const title = String(meta.title || "YouTube audio");
  const author = String(meta.uploader || meta.channel || "Unknown");
  const durationSec = Math.round(Number(meta.duration) || 0);
  const fileName = `${sanitize(title)} - ${sanitize(author)}.mp3`;

  const workDir = join(tmpdir(), `yt-dl-${randomUUID()}`);
  mkdirSync(workDir, { recursive: true });
  const mp3Path = join(workDir, "audio.mp3");

  // 1) Download bestaudio to a temp file (original container).
  //    previewSeconds > 0 → grab only the first N seconds.
  const dlArgs = [
    "--no-playlist",
    "--no-warnings",
    "-f",
    "bestaudio/best",
    ...jsRuntimeArgs,
  ];
  if (opts.previewSeconds && opts.previewSeconds > 0) {
    const secs = Math.floor(opts.previewSeconds);
    const end = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
    dlArgs.push(
      "--download-sections",
      `*00:00-${end}`,
      "--force-keyframes-at-cuts"
    );
  }
  if (ffmpegLoc) dlArgs.push("--ffmpeg-location", ffmpegLoc);
  dlArgs.push(
    "--paths",
    workDir,
    "-o",
    "audio.%(ext)s",
    youtubeUrl
  );
  await run(bin, dlArgs);

  // 2) Find the downloaded source file.
  const files = readdirSync(workDir);
  const srcFile = files.find((f) => f !== "audio.mp3");
  if (!srcFile) throw new Error("yt-dlp produced no audio file");

  // 3) Convert to MP3 with ffmpeg.
  await run(ffmpegBin, [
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

  // 4) Stream the MP3; clean up the temp dir when done.
  const stream = createReadStream(mp3Path);
  const cleanup = () => {
    rmSync(workDir, { recursive: true, force: true });
  };
  stream.on("close", cleanup);
  stream.on("error", cleanup);

  return {
    stream,
    fileName,
    mimeType: "audio/mpeg",
    title,
    author,
    durationSec,
  };
}
