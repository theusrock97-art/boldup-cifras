import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isChordToken,
  isChordLine,
  transposeChord,
  transposeContent,
  transposeKey,
  parseChordPro,
  toChordPro
} from '../js/music.js';
import { lookupChord, renderChordSVG } from '../js/chords.js';
import { buildBackupPayload, parseBackupJSON, mergeBackupData } from '../js/storage.js';
import { INITIAL_SONGS, INITIAL_REPERTOIRES } from '../js/seed.js';

test('V0.1.0 baseline: core chord recognition and transposition', () => {
  assert.equal(isChordToken('G'), true);
  assert.equal(isChordToken('D/F#'), true);
  assert.equal(isChordToken('Bm7(b5)'), true);
  assert.equal(isChordToken('palavra'), false);
  assert.equal(isChordLine('G   D/F#   Em7   Cadd9'), true);
  assert.equal(isChordLine('O sol clareia a curva da manhã'), false);
  assert.equal(transposeChord('D/F#', 2, false), 'E/G#');
  assert.equal(transposeKey('G', 2, 'auto'), 'A');
  const transposed = transposeContent('G       D/F#\nLinha de teste', 2, 'A', 'auto');
  assert.ok(transposed.includes('A'));
  assert.ok(transposed.includes('E/G#'));
});

test('V0.1.0 baseline: ChordPro roundtrip & lookupChord', () => {
  const cp = '{title: Teste}\n{artist: Autor}\n{key: G}\n[G]Ola [D/F#]mundo';
  const parsed = parseChordPro(cp);
  assert.equal(parsed.title, 'Teste');
  assert.equal(parsed.artist, 'Autor');
  assert.equal(parsed.key, 'G');
  assert.ok(parsed.content.includes('G'));
  assert.ok(parsed.content.includes('D/F#'));

  const out = toChordPro({ title: 'Teste', artist: 'Autor', key: 'G', content: parsed.content });
  assert.ok(out.includes('{title: Teste}'));

  const g = lookupChord('G');
  assert.ok(g && g.voicings.length >= 1);
  assert.ok(renderChordSVG(g.voicings[0]).startsWith('<svg'));
});

test('V0.1.0 baseline: backup payload parse and merge', () => {
  const sampleData = {
    version: '0.1.0',
    songs: structuredClone(INITIAL_SONGS),
    repertoires: structuredClone(INITIAL_REPERTOIRES),
    settings: { theme: 'dark', fontSize: 16, scrollSpeed: 1.5, accidentalMode: 'auto', showChordStrip: true }
  };
  const payload = buildBackupPayload(sampleData);
  const parsed = parseBackupJSON(JSON.stringify(payload));
  assert.equal(parsed.songs.length, INITIAL_SONGS.length);
  assert.equal(parsed.repertoires.length, INITIAL_REPERTOIRES.length);

  const merged = mergeBackupData(sampleData, parsed);
  assert.equal(merged.songs.length, INITIAL_SONGS.length);
});
