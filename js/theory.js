/**
 * BoldUp Cifras V0.2.0 — Biblioteca de Escalas e Campos Harmônicos
 * Correção teórica musical, graus, intervalos, acordes e braço do violão em SVG.
 */

import { NOTES_SHARP, NOTES_FLAT, NOTE_TO_INDEX, shouldPreferFlat } from './music.js';

export const THEORY_ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const SCALES_CATALOG = [
  {
    id: 'major',
    name: 'Escala Maior (Jônio)',
    category: 'scale',
    semitones: [0, 2, 4, 5, 7, 9, 11],
    intervals: ['1', '2', '3', '4', '5', '6', '7'],
    degrees: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
    description: 'Base da harmonia tonal maior. Sonoridade aberta e resolutiva.'
  },
  {
    id: 'natural-minor',
    name: 'Escala Menor Natural (Eólio)',
    category: 'scale',
    semitones: [0, 2, 3, 5, 7, 8, 10],
    intervals: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
    degrees: ['I', 'II', 'bIII', 'IV', 'V', 'bVI', 'bVII'],
    description: 'Relativa menor da escala maior. Muito usada em rock, pop e baladas.'
  },
  {
    id: 'harmonic-minor',
    name: 'Escala Menor Harmônica',
    category: 'scale',
    semitones: [0, 2, 3, 5, 7, 8, 11],
    intervals: ['1', '2', 'b3', '4', '5', 'b6', '7'],
    degrees: ['I', 'II', 'bIII', 'IV', 'V', 'bVI', 'VII'],
    description: 'Sétimo grau elevado (sensível), criando dominante forte V7 → i.'
  },
  {
    id: 'melodic-minor',
    name: 'Escala Menor Melódica',
    category: 'scale',
    semitones: [0, 2, 3, 5, 7, 9, 11],
    intervals: ['1', '2', 'b3', '4', '5', '6', '7'],
    degrees: ['I', 'II', 'bIII', 'IV', 'V', 'VI', 'VII'],
    description: 'Sexto e sétimo graus maiores (forma ascendente/jazz).'
  },
  {
    id: 'major-pentatonic',
    name: 'Pentatônica Maior',
    category: 'scale',
    semitones: [0, 2, 4, 7, 9],
    intervals: ['1', '2', '3', '5', '6'],
    degrees: ['I', 'II', 'III', 'V', 'VI'],
    description: '5 notas sem semitons; excelente para frases melódicas no folk, country e pop.'
  },
  {
    id: 'minor-pentatonic',
    name: 'Pentatônica Menor',
    category: 'scale',
    semitones: [0, 3, 5, 7, 10],
    intervals: ['1', 'b3', '4', '5', 'b7'],
    degrees: ['I', 'bIII', 'IV', 'V', 'bVII'],
    description: '5 notas essenciais para solos de violão, rock acústico e improvisação.'
  },
  {
    id: 'blues',
    name: 'Escala Blues',
    category: 'scale',
    semitones: [0, 3, 5, 6, 7, 10],
    intervals: ['1', 'b3', '4', 'b5', '5', 'b7'],
    degrees: ['I', 'bIII', 'IV', 'bV', 'V', 'bVII'],
    description: 'Pentatônica menor com a blue note (b5) para expressividade.'
  }
];

export const HARMONIC_FIELDS_CATALOG = [
  {
    id: 'major-field',
    name: 'Campo Harmônico Maior',
    semitones: [0, 2, 4, 5, 7, 9, 11],
    intervals: ['1', '2', '3', '4', '5', '6', '7'],
    degrees: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
    triadQualities: ['', 'm', 'm', '', '', 'm', '°'],
    tetradQualities: ['7M', 'm7', 'm7', '7M', '7', 'm7', 'm7(b5)'],
    functions: ['Tônica', 'Subdominante', 'Tônica (rel.)', 'Subdominante', 'Dominante', 'Tônica (rel.)', 'Dominante']
  },
  {
    id: 'natural-minor-field',
    name: 'Campo Harmônico Menor Natural',
    semitones: [0, 2, 3, 5, 7, 8, 10],
    intervals: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
    degrees: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
    triadQualities: ['m', '°', '', 'm', 'm', '', ''],
    tetradQualities: ['m7', 'm7(b5)', '7M', 'm7', 'm7', '7M', '7'],
    functions: ['Tônica', 'Subdominante', 'Tônica (rel.)', 'Subdominante', 'Dominante (modal)', 'Subdominante', 'Subtônica']
  }
];

const FLAT_MAJOR_ROOTS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb']);
const FLAT_MINOR_ROOTS = new Set(['D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab']);

function getNoteTable(root, isMinorContext) {
  if (root.includes('b')) return NOTES_FLAT;
  if (root.includes('#')) return NOTES_SHARP;
  if (isMinorContext ? FLAT_MINOR_ROOTS.has(root) : FLAT_MAJOR_ROOTS.has(root)) {
    return NOTES_FLAT;
  }
  return shouldPreferFlat(root, 'auto') ? NOTES_FLAT : NOTES_SHARP;
}

/**
 * Calcula notas, intervalos e graus para qualquer escala e tonalidade.
 */
export function buildScale(root, scaleId) {
  const def = SCALES_CATALOG.find((s) => s.id === scaleId) || SCALES_CATALOG[0];
  const rootIdx = NOTE_TO_INDEX[root] ?? 0;
  const isMinor = ['natural-minor', 'harmonic-minor', 'melodic-minor', 'minor-pentatonic', 'blues'].includes(def.id);
  const table = getNoteTable(root, isMinor);

  const pitchClasses = def.semitones.map((st) => (rootIdx + st) % 12);
  const notes = pitchClasses.map((pc, i) => (i === 0 ? root : table[pc]));

  return {
    ...def,
    root,
    rootIndex: rootIdx,
    pitchClasses,
    notes,
    steps: notes.map((note, idx) => ({
      note,
      pitchClass: pitchClasses[idx],
      interval: def.intervals[idx],
      degree: def.degrees[idx],
      isRoot: idx === 0
    }))
  };
}

/**
 * Calcula o campo harmônico completo (tríades, tétrades, graus e funções harmônicas).
 */
export function buildHarmonicField(root, fieldId = 'major-field') {
  const def = HARMONIC_FIELDS_CATALOG.find((f) => f.id === fieldId) || HARMONIC_FIELDS_CATALOG[0];
  const rootIdx = NOTE_TO_INDEX[root] ?? 0;
  const isMinor = def.id === 'natural-minor-field';
  const table = getNoteTable(root, isMinor);

  const pitchClasses = def.semitones.map((st) => (rootIdx + st) % 12);
  const items = pitchClasses.map((pc, idx) => {
    const note = idx === 0 ? root : table[pc];
    return {
      note,
      pitchClass: pc,
      interval: def.intervals[idx],
      degree: def.degrees[idx],
      triad: `${note}${def.triadQualities[idx]}`,
      tetrad: `${note}${def.tetradQualities[idx]}`,
      harmonicFunction: def.functions[idx],
      isRoot: idx === 0
    };
  });

  return {
    ...def,
    root,
    rootIndex: rootIdx,
    pitchClasses,
    notes: items.map((x) => x.note),
    items
  };
}

/**
 * Renderiza diagrama horizontal simplificado do braço do violão (casas 0 a 12)
 * destacando a tônica em vermelho BoldUp e as demais notas da escala/campo.
 */
export function renderScaleFretboardSVG({ rootIndex, pitchClasses, tuningNotes = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'], numFrets = 12, useFlats = false }) {
  const pcSet = new Set(pitchClasses);
  const table = useFlats ? NOTES_FLAT : NOTES_SHARP;
  // Exibição padrão de braço: corda 1 (aguda) em cima -> corda 6 (grave) embaixo
  const displayStrings = [...tuningNotes].reverse();

  const W = 560;
  const H = 166;
  const left = 36;
  const right = 16;
  const top = 24;
  const bottom = 26;
  const gridW = W - left - right;
  const gridH = H - top - bottom;
  const fretGap = gridW / numFrets;
  const stringGap = gridH / 5;
  const inlays = [3, 5, 7, 9, 12];

  const parts = [];
  parts.push(`<svg class="fretboard-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama da escala no braço do violão">`);

  // Marcadores de casa (inlays)
  for (const fret of inlays) {
    if (fret > numFrets) continue;
    const cx = left + (fret - 0.5) * fretGap;
    if (fret === 12) {
      parts.push(`<circle cx="${cx}" cy="${top + stringGap * 1.5}" r="3.5" fill="currentColor" opacity="0.16"/>`);
      parts.push(`<circle cx="${cx}" cy="${top + stringGap * 3.5}" r="3.5" fill="currentColor" opacity="0.16"/>`);
    } else {
      parts.push(`<circle cx="${cx}" cy="${top + gridH / 2}" r="3.5" fill="currentColor" opacity="0.16"/>`);
    }
  }

  // Nut (casa 0)
  parts.push(`<rect x="${left - 2}" y="${top - 1}" width="4" height="${gridH + 2}" rx="1.5" fill="currentColor" opacity="0.85"/>`);

  // Trastes verticais e números das casas
  for (let f = 1; f <= numFrets; f++) {
    const x = left + f * fretGap;
    parts.push(`<line x1="${x}" y1="${top}" x2="${x}" y2="${top + gridH}" stroke="currentColor" stroke-width="1.1" opacity="0.24"/>`);
    if (inlays.includes(f) || f === 1) {
      parts.push(`<text x="${x - fretGap / 2}" y="${H - 6}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="10" font-weight="600" fill="var(--text-muted)">${f}</text>`);
    }
  }

  // Cordas horizontais e pontos das notas
  for (let s = 0; s < 6; s++) {
    const y = top + s * stringGap;
    const strokeW = (1.0 + s * 0.22).toFixed(2);
    const rawNote = String(displayStrings[s] || 'E').replace(/-?\d$/, '');
    const openIdx = NOTE_TO_INDEX[rawNote] ?? 0;

    parts.push(`<line x1="${left}" y1="${y}" x2="${left + gridW}" y2="${y}" stroke="currentColor" stroke-width="${strokeW}" opacity="0.34"/>`);
    parts.push(`<text x="14" y="${y + 4}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="11" font-weight="700" fill="var(--text-muted)">${s === 0 ? rawNote.toLowerCase() : rawNote}</text>`);

    for (let f = 0; f <= numFrets; f++) {
      const pc = (openIdx + f) % 12;
      if (!pcSet.has(pc)) continue;
      const isRoot = pc === rootIndex;
      const cx = f === 0 ? left - 10 : left + (f - 0.5) * fretGap;
      const label = table[pc];
      const fill = isRoot ? 'var(--accent)' : 'var(--bg-surface-hover)';
      const stroke = isRoot ? 'var(--accent-hover)' : 'var(--border-strong)';
      const textFill = isRoot ? '#FFFFFF' : 'var(--text-primary)';

      parts.push(`<circle cx="${cx}" cy="${y}" r="8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`);
      parts.push(`<text x="${cx}" y="${y + 3.5}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8.5" font-weight="700" fill="${textFill}">${label}</text>`);
    }
  }

  parts.push('</svg>');
  return parts.join('');
}
