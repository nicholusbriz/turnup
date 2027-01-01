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

// Camelot wheel notation: number (1-12) + letter.
// Standard: A = minor keys, B = major keys (8A = A minor, 8B = C major).
// This is what Serato/Traktor/rekordbox/VirtualDJ display for harmonic mixing.
var CAMELOT = {
  // Minor keys → A suffix (number = relative major's number)
  "G# minor": "1A", "Ab minor": "1A",
  "D# minor": "2A", "Eb minor": "2A",
  "A# minor": "3A", "Bb minor": "3A",
  "F minor": "4A",
  "C minor": "5A",
  "G minor": "6A",
  "D minor": "7A",
  "A minor": "8A",
  "E minor": "9A",
  "B minor": "10A",
  "F# minor": "11A", "Gb minor": "11A",
  "C# minor": "12A", "Db minor": "12A",
  // Major keys → B suffix
  "B major": "1B",
  "F# major": "2B", "Gb major": "2B",
  "Db major": "3B", "C# major": "3B",
  "Ab major": "4B", "G# major": "4B",
  "Eb major": "5B", "D# major": "5B",
  "Bb major": "6B", "A# major": "6B",
  "F major": "7B", "E# major": "7B",
  "C major": "8B", "B# major": "8B",
  "G major": "9B",
  "D major": "10B",
  "A major": "11B",
  "E major": "12B", "Fb major": "12B",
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
