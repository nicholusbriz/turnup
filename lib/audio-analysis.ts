export type AudioAnalysis = {
  bpm: number | null;
  key: string | null;
  duration: number;
};

type WorkerResponse = {
  id: number;
  bpm: number | null;
  key: string | null;
  error?: string;
};

type DecodedAudio = {
  pcm: Float32Array;
  sampleRate: number;
  duration: number;
};

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<
  number,
  {
    resolve: (result: { bpm: number | null; key: string | null }) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();

const ANALYSIS_TIMEOUT_MS = 120_000;

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker("/audio-analysis.worker.js");
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(new Error(msg.error));
      } else {
        entry.resolve({ bpm: msg.bpm, key: msg.key });
      }
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || "Audio analysis worker failed");
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(error);
      }
      pending.clear();
    };
  }
  return worker;
}

function toMono(buffer: AudioBuffer): Float32Array {
  const length = buffer.length;
  const mono = new Float32Array(length);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      mono[i] += data[i];
    }
  }
  if (channels > 1) {
    for (let i = 0; i < length; i++) {
      mono[i] /= channels;
    }
  }
  return mono;
}

function channelDataToMono(channelData: Float32Array[]): Float32Array {
  const length = channelData[0]?.length ?? 0;
  const mono = new Float32Array(length);
  for (const data of channelData) {
    for (let i = 0; i < length; i++) {
      mono[i] += data[i];
    }
  }
  if (channelData.length > 1) {
    for (let i = 0; i < length; i++) {
      mono[i] /= channelData.length;
    }
  }
  return mono;
}

// Try the browser's native decoder first (fast), then fall back to
// @audio/decode — pure JS/WASM decoders that handle formats Safari can't
// (OGG, FLAC, Opus, AIFF, CAF, even audio in video containers).
async function decodeAudio(file: File): Promise<DecodedAudio | null> {
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (AudioContextCtor) {
    const ctx = new AudioContextCtor();
    try {
      const arrayBuffer = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      return {
        pcm: toMono(decoded),
        sampleRate: decoded.sampleRate,
        duration: isFinite(decoded.duration) ? decoded.duration : 0,
      };
    } catch {
      // fall through to WASM decoders
    } finally {
      void ctx.close();
    }
  }

  try {
    const { default: decode } = await import("@audio/decode");
    const { channelData, sampleRate } = await decode(file);
    const pcm = channelDataToMono(channelData);
    return {
      pcm,
      sampleRate,
      duration: sampleRate > 0 ? pcm.length / sampleRate : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Decodes an audio file in the browser and estimates BPM + musical key
 * using Essentia (WebAssembly) inside a Web Worker.
 * Returns null fields when analysis is not possible.
 */
export async function analyzeAudioFile(file: File): Promise<AudioAnalysis> {
  const decoded = await decodeAudio(file);
  if (!decoded) {
    return { bpm: null, key: null, duration: 0 };
  }

  const id = ++nextId;
  const w = getWorker();

  const result = await new Promise<{
    bpm: number | null;
    key: string | null;
  }>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("Audio analysis timed out"));
    }, ANALYSIS_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    w.postMessage(
      { id, pcm: decoded.pcm, sampleRate: decoded.sampleRate },
      [decoded.pcm.buffer]
    );
  });

  return { ...result, duration: decoded.duration };
}
