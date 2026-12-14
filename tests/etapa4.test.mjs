import test from 'node:test';
import assert from 'node:assert/strict';

import {
  sanitizeFilename,
  sanitizeExternalUrl,
  buildBoldUpPdfHtml,
  buildPlainTextShare,
  buildChordProShare
} from '../js/export.js';
import { DEFAULT_RHYTHMS, normalizeSong } from '../js/storage.js';
import { INITIAL_SONGS } from '../js/seed.js';

test('Etapa 4.1: BoldUp custom A4 PDF HTML respects layout, capo, notes, diagrams and tabs toggles', () => {
  const song = normalizeSong({
    ...INITIAL_SONGS[0],
    composer: 'Compositor Fictício',
    capo: 2,
    bpm: 88,
    notes: 'Entrar com dedilhado suave no verso 1',
    content: `[Intro] Am7 G F Dm E\n\ne|---0---2---3---|\n\n[Verso 1]\nG           D/F#\nLinha de teste na estrada`
  });

  const htmlFull = buildBoldUpPdfHtml(song, {
    orientation: 'landscape',
    columns: 2,
    fontSizePt: 12,
    chordColor: '#D41425',
    showDiagrams: true,
    showNotes: true,
    showBpm: true,
    showRhythm: true,
    showTabs: true,
    showCapo: true
  }, { rhythm: DEFAULT_RHYTHMS[0] });

  assert.ok(htmlFull.includes('size: A4 landscape'));
  assert.ok(htmlFull.includes('column-count: 2'));
  assert.ok(htmlFull.includes('BoldUp <span>Cifras</span>'));
  assert.ok(htmlFull.includes('Compositor Fictício'));
  assert.ok(htmlFull.includes('2ª casa'));
  assert.ok(htmlFull.includes('88'));
  assert.ok(htmlFull.includes('Entrar com dedilhado suave no verso 1'));
  assert.ok(htmlFull.includes('e|---0---2---3---|'));
  assert.ok(htmlFull.includes('pdf-diagrams-grid'));
  assert.ok(htmlFull.includes('break-inside: avoid'));

  const htmlClean = buildBoldUpPdfHtml(song, {
    orientation: 'portrait',
    columns: 1,
    showDiagrams: false,
    showNotes: false,
    showBpm: false,
    showRhythm: false,
    showTabs: false
  });
  assert.ok(htmlClean.includes('size: A4 portrait'));
  assert.ok(!htmlClean.includes('Entrar com dedilhado suave'));
  assert.ok(!htmlClean.includes('e|---0---2---3---|'));
  assert.ok(!htmlClean.includes('<div class="pdf-diagrams-grid">'));
});

test('Etapa 4.2: Sharing respects opt-in personal notes and sanitizes filenames/YouTube URLs', () => {
  const song = normalizeSong({
    ...INITIAL_SONGS[0],
    notes: 'Anotação privada de ensaio'
  });

  const textNoNotes = buildPlainTextShare(song, { includeNotes: false });
  assert.ok(!textNoNotes.includes('Anotação privada'));

  const textWithNotes = buildPlainTextShare(song, { includeNotes: true });
  assert.ok(textWithNotes.includes('Anotação privada'));

  const choNoNotes = buildChordProShare(song, { includeNotes: false });
  assert.ok(choNoNotes.includes('{title: Horizonte de Estrada}'));
  assert.ok(!choNoNotes.includes('Anotação privada'));

  const choWithNotes = buildChordProShare(song, { includeNotes: true });
  assert.ok(choWithNotes.includes('Anotação privada'));

  assert.equal(sanitizeFilename('Canção de Verão!', 'cho'), 'cancao-de-verao.cho');
  assert.equal(sanitizeExternalUrl('https://youtu.be/abc123'), 'https://youtu.be/abc123');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
});
