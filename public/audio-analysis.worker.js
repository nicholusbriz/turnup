/* global importScripts, self, setTimeout */
// Classic worker: loads Essentia (WebAssembly) from static vendor files.
// The UMD builds attach themselves to the worker global scope. The wasm
// build ends with `exports.EssentiaWASM = Module`, but workers have no
// `exports` — alias it to the global scope so the assignment succeeds.
self.exports = self;
importScripts("/vendor/essentia-wasm.umd.js", "/vendor/essentia.js-core.umd.js");

var TARGET_SAMPLE_RATE = 44100;
// Bound analysis cost on very long files (mixes, audiobooks)
var MAX_ANALYZE_SECONDS = 360;

var essentiaPromise = null;

function getEssentia() {
  if (!essentiaPromise) {
    essentiaPromise = (async function () {
      var wasm = self.EssentiaWASM;
      // The WASM module initializes asynchronously after import
      while (!wasm.EssentiaJS) {
        await new Promise(function (resolve) {
          setTimeout(resolve, 50);
        });
      }
      return new self.Essentia(wasm);
    })();
  }
  return essentiaPromise;
}

function resampleLinear(input, fromRate, toRate) {
  if (fromRate === toRate) return input;
  var ratio = fromRate / toRate;
  var outLength = Math.floor(input.length / ratio);
  var out = new Float32Array(outLength);
  for (var i = 0; i < outLength; i++) {
    var pos = i * ratio;
    var idx = Math.floor(pos);
    var frac = pos - idx;
    var a = input[idx] || 0;
    var b = input[idx + 1];
    if (b === undefined) b = a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

// Fold tempo into the 65-130 range (matches lib/format normalizeBpm)
function normalizeBpm(bpm) {
  var result = bpm;
  while (result < 65) result *= 2;
  while (result > 130) result /= 2;
  return Math.round(result);
}

// Camelot wheel notation: number (1-12) + letter (A=major, B=minor).
// A key shares its number with its relative major/minor.
// This is what Serato/Traktor/rekordbox display for harmonic mixing.
var CAMELOT = {
  // Minor keys (number = relative major's number)
  "G# minor": "1B", "Ab minor": "1B",
  "D# minor": "2B", "Eb minor": "2B",
  "A# minor": "3B", "Bb minor": "3B",
  "F minor": "4B",
  "C minor": "5B",
  "G minor": "6B",
  "D minor": "7B",
  "A minor": "8B",
  "E minor": "9B",
  "B minor": "10B",
  "F# minor": "11B", "Gb minor": "11B",
  "C# minor": "12B", "Db minor": "12B",
  // Major keys
  "B major": "1A",
  "F# major": "2A", "Gb major": "2A",
  "Db major": "3A", "C# major": "3A",
  "Ab major": "4A", "G# major": "4A",
  "Eb major": "5A", "D# major": "5A",
  "Bb major": "6A", "A# major": "6A",
  "F major": "7A", "E# major": "7A",
  "C major": "8A", "B# major": "8A",
  "G major": "9A",
  "D major": "10A",
  "A major": "11A",
  "E major": "12A", "Fb major": "12A",
};

// Accept common enharmonic/spelling variants Essentia may emit
var KEY_ALIASES = {
  "C#": "Db", "G#": "Ab", "D#": "Eb", "A#": "Bb",
  "C##": "D", "G##": "A", "D##": "E", "A##": "B", "F##": "G",
};

function normalizeKeyName(name) {
  return KEY_ALIASES[name] || name;
}

function formatKey(key, scale) {
  if (!key) return "";
  var normalized = normalizeKeyName(String(key));
  var camelot = CAMELOT[normalized + " " + scale];
  if (camelot) return camelot;
  // Fallback: letter + m if the key isn't in the Camelot table
  return scale === "minor" ? normalized + "m" : normalized;
}

self.onmessage = async function (event) {
  var data = event.data;
  var id = data.id;
  var pcm = data.pcm;
  var sampleRate = data.sampleRate;
  try {
    var essentia = await getEssentia();

    var maxSamples = TARGET_SAMPLE_RATE * MAX_ANALYZE_SECONDS;
    var sliced = pcm.length > maxSamples ? pcm.subarray(0, maxSamples) : pcm;
    var mono = resampleLinear(sliced, sampleRate, TARGET_SAMPLE_RATE);
    var vector = essentia.arrayToVector(mono);

    var bpmResult = essentia.RhythmExtractor2013(vector, 208, "degara", 40);
    var rawBpm = Number(bpmResult && bpmResult.bpm);
    var bpm =
      isFinite(rawBpm) && rawBpm > 0 ? normalizeBpm(rawBpm) : null;

    var keyResult = essentia.KeyExtractor(
      vector,
      true,
      4096,
      4096,
      12,
      3500,
      60,
      25,
      0.2,
      "bgate",
      TARGET_SAMPLE_RATE,
      0.0001,
      440,
      "cosine",
      "hann"
    );
    var key =
      keyResult && keyResult.key
        ? formatKey(String(keyResult.key), String(keyResult.scale || ""))
        : null;

    self.postMessage({ id: id, bpm: bpm, key: key });
  } catch (error) {
    self.postMessage({
      id: id,
      bpm: null,
      key: null,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
