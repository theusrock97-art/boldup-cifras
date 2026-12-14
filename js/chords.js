/**
 * BoldUp Cifras V0.1.0 — Biblioteca de Diagramas de Acordes de Violão
 * Afinação padrão: E A D G B E (corda 6 -> corda 1)
 * frets: -1 = abafada (X), 0 = solta (O), >0 = número real da casa
 */

import { stripChordWrappers } from './music.js';

export const CHORD_CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'major', label: 'Maiores' },
  { id: 'minor', label: 'Menores' },
  { id: 'seventh', label: 'Com 7ª' },
  { id: 'modern', label: 'Sus / Add / 9' },
  { id: 'slash', label: 'Invertidos' }
];

/**
 * Dicionário verificado de acordes mais utilizados no violão.
 * Cada entrada suporta múltiplas posições (voicings).
 */
export const CHORD_LIBRARY = {
  // === MAIORES ===
  'C': {
    category: 'major',
    label: 'Dó Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
      { name: 'Pestana 3ª casa', frets: [-1, 3, 5, 5, 5, 3], fingers: [0, 1, 2, 3, 4, 1], baseFret: 3, barre: { fret: 3, from: 1, to: 5 } }
    ]
  },
  'C#': {
    category: 'major',
    label: 'Dó Sustenido Maior',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [-1, 4, 6, 6, 6, 4], fingers: [0, 1, 2, 3, 4, 1], baseFret: 4, barre: { fret: 4, from: 1, to: 5 } }
    ]
  },
  'D': {
    category: 'major',
    label: 'Ré Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
      { name: 'Pestana 5ª casa', frets: [-1, 5, 7, 7, 7, 5], fingers: [0, 1, 2, 3, 4, 1], baseFret: 5, barre: { fret: 5, from: 1, to: 5 } }
    ]
  },
  'Eb': {
    category: 'major',
    label: 'Mi Bemol Maior',
    voicings: [
      { name: 'Pestana 6ª casa', frets: [-1, 6, 8, 8, 8, 6], fingers: [0, 1, 2, 3, 4, 1], baseFret: 6, barre: { fret: 6, from: 1, to: 5 } },
      { name: 'Região aguda', frets: [-1, -1, 1, 3, 4, 3], fingers: [0, 0, 1, 2, 4, 3] }
    ]
  },
  'E': {
    category: 'major',
    label: 'Mi Maior',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] }
    ]
  },
  'F': {
    category: 'major',
    label: 'Fá Maior',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
      { name: 'Simplificado', frets: [-1, -1, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 } }
    ]
  },
  'F#': {
    category: 'major',
    label: 'Fá Sustenido Maior',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [2, 4, 4, 3, 2, 2], fingers: [1, 3, 4, 2, 1, 1], baseFret: 2, barre: { fret: 2, from: 0, to: 5 } }
    ]
  },
  'G': {
    category: 'major',
    label: 'Sol Maior',
    voicings: [
      { name: 'Posição aberta', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
      { name: 'Pop / Folk (4 dedos)', frets: [3, 2, 0, 0, 3, 3], fingers: [2, 1, 0, 0, 3, 4] },
      { name: 'Pestana 3ª casa', frets: [3, 5, 5, 4, 3, 3], fingers: [1, 3, 4, 2, 1, 1], baseFret: 3, barre: { fret: 3, from: 0, to: 5 } }
    ]
  },
  'Ab': {
    category: 'major',
    label: 'Lá Bemol Maior',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [4, 6, 6, 5, 4, 4], fingers: [1, 3, 4, 2, 1, 1], baseFret: 4, barre: { fret: 4, from: 0, to: 5 } }
    ]
  },
  'A': {
    category: 'major',
    label: 'Lá Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
      { name: 'Pestana 5ª casa', frets: [5, 7, 7, 6, 5, 5], fingers: [1, 3, 4, 2, 1, 1], baseFret: 5, barre: { fret: 5, from: 0, to: 5 } }
    ]
  },
  'Bb': {
    category: 'major',
    label: 'Si Bemol Maior',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [-1, 1, 3, 3, 3, 1], fingers: [0, 1, 2, 3, 4, 1], barre: { fret: 1, from: 1, to: 5 } }
    ]
  },
  'B': {
    category: 'major',
    label: 'Si Maior',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [-1, 2, 4, 4, 4, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 2, barre: { fret: 2, from: 1, to: 5 } }
    ]
  },

  // === MENORES ===
  'Cm': {
    category: 'minor',
    label: 'Dó Menor',
    voicings: [
      { name: 'Pestana 3ª casa', frets: [-1, 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], baseFret: 3, barre: { fret: 3, from: 1, to: 5 } }
    ]
  },
  'C#m': {
    category: 'minor',
    label: 'Dó Sustenido Menor',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [-1, 4, 6, 6, 5, 4], fingers: [0, 1, 3, 4, 2, 1], baseFret: 4, barre: { fret: 4, from: 1, to: 5 } }
    ]
  },
  'Dm': {
    category: 'minor',
    label: 'Ré Menor',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
      { name: 'Pestana 5ª casa', frets: [-1, 5, 7, 7, 6, 5], fingers: [0, 1, 3, 4, 2, 1], baseFret: 5, barre: { fret: 5, from: 1, to: 5 } }
    ]
  },
  'Ebm': {
    category: 'minor',
    label: 'Mi Bemol Menor',
    voicings: [
      { name: 'Pestana 6ª casa', frets: [-1, 6, 8, 8, 7, 6], fingers: [0, 1, 3, 4, 2, 1], baseFret: 6, barre: { fret: 6, from: 1, to: 5 } }
    ]
  },
  'Em': {
    category: 'minor',
    label: 'Mi Menor',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] }
    ]
  },
  'Fm': {
    category: 'minor',
    label: 'Fá Menor',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } }
    ]
  },
  'F#m': {
    category: 'minor',
    label: 'Fá Sustenido Menor',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], baseFret: 2, barre: { fret: 2, from: 0, to: 5 } }
    ]
  },
  'Gm': {
    category: 'minor',
    label: 'Sol Menor',
    voicings: [
      { name: 'Pestana 3ª casa', frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3, barre: { fret: 3, from: 0, to: 5 } }
    ]
  },
  'G#m': {
    category: 'minor',
    label: 'Sol Sustenido Menor',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [4, 6, 6, 4, 4, 4], fingers: [1, 3, 4, 1, 1, 1], baseFret: 4, barre: { fret: 4, from: 0, to: 5 } }
    ]
  },
  'Am': {
    category: 'minor',
    label: 'Lá Menor',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
      { name: 'Pestana 5ª casa', frets: [5, 7, 7, 5, 5, 5], fingers: [1, 3, 4, 1, 1, 1], baseFret: 5, barre: { fret: 5, from: 0, to: 5 } }
    ]
  },
  'Bbm': {
    category: 'minor',
    label: 'Si Bemol Menor',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [-1, 1, 3, 3, 2, 1], fingers: [0, 1, 3, 4, 2, 1], barre: { fret: 1, from: 1, to: 5 } }
    ]
  },
  'Bm': {
    category: 'minor',
    label: 'Si Menor',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2, barre: { fret: 2, from: 1, to: 5 } }
    ]
  },

  // === SÉTIMAS (Dominantes, Maiores e Menores) ===
  'C7': {
    category: 'seventh',
    label: 'Dó com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] }
    ]
  },
  'D7': {
    category: 'seventh',
    label: 'Ré com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] }
    ]
  },
  'E7': {
    category: 'seventh',
    label: 'Mi com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
      { name: 'Com 7ª na corda B', frets: [0, 2, 2, 1, 3, 0], fingers: [0, 2, 3, 1, 4, 0] }
    ]
  },
  'F7': {
    category: 'seventh',
    label: 'Fá com Sétima',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [1, 3, 1, 2, 1, 1], fingers: [1, 3, 1, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } }
    ]
  },
  'G7': {
    category: 'seventh',
    label: 'Sol com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] }
    ]
  },
  'A7': {
    category: 'seventh',
    label: 'Lá com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] }
    ]
  },
  'B7': {
    category: 'seventh',
    label: 'Si com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] }
    ]
  },
  'C7M': {
    category: 'seventh',
    label: 'Dó com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] }
    ]
  },
  'D7M': {
    category: 'seventh',
    label: 'Ré com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 2, 3] }
    ]
  },
  'E7M': {
    category: 'seventh',
    label: 'Mi com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] }
    ]
  },
  'F7M': {
    category: 'seventh',
    label: 'Fá com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
      { name: 'MPB / Bossa', frets: [1, -1, 2, 2, 1, -1], fingers: [1, 0, 3, 4, 2, 0] }
    ]
  },
  'G7M': {
    category: 'seventh',
    label: 'Sol com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1] },
      { name: 'MPB / Bossa', frets: [3, -1, 4, 4, 3, -1], fingers: [1, 0, 3, 4, 2, 0], baseFret: 3 }
    ]
  },
  'A7M': {
    category: 'seventh',
    label: 'Lá com Sétima Maior',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0] }
    ]
  },
  'Am7': {
    category: 'seventh',
    label: 'Lá Menor com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] }
    ]
  },
  'Bm7': {
    category: 'seventh',
    label: 'Si Menor com Sétima',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [-1, 2, 4, 2, 3, 2], fingers: [0, 1, 3, 1, 2, 1], baseFret: 2, barre: { fret: 2, from: 1, to: 5 } },
      { name: 'Simplificado', frets: [-1, 2, 0, 2, 0, 2], fingers: [0, 1, 0, 2, 0, 3] }
    ]
  },
  'Cm7': {
    category: 'seventh',
    label: 'Dó Menor com Sétima',
    voicings: [
      { name: 'Pestana 3ª casa', frets: [-1, 3, 5, 3, 4, 3], fingers: [0, 1, 3, 1, 2, 1], baseFret: 3, barre: { fret: 3, from: 1, to: 5 } }
    ]
  },
  'C#m7': {
    category: 'seventh',
    label: 'Dó# Menor com Sétima',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [-1, 4, 6, 4, 5, 4], fingers: [0, 1, 3, 1, 2, 1], baseFret: 4, barre: { fret: 4, from: 1, to: 5 } },
      { name: 'Pop aberto (cordas soltas)', frets: [-1, 4, 6, 6, 0, 0], fingers: [0, 1, 3, 4, 0, 0], baseFret: 4 }
    ]
  },
  'Dm7': {
    category: 'seventh',
    label: 'Ré Menor com Sétima',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 } }
    ]
  },
  'Em7': {
    category: 'seventh',
    label: 'Mi Menor com Sétima',
    voicings: [
      { name: 'Pop / Folk', frets: [0, 2, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0] },
      { name: 'Aberto 1 dedo', frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0] }
    ]
  },
  'Fm7': {
    category: 'seventh',
    label: 'Fá Menor com Sétima',
    voicings: [
      { name: 'Pestana 1ª casa', frets: [1, 3, 1, 1, 1, 1], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } }
    ]
  },
  'F#m7': {
    category: 'seventh',
    label: 'Fá# Menor com Sétima',
    voicings: [
      { name: 'Pestana 2ª casa', frets: [2, 4, 2, 2, 2, 2], fingers: [1, 3, 1, 1, 1, 1], baseFret: 2, barre: { fret: 2, from: 0, to: 5 } },
      { name: 'Pop aberto', frets: [2, -1, 2, 2, 0, 0], fingers: [1, 0, 2, 3, 0, 0] }
    ]
  },
  'Gm7': {
    category: 'seventh',
    label: 'Sol Menor com Sétima',
    voicings: [
      { name: 'Pestana 3ª casa', frets: [3, 5, 3, 3, 3, 3], fingers: [1, 3, 1, 1, 1, 1], baseFret: 3, barre: { fret: 3, from: 0, to: 5 } }
    ]
  },
  'G#m7': {
    category: 'seventh',
    label: 'Sol# Menor com Sétima',
    voicings: [
      { name: 'Pestana 4ª casa', frets: [4, 6, 4, 4, 4, 4], fingers: [1, 3, 1, 1, 1, 1], baseFret: 4, barre: { fret: 4, from: 0, to: 5 } }
    ]
  },

  // === MODERNOS (SUS / ADD9 / 9 / DIM) ===
  'Cadd9': {
    category: 'modern',
    label: 'Dó com Nona Adicionada',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 3, 2, 0, 3, 3], fingers: [0, 2, 1, 0, 3, 4] }
    ]
  },
  'Dsus4': {
    category: 'modern',
    label: 'Ré Suspenso 4',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3] }
    ]
  },
  'Dsus2': {
    category: 'modern',
    label: 'Ré Suspenso 2',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0] }
    ]
  },
  'Asus2': {
    category: 'modern',
    label: 'Lá Suspenso 2',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0] }
    ]
  },
  'Asus4': {
    category: 'modern',
    label: 'Lá Suspenso 4',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0] }
    ]
  },
  'Esus4': {
    category: 'modern',
    label: 'Mi Suspenso 4',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 2, 2, 0, 0], fingers: [0, 2, 3, 4, 0, 0] }
    ]
  },
  'A9': {
    category: 'modern',
    label: 'Lá com Nona',
    voicings: [
      { name: 'Aberto Pop', frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 2, 3, 0, 0] }
    ]
  },
  'Em9': {
    category: 'modern',
    label: 'Mi Menor com Nona',
    voicings: [
      { name: 'Posição aberta', frets: [0, 2, 0, 0, 0, 2], fingers: [0, 1, 0, 0, 0, 2] }
    ]
  },
  'Bm7b5': {
    category: 'modern',
    label: 'Si Meio-Diminuto',
    voicings: [
      { name: 'Posição padrão', frets: [-1, 2, 3, 2, 3, -1], fingers: [0, 1, 3, 2, 4, 0] }
    ]
  },

  // === INVERTIDOS / COM BAIXO ===
  'D/F#': {
    category: 'slash',
    label: 'Ré com Baixo em Fá#',
    voicings: [
      { name: 'Posição aberta', frets: [2, -1, 0, 2, 3, 2], fingers: [1, 0, 0, 2, 4, 3] }
    ]
  },
  'G/B': {
    category: 'slash',
    label: 'Sol com Baixo em Si',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 2, 0, 0, 3, 3], fingers: [0, 1, 0, 0, 3, 4] }
    ]
  },
  'C/G': {
    category: 'slash',
    label: 'Dó com Baixo em Sol',
    voicings: [
      { name: 'Posição aberta', frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0] }
    ]
  },
  'Am/G': {
    category: 'slash',
    label: 'Lá Menor com Baixo em Sol',
    voicings: [
      { name: 'Posição aberta', frets: [3, 0, 2, 2, 1, 0], fingers: [3, 0, 2, 4, 1, 0] }
    ]
  },
  'Em/D': {
    category: 'slash',
    label: 'Mi Menor com Baixo em Ré',
    voicings: [
      { name: 'Posição aberta', frets: [-1, -1, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0] }
    ]
  },
  'F/C': {
    category: 'slash',
    label: 'Fá com Baixo em Dó',
    voicings: [
      { name: 'Posição aberta', frets: [-1, 3, 3, 2, 1, 1], fingers: [0, 3, 4, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 } }
    ]
  }
};

// Mapeamento de enarmonias e apelidos brasileiros
const ENHARMONIC_ALIASES = {
  'Db': 'C#', 'D#': 'Eb', 'Gb': 'F#', 'G#': 'Ab', 'A#': 'Bb',
  'Dbm': 'C#m', 'D#m': 'Ebm', 'Gbm': 'F#m', 'Abm': 'G#m', 'A#m': 'Bbm',
  'Dbm7': 'C#m7', 'Gbm7': 'F#m7', 'Abm7': 'G#m7',
  'Cmaj7': 'C7M', 'Dmaj7': 'D7M', 'Emaj7': 'E7M', 'Fmaj7': 'F7M', 'Gmaj7': 'G7M', 'Amaj7': 'A7M',
  'C9': 'Cadd9', 'D4': 'Dsus4', 'A4': 'Asus4', 'E4': 'Esus4',
  'D2': 'Dsus2', 'A2': 'Asus2', 'Bm7(b5)': 'Bm7b5'
};

/**
 * Busca a definição de um acorde na biblioteca, com suporte a enarmonias
 * e fallback inteligente para tensões complexas (ex: G7(13) -> G7).
 */
export function lookupChord(rawName) {
  if (!rawName) return null;
  const { core: clean } = stripChordWrappers(rawName);

  // 1. Busca exata
  if (CHORD_LIBRARY[clean]) {
    return { name: clean, matchedName: clean, approximate: false, ...CHORD_LIBRARY[clean] };
  }

  // 2. Alias direto
  if (ENHARMONIC_ALIASES[clean] && CHORD_LIBRARY[ENHARMONIC_ALIASES[clean]]) {
    const target = ENHARMONIC_ALIASES[clean];
    return { name: clean, matchedName: target, approximate: false, ...CHORD_LIBRARY[target] };
  }

  // 3. Normalizar enarmonia da raiz (ex: Db7M -> C#7M)
  const rootMatch = /^([A-G][#b]?)(.*)$/.exec(clean);
  if (rootMatch) {
    const [, root, rest] = rootMatch;
    const altRoot = ENHARMONIC_ALIASES[root];
    if (altRoot && CHORD_LIBRARY[altRoot + rest]) {
      const target = altRoot + rest;
      return { name: clean, matchedName: target, approximate: false, ...CHORD_LIBRARY[target] };
    }
  }

  // 4. Fallback removendo parênteses de tensão (ex: Dm7(9) -> Dm7)
  const withoutParens = clean.replace(/\([^)]*\)/g, '');
  if (withoutParens !== clean) {
    const found = lookupChord(withoutParens);
    if (found) return { ...found, name: clean, approximate: true };
  }

  // 5. Fallback removendo baixo se não estiver no catálogo (ex: C7M/G -> C7M)
  if (clean.includes('/')) {
    const basePart = clean.split('/')[0];
    const found = lookupChord(basePart);
    if (found) return { ...found, name: clean, approximate: true };
  }

  // 6. Fallback para tríade base (ex: F#m9 -> F#m, Bbmaj7 -> Bb)
  const baseMatch = /^([A-G][#b]?)(m(?!aj))?/.exec(clean);
  if (baseMatch) {
    const baseChord = baseMatch[1] + (baseMatch[2] ? 'm' : '');
    const key = CHORD_LIBRARY[baseChord] ? baseChord : ENHARMONIC_ALIASES[baseChord];
    if (key && CHORD_LIBRARY[key]) {
      return { name: clean, matchedName: key, approximate: true, ...CHORD_LIBRARY[key] };
    }
  }

  return null;
}

// ============================================================================
// Diagramas Verificados para Afinações Alternativas
// ============================================================================
export const ALTERNATE_CHORD_LIBRARIES = {
  'drop-d': {
    'D': { category: 'major', label: 'Ré Maior (Drop D)', voicings: [{ name: 'Drop D aberto', frets: [0, 0, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] }] },
    'Dm': { category: 'minor', label: 'Ré Menor (Drop D)', voicings: [{ name: 'Drop D aberto', frets: [0, 0, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] }] },
    'G': { category: 'major', label: 'Sol Maior (Drop D)', voicings: [{ name: 'Drop D (6ª casa 5)', frets: [5, 5, 0, 0, 0, 3], fingers: [2, 3, 0, 0, 0, 1] }] },
    'A': { category: 'major', label: 'Lá Maior (Drop D)', voicings: [{ name: 'Posição aberta (sem 6ª)', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] }] },
    'Bm': { category: 'minor', label: 'Si Menor (Drop D)', voicings: [{ name: 'Pestana 2ª casa (sem 6ª)', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2, barre: { fret: 2, from: 1, to: 5 } }] },
    'C': { category: 'major', label: 'Dó Maior (Drop D)', voicings: [{ name: 'Posição aberta (sem 6ª)', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] }] },
    'Em': { category: 'minor', label: 'Mi Menor (Drop D)', voicings: [{ name: 'Drop D', frets: [2, 2, 2, 0, 0, 0], fingers: [1, 2, 3, 0, 0, 0] }] },
    'F': { category: 'major', label: 'Fá Maior (Drop D)', voicings: [{ name: 'Drop D', frets: [3, 3, 3, 2, 1, 1], fingers: [2, 3, 4, 2, 1, 1] }] },
    'D5': { category: 'modern', label: 'Ré Power Chord (Drop D)', voicings: [{ name: 'Solto', frets: [0, 0, 0, -1, -1, -1], fingers: [0, 0, 0, 0, 0, 0] }] }
  },
  'dadgad': {
    'D': { category: 'major', label: 'Ré (DADGAD)', voicings: [{ name: 'D5 / aberto', frets: [0, 0, 0, 2, 0, 0], fingers: [0, 0, 0, 1, 0, 0] }] },
    'Dsus4': { category: 'modern', label: 'Ré Suspenso 4 (DADGAD)', voicings: [{ name: 'Cordas soltas', frets: [0, 0, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0] }] },
    'G': { category: 'major', label: 'Sol Maior (DADGAD)', voicings: [{ name: 'Aberto DADGAD', frets: [5, 5, 0, 0, 0, 0], fingers: [2, 3, 0, 0, 0, 0] }] },
    'A': { category: 'major', label: 'Lá Maior (DADGAD)', voicings: [{ name: 'Aberto DADGAD', frets: [-1, 0, 2, 2, 0, 2], fingers: [0, 0, 1, 2, 0, 3] }] },
    'Em7': { category: 'seventh', label: 'Mi Menor 7 (DADGAD)', voicings: [{ name: 'Aberto DADGAD', frets: [2, 2, 0, 0, 0, 2], fingers: [1, 2, 0, 0, 0, 3] }] },
    'Bm7': { category: 'seventh', label: 'Si Menor 7 (DADGAD)', voicings: [{ name: 'Aberto DADGAD', frets: [-1, 2, 0, 2, 0, 0], fingers: [0, 1, 0, 2, 0, 0] }] }
  },
  'open-d': {
    'D': { category: 'major', label: 'Ré Maior (Open D)', voicings: [{ name: 'Cordas soltas', frets: [0, 0, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0] }] },
    'G': { category: 'major', label: 'Sol Maior (Open D)', voicings: [{ name: 'Pestana 5ª casa', frets: [5, 5, 5, 5, 5, 5], fingers: [1, 1, 1, 1, 1, 1], baseFret: 5, barre: { fret: 5, from: 0, to: 5 } }] },
    'A': { category: 'major', label: 'Lá Maior (Open D)', voicings: [{ name: 'Pestana 7ª casa', frets: [7, 7, 7, 7, 7, 7], fingers: [1, 1, 1, 1, 1, 1], baseFret: 7, barre: { fret: 7, from: 0, to: 5 } }] },
    'Em': { category: 'minor', label: 'Mi Menor (Open D)', voicings: [{ name: 'Open D', frets: [2, 2, 2, 1, 2, 2], fingers: [2, 2, 2, 1, 2, 2] }] }
  },
  'open-g': {
    'G': { category: 'major', label: 'Sol Maior (Open G)', voicings: [{ name: 'Cordas soltas', frets: [0, 0, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0] }] },
    'C': { category: 'major', label: 'Dó Maior (Open G)', voicings: [{ name: 'Pestana 5ª casa', frets: [5, 5, 5, 5, 5, 5], fingers: [1, 1, 1, 1, 1, 1], baseFret: 5, barre: { fret: 5, from: 0, to: 5 } }] },
    'D': { category: 'major', label: 'Ré Maior (Open G)', voicings: [{ name: 'Pestana 7ª casa', frets: [7, 7, 7, 7, 7, 7], fingers: [1, 1, 1, 1, 1, 1], baseFret: 7, barre: { fret: 7, from: 0, to: 5 } }] },
    'Am': { category: 'minor', label: 'Lá Menor (Open G)', voicings: [{ name: 'Open G', frets: [-1, 2, 2, 2, 1, 2], fingers: [0, 2, 3, 4, 1, 2] }] }
  }
};

const TUNING_STRING_LABELS = {
  'standard': ['E', 'A', 'D', 'G', 'B', 'e'],
  'drop-d': ['D', 'A', 'D', 'G', 'B', 'e'],
  'half-step-down': ['Eb', 'Ab', 'Db', 'Gb', 'Bb', 'eb'],
  'full-step-down': ['D', 'G', 'C', 'F', 'A', 'd'],
  'dadgad': ['D', 'A', 'D', 'G', 'A', 'd'],
  'open-d': ['D', 'A', 'D', 'F#', 'A', 'd'],
  'open-g': ['D', 'G', 'D', 'G', 'B', 'd']
};

/**
 * Busca diagrama diferenciando afinação padrão de afinações alternativas.
 * Nunca apresenta diagramas da afinação padrão como se fossem válidos para afinações alternativas.
 */
export function lookupChordForTuning(rawName, tuningId = 'standard', customNotes = null) {
  if (!rawName) return null;
  const { core: clean } = stripChordWrappers(rawName);
  const stringLabels = tuningId === 'custom' && Array.isArray(customNotes) && customNotes.length === 6
    ? customNotes.map((n) => String(n).replace(/-?\d$/, ''))
    : (TUNING_STRING_LABELS[tuningId] || TUNING_STRING_LABELS.standard);

  // Afinação padrão ou transpostas proporcionalmente (½ tom / 1 tom abaixo)
  if (!tuningId || tuningId === 'standard') {
    const found = lookupChord(clean);
    if (!found) return null;
    return { ...found, tuningId: 'standard', tuningCompatible: true, stringLabels };
  }

  if (tuningId === 'half-step-down' || tuningId === 'full-step-down') {
    const found = lookupChord(clean);
    if (!found) return null;
    return {
      ...found,
      tuningId,
      tuningCompatible: true,
      transposedTuningNote: tuningId === 'half-step-down'
        ? 'Mesma fôrma da afinação padrão (soa ½ tom abaixo).'
        : 'Mesma fôrma da afinação padrão (soa 1 tom abaixo).',
      stringLabels
    };
  }

  // Afinações alternativas com catálogo próprio verificado
  const altLib = ALTERNATE_CHORD_LIBRARIES[tuningId];
  if (altLib && altLib[clean]) {
    return {
      name: clean,
      matchedName: clean,
      approximate: false,
      tuningId,
      tuningCompatible: true,
      stringLabels,
      ...altLib[clean]
    };
  }

  // Sem diagrama verificado para esta afinação alternativa -> NÃO apresentar fôrma padrão como válida
  return {
    name: clean,
    matchedName: null,
    approximate: false,
    tuningId,
    tuningCompatible: false,
    stringLabels,
    label: `Diagrama específico não cadastrado para ${tuningId}`,
    voicings: [],
    standardReference: lookupChord(clean)
  };
}

/**
 * Retorna lista ordenada de todos os acordes do dicionário (padrão ou alternativo).
 */
export function getAllChords(tuningId = 'standard') {
  if (tuningId && ALTERNATE_CHORD_LIBRARIES[tuningId]) {
    return Object.entries(ALTERNATE_CHORD_LIBRARIES[tuningId]).map(([name, info]) => ({
      name,
      tuningId,
      tuningCompatible: true,
      stringLabels: TUNING_STRING_LABELS[tuningId],
      ...info
    }));
  }
  return Object.entries(CHORD_LIBRARY).map(([name, info]) => ({
    name,
    tuningId: tuningId || 'standard',
    tuningCompatible: true,
    stringLabels: TUNING_STRING_LABELS[tuningId] || TUNING_STRING_LABELS.standard,
    ...info
  }));
}

/**
 * Renderiza o diagrama SVG minimalista (Preto, Branco e Vermelho) de um voicing.
 */
export function renderChordSVG(voicing, { large = false, stringLabels = null } = {}) {
  const frets = voicing.frets || [-1, -1, -1, -1, -1, -1];
  const fingers = voicing.fingers || [0, 0, 0, 0, 0, 0];
  const positiveFrets = frets.filter((f) => f > 0);
  const minFret = positiveFrets.length ? Math.min(...positiveFrets) : 1;
  const maxFret = positiveFrets.length ? Math.max(...positiveFrets) : 4;

  const baseFret = voicing.baseFret || (maxFret > 4 ? minFret : 1);
  const numFrets = 4;

  // Dimensões do viewBox
  const W = 160;
  const H = 186;
  const left = 32;
  const top = 34;
  const gridW = 104;
  const gridH = 118;
  const stringGap = gridW / 5;
  const fretGap = gridH / numFrets;
  const stringNames = Array.isArray(stringLabels) && stringLabels.length === 6 ? stringLabels : ['E', 'A', 'D', 'G', 'B', 'e'];

  const parts = [];
  parts.push(`<svg class="${large ? 'chord-svg-lg' : 'chord-svg'}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama de acorde">`);

  // Pestana/Nut (topo) ou indicador da casa inicial
  if (baseFret === 1) {
    parts.push(`<rect x="${left - 1}" y="${top - 4}" width="${gridW + 2}" height="5" rx="2" fill="currentColor" opacity="0.92"/>`);
  } else {
    parts.push(`<line x1="${left}" y1="${top}" x2="${left + gridW}" y2="${top}" stroke="currentColor" stroke-width="1.5" opacity="0.45"/>`);
    parts.push(`<text x="${left - 12}" y="${top + fretGap * 0.55}" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="var(--accent-chord)">${baseFret}ª</text>`);
  }

  // Casas (linhas horizontais)
  for (let f = 1; f <= numFrets; f++) {
    const y = top + f * fretGap;
    parts.push(`<line x1="${left}" y1="${y}" x2="${left + gridW}" y2="${y}" stroke="currentColor" stroke-width="1.2" opacity="0.22"/>`);
  }

  // Cordas (linhas verticais com espessura decrescente da 6ª para a 1ª)
  for (let s = 0; s < 6; s++) {
    const x = left + s * stringGap;
    const strokeW = (2.1 - s * 0.22).toFixed(2);
    parts.push(`<line x1="${x}" y1="${top}" x2="${x}" y2="${top + gridH}" stroke="currentColor" stroke-width="${strokeW}" opacity="0.34"/>`);
    parts.push(`<text x="${x}" y="${top + gridH + 18}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="11" font-weight="600" fill="var(--text-muted)">${stringNames[s]}</text>`);
  }

  // Barra de pestana (se existir)
  if (voicing.barre) {
    const relFret = voicing.barre.fret - baseFret + 1;
    if (relFret >= 1 && relFret <= numFrets) {
      const y = top + (relFret - 0.5) * fretGap;
      const x1 = left + voicing.barre.from * stringGap;
      const x2 = left + voicing.barre.to * stringGap;
      parts.push(`<rect x="${x1 - 8}" y="${y - 8}" width="${x2 - x1 + 16}" height="16" rx="8" fill="var(--accent)"/>`);
    }
  }

  // Marcadores X, O e posições dos dedos
  for (let s = 0; s < 6; s++) {
    const x = left + s * stringGap;
    const fret = frets[s];

    if (fret === -1) {
      const cy = top - 14;
      parts.push(`<path d="M${x - 4} ${cy - 4} L${x + 4} ${cy + 4} M${x + 4} ${cy - 4} L${x - 4} ${cy + 4}" stroke="var(--text-muted)" stroke-width="1.8" stroke-linecap="round"/>`);
    } else if (fret === 0) {
      const cy = top - 14;
      parts.push(`<circle cx="${x}" cy="${cy}" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.8"/>`);
    } else {
      const relFret = fret - baseFret + 1;
      if (relFret >= 1 && relFret <= numFrets) {
        const y = top + (relFret - 0.5) * fretGap;
        const isBarreCovered = voicing.barre &&
          voicing.barre.fret === fret &&
          s >= voicing.barre.from &&
          s <= voicing.barre.to;

        if (!isBarreCovered) {
          parts.push(`<circle cx="${x}" cy="${y}" r="8.5" fill="var(--accent)"/>`);
        }

        const finger = fingers[s];
        if (finger > 0 && (!isBarreCovered || s === voicing.barre.from)) {
          parts.push(`<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#FFFFFF">${finger}</text>`);
        }
      }
    }
  }

  parts.push('</svg>');
  return parts.join('');
}
