/**
 * BoldUp Cifras V0.2.0 — Motor Local de Áudio (Afinador Cromático YIN + Metrônomo)
 * 100% local via Web Audio API. Sem gravação, armazenamento ou envio de áudio.
 */

import { NOTES_SHARP, NOTE_TO_INDEX } from './music.js';

// ============================================================================
// Catálogo de Afinações (Corda 6 -> Corda 1)
// ============================================================================
export const TUNING_PRESETS = [
  {
    id: 'standard',
    name: 'Padrão (E A D G B E)',
    shortName: 'Padrão',
    notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    chordMode: 'standard'
  },
  {
    id: 'drop-d',
    name: 'Drop D (D A D G B E)',
    shortName: 'Drop D',
    notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    chordMode: 'alternate'
  },
  {
    id: 'half-step-down',
    name: 'Meio tom abaixo (Eb Ab Db Gb Bb Eb)',
    shortName: '½ tom abaixo',
    notes: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
    chordMode: 'transposed-standard',
    semitoneShift: -1
  },
  {
    id: 'full-step-down',
    name: 'Um tom abaixo (D G C F A D)',
    shortName: '1 tom abaixo',
    notes: ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'],
    chordMode: 'transposed-standard',
    semitoneShift: -2
  },
  {
    id: 'dadgad',
    name: 'DADGAD (D A D G A D)',
    shortName: 'DADGAD',
    notes: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
    chordMode: 'alternate'
  },
  {
    id: 'open-d',
    name: 'Open D (D A D F# A D)',
    shortName: 'Open D',
    notes: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'],
    chordMode: 'alternate'
  },
  {
    id: 'open-g',
    name: 'Open G (D G D G B D)',
    shortName: 'Open G',
    notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
    chordMode: 'alternate'
  },
  {
    id: 'custom',
    name: 'Afinação Personalizada',
    shortName: 'Personalizada',
    notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    chordMode: 'custom'
  }
];

export function getTuningPreset(tuningId, customNotes = null) {
  const preset = TUNING_PRESETS.find((t) => t.id === tuningId) || TUNING_PRESETS[0];
  if (preset.id === 'custom' && Array.isArray(customNotes) && customNotes.length === 6) {
    return {
      ...preset,
      notes: customNotes.map((n) => String(n || 'E2').trim()),
      name: `Personalizada (${customNotes.map((n) => n.replace(/\d+$/, '')).join(' ')})`
    };
  }
  return preset;
}

/**
 * Converte notação científica (ex: "A4", "E2", "F#3", "Eb2") em número MIDI.
 */
export function noteNameToMidi(noteWithOctave) {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(String(noteWithOctave || '').trim());
  if (!match) return null;
  const semitone = NOTE_TO_INDEX[match[1]];
  if (semitone === undefined) return null;
  const octave = parseInt(match[2], 10);
  return (octave + 1) * 12 + semitone;
}

/**
 * Converte MIDI em frequência Hz dada referência A4 (padrão 440 Hz).
 */
export function midiToFrequency(midi, a4Ref = 440) {
  return a4Ref * Math.pow(2, (midi - 69) / 12);
}

export function noteNameToFrequency(noteWithOctave, a4Ref = 440) {
  const midi = noteNameToMidi(noteWithOctave);
  if (midi === null) return null;
  return midiToFrequency(midi, a4Ref);
}

/**
 * Retorna os detalhes das 6 cordas (número 6..1, nota, oitava, frequência alvo).
 */
export function getTuningStrings(tuningId = 'standard', a4Ref = 440, customNotes = null) {
  const preset = getTuningPreset(tuningId, customNotes);
  return preset.notes.map((note, idx) => {
    const midi = noteNameToMidi(note) ?? 40;
    return {
      index: idx,
      stringNumber: 6 - idx,
      note,
      pitchClass: note.replace(/-?\d$/, ''),
      midi,
      frequency: Number(midiToFrequency(midi, a4Ref).toFixed(2))
    };
  });
}

// ============================================================================
// Algoritmo YIN de Detecção de Frequência Fundamental (Pitch Detection)
// ============================================================================

/**
 * Detecta frequência fundamental (Hz) usando o algoritmo YIN (de Cheveigné & Kawahara).
 * Trata silêncio, ruído (RMS gate) e aperiodicidade (limiar CMNDF).
 *
 * @param {Float32Array} buffer - Amostras mono em PCM [-1, 1]
 * @param {number} sampleRate - Taxa de amostragem (ex: 44100 ou 48000)
 * @param {object} [options]
 * @returns {{ frequency: number, confidence: number, rms: number } | null}
 */
export function detectPitchYIN(buffer, sampleRate, options = {}) {
  const {
    minFreq = 55,
    maxFreq = 1200,
    threshold = 0.15,
    minRms = 0.012
  } = options;

  if (!buffer || buffer.length < 256 || !sampleRate) return null;

  // 1. RMS Gate para rejeitar silêncio e ruído de fundo muito baixo
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < minRms) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau + 2) return null;

  // 2. Função de diferença d(tau) e CMNDF d'(tau)
  const yinBuffer = new Float32Array(maxTau + 1);
  yinBuffer[0] = 1;
  let runningSum = 0;

  for (let tau = 1; tau <= maxTau; tau++) {
    let diffSum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diffSum += delta * delta;
    }
    yinBuffer[tau] = diffSum;
    runningSum += diffSum;
    yinBuffer[tau] = runningSum > 0 ? (yinBuffer[tau] * tau) / runningSum : 1;
  }

  // 3. Busca pelo primeiro vale abaixo do limiar absoluto
  let tauEstimate = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (yinBuffer[tau] < threshold) {
      while (tau + 1 < maxTau && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback: mínimo global somente se claramente periódico (< 0.24)
  if (tauEstimate === -1) {
    let bestVal = Infinity;
    let bestTau = -1;
    for (let tau = minTau; tau < maxTau; tau++) {
      if (yinBuffer[tau] < bestVal) {
        bestVal = yinBuffer[tau];
        bestTau = tau;
      }
    }
    if (bestVal < 0.24 && bestTau > minTau && bestTau < maxTau - 1) {
      tauEstimate = bestTau;
    } else {
      return null;
    }
  }

  const confidence = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]));

  // 4. Interpolação parabólica para precisão sub-amostra
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = yinBuffer[tauEstimate - 1];
    const s1 = yinBuffer[tauEstimate];
    const s2 = yinBuffer[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) < 1) {
        betterTau = tauEstimate + shift;
      }
    }
  }

  const frequency = sampleRate / betterTau;
  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return null;
  }

  return {
    frequency: Number(frequency.toFixed(2)),
    confidence: Number(confidence.toFixed(3)),
    rms: Number(rms.toFixed(4))
  };
}

/**
 * Converte frequência detectada em nota musical, oitava, cents e status de afinação.
 */
export function frequencyToPitchInfo(frequency, a4Ref = 440) {
  if (!Number.isFinite(frequency) || frequency <= 0) return null;
  const midiFloat = 69 + 12 * Math.log2(frequency / a4Ref);
  const nearestMidi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - nearestMidi) * 100);
  const noteIdx = ((nearestMidi % 12) + 12) % 12;
  const octave = Math.floor(nearestMidi / 12) - 1;
  const noteName = NOTES_SHARP[noteIdx];
  const targetFrequency = midiToFrequency(nearestMidi, a4Ref);

  let status = 'in-tune';
  if (cents < -5) status = 'low';
  else if (cents > 5) status = 'high';

  return {
    frequency: Number(frequency.toFixed(1)),
    targetFrequency: Number(targetFrequency.toFixed(1)),
    midi: nearestMidi,
    noteName,
    octave,
    fullNote: `${noteName}${octave}`,
    cents,
    status
  };
}

/**
 * Compara a frequência detectada com uma corda específica ou a corda mais próxima da afinação.
 */
export function matchGuitarString(frequency, tuningStrings, lockedStringIndex = null) {
  if (!Number.isFinite(frequency) || frequency <= 0 || !Array.isArray(tuningStrings) || !tuningStrings.length) {
    return null;
  }

  let target = null;
  if (lockedStringIndex !== null && lockedStringIndex >= 0 && lockedStringIndex < tuningStrings.length) {
    target = tuningStrings[lockedStringIndex];
  } else {
    let bestAbsCents = Infinity;
    for (const st of tuningStrings) {
      const c = Math.abs(1200 * Math.log2(frequency / st.frequency));
      if (c < bestAbsCents) {
        bestAbsCents = c;
        target = st;
      }
    }
  }

  if (!target) return null;
  const rawCents = Math.round(1200 * Math.log2(frequency / target.frequency));
  const clampedCents = Math.max(-50, Math.min(50, rawCents));
  let status = 'in-tune';
  if (rawCents < -5) status = 'low';
  else if (rawCents > 5) status = 'high';

  return {
    string: target,
    rawCents,
    cents: clampedCents,
    status
  };
}

// ============================================================================
// Controlador do Afinador com Microfone (Web Audio API)
// ============================================================================
export class ChromaticTuner {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.stream = null;
    this.source = null;
    this.rafId = null;
    this.running = false;
    this.buffer = null;
    this.recentFreqs = [];
    this.a4Ref = 440;
    this.mode = 'guitar'; // 'chromatic' | 'guitar'
    this.tuningId = 'standard';
    this.customNotes = null;
    this.lockedStringIndex = null;
    this.onReading = null;
    this.onError = null;
  }

  static isSupported() {
    return Boolean(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window !== 'undefined' &&
      (window.AudioContext || window.webkitAudioContext)
    );
  }

  configure({ a4Ref, mode, tuningId, customNotes, lockedStringIndex } = {}) {
    if (a4Ref !== undefined) this.a4Ref = Math.max(415, Math.min(465, Number(a4Ref) || 440));
    if (mode !== undefined) this.mode = mode;
    if (tuningId !== undefined) this.tuningId = tuningId;
    if (customNotes !== undefined) this.customNotes = customNotes;
    if (lockedStringIndex !== undefined) this.lockedStringIndex = lockedStringIndex;
  }

  async start({ onReading, onError } = {}) {
    if (this.running) return true;
    this.onReading = onReading || this.onReading;
    this.onError = onError || this.onError;

    if (!ChromaticTuner.isSupported()) {
      const msg = 'Este navegador ou dispositivo não oferece suporte ao microfone com Web Audio API. As demais funções do aplicativo continuam operando normalmente.';
      if (this.onError) this.onError(msg, 'UNSUPPORTED');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.buffer = new Float32Array(this.analyser.fftSize);

      this.source = this.audioCtx.createMediaStreamSource(this.stream);
      this.source.connect(this.analyser);

      this.running = true;
      this.recentFreqs = [];
      this._loop();
      return true;
    } catch (err) {
      this.stop();
      let msg = 'Não foi possível acessar o microfone.';
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        msg = 'Permissão de microfone negada. Autorize o acesso ao microfone nas configurações do navegador para usar o afinador.';
      } else if (err && err.name === 'NotFoundError') {
        msg = 'Nenhum microfone foi encontrado neste dispositivo.';
      }
      if (this.onError) this.onError(msg, err?.name || 'MIC_ERROR');
      return false;
    }
  }

  _loop() {
    if (!this.running || !this.analyser || !this.audioCtx) return;

    this.analyser.getFloatTimeDomainData(this.buffer);
    const detected = detectPitchYIN(this.buffer, this.audioCtx.sampleRate);

    if (detected && detected.confidence >= 0.78) {
      // Suavização por mediana móvel de 5 quadros para eliminar oscilações
      this.recentFreqs.push(detected.frequency);
      if (this.recentFreqs.length > 5) this.recentFreqs.shift();

      const sorted = [...this.recentFreqs].sort((a, b) => a - b);
      const medianFreq = sorted[Math.floor(sorted.length / 2)];

      // Só reporta se a variação recente estiver estável
      const spread = Math.abs(detected.frequency - medianFreq) / medianFreq;
      if (spread < 0.04) {
        const pitch = frequencyToPitchInfo(medianFreq, this.a4Ref);
        const strings = getTuningStrings(this.tuningId, this.a4Ref, this.customNotes);
        const guitarMatch = this.mode === 'guitar'
          ? matchGuitarString(medianFreq, strings, this.lockedStringIndex)
          : null;

        if (this.onReading) {
          this.onReading({
            signal: true,
            frequency: medianFreq,
            confidence: detected.confidence,
            rms: detected.rms,
            pitch,
            guitarMatch
          });
        }
      }
    } else {
      if (this.recentFreqs.length > 0) this.recentFreqs.shift();
      if (this.onReading) {
        this.onReading({ signal: false, frequency: null, pitch: null, guitarMatch: null });
      }
    }

    this.rafId = requestAnimationFrame(() => this._loop());
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try { this.source.disconnect(); } catch {}
      this.source = null;
    }
    if (this.stream) {
      try {
        for (const track of this.stream.getTracks()) {
          track.stop();
        }
      } catch {}
      this.stream = null;
    }
    if (this.audioCtx) {
      try { this.audioCtx.close(); } catch {}
      this.audioCtx = null;
    }
    this.analyser = null;
    this.recentFreqs = [];
  }
}

// ============================================================================
// Tap Tempo & Metrônomo de Alta Precisão (Web Audio Lookahead Scheduler)
// ============================================================================
export class TapTempoTracker {
  constructor({ maxGapMs = 2200, maxTaps = 6 } = {}) {
    this.maxGapMs = maxGapMs;
    this.maxTaps = maxTaps;
    this.taps = [];
  }

  tap(nowMs = Date.now()) {
    if (this.taps.length > 0 && nowMs - this.taps[this.taps.length - 1] > this.maxGapMs) {
      this.taps = [];
    }
    this.taps.push(nowMs);
    if (this.taps.length > this.maxTaps) {
      this.taps.shift();
    }
    if (this.taps.length < 2) return null;

    let totalInterval = 0;
    for (let i = 1; i < this.taps.length; i++) {
      totalInterval += this.taps[i] - this.taps[i - 1];
    }
    const avgMs = totalInterval / (this.taps.length - 1);
    if (avgMs <= 0) return null;
    const bpm = Math.round(60000 / avgMs);
    return Math.max(30, Math.min(300, bpm));
  }

  reset() {
    this.taps = [];
  }
}

export const TIME_SIGNATURES = {
  '2/4': { beatsPerBar: 2, label: '2/4' },
  '3/4': { beatsPerBar: 3, label: '3/4' },
  '4/4': { beatsPerBar: 4, label: '4/4' },
  '6/8': { beatsPerBar: 6, label: '6/8' }
};

export class PrecisionMetronome {
  constructor() {
    this.audioCtx = null;
    this.isPlaying = false;
    this.bpm = 90;
    this.timeSignature = '4/4';
    this.subdivision = 1; // 1 = pulso, 2 = colcheias, 3 = tercinas, 4 = semicolcheias
    this.accentFirst = true;
    this.volume = 0.7;
    this.silent = false;

    this.currentStep = 0;
    this.nextNoteTime = 0;
    this.timerId = null;
    this.visualTimers = new Set();
    this.onBeat = null;
  }

  configure({ bpm, timeSignature, subdivision, accentFirst, volume, silent } = {}) {
    if (bpm !== undefined) {
      const clamped = Math.max(30, Math.min(300, Math.round(Number(bpm) || 90)));
      this.bpm = clamped;
    }
    if (timeSignature !== undefined && TIME_SIGNATURES[timeSignature]) {
      this.timeSignature = timeSignature;
    }
    if (subdivision !== undefined) {
      const sub = Number(subdivision);
      if ([1, 2, 3, 4].includes(sub)) this.subdivision = sub;
    }
    if (accentFirst !== undefined) this.accentFirst = Boolean(accentFirst);
    if (volume !== undefined) this.volume = Math.max(0, Math.min(1, Number(volume)));
    if (silent !== undefined) this.silent = Boolean(silent);
  }

  getBeatsPerBar() {
    return (TIME_SIGNATURES[this.timeSignature] || TIME_SIGNATURES['4/4']).beatsPerBar;
  }

  async start(onBeat = null) {
    if (onBeat) this.onBeat = onBeat;
    if (this.isPlaying) return true;

    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!this.silent && AudioCtx) {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        try { await this.audioCtx.resume(); } catch {}
      }
    }

    this.isPlaying = true;
    this.currentStep = 0;

    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.nextNoteTime = this.audioCtx.currentTime + 0.04;
      this.timerId = setInterval(() => this._scheduler(), 25);
    } else {
      // Fallback visual preciso para modo silencioso ou ambiente sem AudioContext
      this._scheduleVisualFallback();
    }
    return true;
  }

  _scheduler() {
    if (!this.isPlaying || !this.audioCtx) return;
    const scheduleAheadTime = 0.12;
    while (this.nextNoteTime < this.audioCtx.currentTime + scheduleAheadTime) {
      this._scheduleStep(this.currentStep, this.nextNoteTime);
      this._advanceStep();
    }
  }

  _advanceStep() {
    const secondsPerBeat = 60.0 / this.bpm;
    this.nextNoteTime += secondsPerBeat / this.subdivision;
    const totalSteps = this.getBeatsPerBar() * this.subdivision;
    this.currentStep = (this.currentStep + 1) % totalSteps;
  }

  _scheduleStep(stepIndex, time) {
    const isMainBeat = stepIndex % this.subdivision === 0;
    const beatIndex = Math.floor(stepIndex / this.subdivision);
    const isAccent = isMainBeat && beatIndex === 0 && this.accentFirst;

    if (!this.silent && this.volume > 0 && this.audioCtx) {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1280 : isMainBeat ? 880 : 620, time);

      const peakGain = (isAccent ? 0.9 : isMainBeat ? 0.62 : 0.3) * this.volume;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(time);
      osc.stop(time + 0.05);
    }

    const delayMs = Math.max(0, (time - this.audioCtx.currentTime) * 1000);
    const tId = setTimeout(() => {
      this.visualTimers.delete(tId);
      if (!this.isPlaying) return;
      if (this.onBeat) {
        this.onBeat({
          beat: beatIndex + 1,
          beatsPerBar: this.getBeatsPerBar(),
          isMainBeat,
          isAccent,
          subdivisionStep: stepIndex % this.subdivision
        });
      }
    }, delayMs);
    this.visualTimers.add(tId);
  }

  _scheduleVisualFallback() {
    if (!this.isPlaying) return;
    const stepIndex = this.currentStep;
    const isMainBeat = stepIndex % this.subdivision === 0;
    const beatIndex = Math.floor(stepIndex / this.subdivision);
    const isAccent = isMainBeat && beatIndex === 0 && this.accentFirst;

    if (this.onBeat) {
      this.onBeat({
        beat: beatIndex + 1,
        beatsPerBar: this.getBeatsPerBar(),
        isMainBeat,
        isAccent,
        subdivisionStep: stepIndex % this.subdivision
      });
    }

    const totalSteps = this.getBeatsPerBar() * this.subdivision;
    this.currentStep = (this.currentStep + 1) % totalSteps;
    const stepMs = (60000 / this.bpm) / this.subdivision;
    this.timerId = setTimeout(() => this._scheduleVisualFallback(), stepMs);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    for (const tId of this.visualTimers) {
      clearTimeout(tId);
    }
    this.visualTimers.clear();
    this.currentStep = 0;
  }

  destroy() {
    this.stop();
    if (this.audioCtx) {
      try { this.audioCtx.close(); } catch {}
      this.audioCtx = null;
    }
  }
}
