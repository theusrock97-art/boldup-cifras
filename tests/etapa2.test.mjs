import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TUNING_PRESETS,
  getTuningStrings,
  detectPitchYIN,
  frequencyToPitchInfo,
  matchGuitarString,
  ChromaticTuner,
  TapTempoTracker,
  PrecisionMetronome
} from '../js/audio.js';

import {
  SCALES_CATALOG,
  HARMONIC_FIELDS_CATALOG,
  buildScale,
  buildHarmonicField,
  renderScaleFretboardSVG
} from '../js/theory.js';

import { lookupChordForTuning, renderChordSVG } from '../js/chords.js';
import { cycleRhythmStep, formatRhythmText, renderRhythmStripHTML } from '../js/rhythms.js';
import { DEFAULT_RHYTHMS } from '../js/storage.js';

function makeHarmonicWave(freq, sampleRate = 44100, length = 4096) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Simula violão (fundamental + 2º e 3º harmônicos)
    buf[i] =
      0.65 * Math.sin(2 * Math.PI * freq * t) +
      0.22 * Math.sin(2 * Math.PI * 2 * freq * t) +
      0.10 * Math.sin(2 * Math.PI * 3 * freq * t);
  }
  return buf;
}

test('Etapa 2.2: YIN detects all 6 standard guitar string frequencies and A4 accurately', () => {
  const targets = [
    { note: 'E', octave: 2, freq: 82.41 },
    { note: 'A', octave: 2, freq: 110.0 },
    { note: 'D', octave: 3, freq: 146.83 },
    { note: 'G', octave: 3, freq: 196.0 },
    { note: 'B', octave: 3, freq: 246.94 },
    { note: 'E', octave: 4, freq: 329.63 },
    { note: 'A', octave: 4, freq: 440.0 }
  ];

  for (const t of targets) {
    const buf = makeHarmonicWave(t.freq, 44100, 4096);
    const det = detectPitchYIN(buf, 44100);
    assert.ok(det, `Expected detection for ${t.note}${t.octave}`);
    assert.ok(Math.abs(det.frequency - t.freq) < 0.8, `Expected ~${t.freq} Hz, got ${det.frequency} Hz`);
    const info = frequencyToPitchInfo(det.frequency, 440);
    assert.equal(info.noteName, t.note);
    assert.equal(info.octave, t.octave);
    assert.equal(info.status, 'in-tune');
    assert.ok(Math.abs(info.cents) <= 5);
  }

  // A4 = 432 Hz reference calibration
  const buf432 = makeHarmonicWave(432.0, 44100, 4096);
  const det432 = detectPitchYIN(buf432, 44100);
  const info432 = frequencyToPitchInfo(det432.frequency, 432);
  assert.equal(info432.noteName, 'A');
  assert.equal(info432.status, 'in-tune');

  // Low & High status checks
  assert.equal(frequencyToPitchInfo(430, 440).status, 'low');
  assert.equal(frequencyToPitchInfo(450, 440).status, 'high');
});

test('Etapa 2.2: YIN rejects silence and random noise; ChromaticTuner handles unsupported env safely', async () => {
  const silence = new Float32Array(4096);
  assert.equal(detectPitchYIN(silence, 44100), null);

  // Pseudo-random deterministic noise
  const noise = new Float32Array(4096);
  let seed = 12345;
  for (let i = 0; i < noise.length; i++) {
    seed = (seed * 16807) % 2147483647;
    noise[i] = ((seed / 2147483647) * 2 - 1) * 0.25;
  }
  assert.equal(detectPitchYIN(noise, 44100), null);

  // ChromaticTuner in Node (no navigator.mediaDevices) reports error gracefully
  const tuner = new ChromaticTuner();
  let errCode = null;
  const started = await tuner.start({
    onError: (_msg, code) => { errCode = code; }
  });
  assert.equal(started, false);
  assert.equal(errCode, 'UNSUPPORTED');
  tuner.stop();
});

test('Etapa 2.3: All 8 tunings, string matching, and alternate tuning chord differentiation', () => {
  assert.equal(TUNING_PRESETS.length, 8);
  const dropD = getTuningStrings('drop-d', 440);
  assert.equal(dropD[0].note, 'D2');
  assert.ok(Math.abs(dropD[0].frequency - 73.42) < 0.1);

  const custom = getTuningStrings('custom', 440, ['C2', 'G2', 'C3', 'G3', 'C4', 'E4']);
  assert.equal(custom[0].note, 'C2');
  assert.equal(custom[5].note, 'E4');

  const match = matchGuitarString(73.42, dropD, null);
  assert.equal(match.string.note, 'D2');
  assert.equal(match.status, 'in-tune');

  // Chord differentiation: Drop D has verified D diagram; DADGAD does NOT present standard C#m as valid
  const dDropD = lookupChordForTuning('D', 'drop-d');
  assert.equal(dDropD.tuningCompatible, true);
  assert.deepEqual(dDropD.voicings[0].frets, [0, 0, 0, 2, 3, 2]);
  assert.ok(renderChordSVG(dDropD.voicings[0], { stringLabels: dDropD.stringLabels }).includes('>D<'));

  const unmappedDadgad = lookupChordForTuning('C#m', 'dadgad');
  assert.equal(unmappedDadgad.tuningCompatible, false);
  assert.equal(unmappedDadgad.voicings.length, 0);
});

test('Etapa 2.4: TapTempoTracker and PrecisionMetronome lifecycle', async () => {
  const tap = new TapTempoTracker();
  assert.equal(tap.tap(1000), null);
  assert.equal(tap.tap(1500), 120); // 500ms interval = 120 BPM
  assert.equal(tap.tap(2000), 120);
  // Gap reset > 2200ms
  assert.equal(tap.tap(5000), null);
  assert.equal(tap.tap(5600), 100); // 600ms = 100 BPM

  const metro = new PrecisionMetronome();
  metro.configure({ bpm: 999, timeSignature: '6/8', silent: true });
  assert.equal(metro.bpm, 300);
  assert.equal(metro.getBeatsPerBar(), 6);
  metro.configure({ bpm: 10 });
  assert.equal(metro.bpm, 30);

  metro.configure({ bpm: 240, timeSignature: '4/4', silent: true });
  const beats = [];
  await metro.start((b) => beats.push(b));
  await new Promise((r) => setTimeout(r, 80));
  metro.stop();
  const countAtStop = beats.length;
  assert.ok(countAtStop >= 1);
  assert.equal(beats[0].beat, 1);
  assert.equal(beats[0].isAccent, true);

  // Confirm no involuntary beats fire after stop()
  await new Promise((r) => setTimeout(r, 320));
  assert.equal(beats.length, countAtStop);
});

test('Etapa 2.6 & 2.7: Rhythms, 7 Scales, 2 Harmonic Fields and fretboard SVG', () => {
  assert.equal(cycleRhythmStep('D'), 'U');
  assert.equal(cycleRhythmStep('U'), 'X');
  assert.equal(cycleRhythmStep('X'), '-');
  assert.equal(cycleRhythmStep('-'), 'D');
  const txt = formatRhythmText(DEFAULT_RHYTHMS[0]);
  assert.ok(txt.includes('↓') && txt.includes('↑'));
  assert.ok(renderRhythmStripHTML(DEFAULT_RHYTHMS[0], { compact: true }).includes('rhythm-strip'));

  assert.equal(SCALES_CATALOG.length, 7);
  assert.equal(HARMONIC_FIELDS_CATALOG.length, 2);

  // F Major uses Bb, not A#
  const fMaj = buildScale('F', 'major');
  assert.deepEqual(fMaj.notes, ['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);

  // A Harmonic Minor has G#
  const aHarm = buildScale('A', 'harmonic-minor');
  assert.deepEqual(aHarm.notes, ['A', 'B', 'C', 'D', 'E', 'F', 'G#']);

  // C Major Harmonic Field
  const cField = buildHarmonicField('C', 'major-field');
  assert.deepEqual(cField.items.map((i) => i.triad), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
  assert.deepEqual(cField.items.map((i) => i.tetrad), ['C7M', 'Dm7', 'Em7', 'F7M', 'G7', 'Am7', 'Bm7(b5)']);

  // A Natural Minor Harmonic Field
  const amField = buildHarmonicField('A', 'natural-minor-field');
  assert.deepEqual(amField.items.map((i) => i.triad), ['Am', 'B°', 'C', 'Dm', 'Em', 'F', 'G']);

  // Fretboard SVG
  const svg = renderScaleFretboardSVG({ rootIndex: fMaj.rootIndex, pitchClasses: fMaj.pitchClasses });
  assert.ok(svg.startsWith('<svg') && svg.includes('fretboard-svg'));
});
