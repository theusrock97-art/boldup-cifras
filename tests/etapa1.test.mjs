import test from 'node:test';
import assert from 'node:assert/strict';

import {
  migrateAppData,
  moveSongToTrash,
  restoreSongFromTrash,
  permanentlyDeleteFromTrash,
  emptyTrash,
  formatBackupFilename,
  buildBackupPayload,
  parseBackupJSON,
  mergeBackupData,
  APP_VERSION,
  SCHEMA_VERSION
} from '../js/storage.js';

import {
  parseSectionWithChordsLine,
  isChordLine,
  isSectionLine,
  isTabLine,
  transposeContent,
  extractUniqueChords,
  smartImportCifra,
  findDuplicateSongs,
  computeCapoState,
  keysAreEquivalent,
  transformContentForViewMode
} from '../js/music.js';

import { INITIAL_SONGS, INITIAL_REPERTOIRES } from '../js/seed.js';

test('Etapa 1.1 & 1.2: soft delete to trash and full restore with favorites and repertoires', () => {
  const v010Data = {
    version: '0.1.0',
    songs: structuredClone(INITIAL_SONGS),
    repertoires: structuredClone(INITIAL_REPERTOIRES),
    settings: { theme: 'dark', fontSize: 16, scrollSpeed: 1.5, accidentalMode: 'auto', showChordStrip: true }
  };

  let state = migrateAppData(v010Data);
  const targetId = 'song-horizonte-de-estrada';
  assert.equal(state.songs.find((s) => s.id === targetId).favorite, true);
  assert.equal(state.repertoires[0].songIds.includes(targetId), true);

  // Move to trash
  const moved = moveSongToTrash(state, targetId);
  state = moved.data;
  assert.ok(moved.entry);
  assert.equal(moved.entry.wasFavorite, true);
  assert.equal(moved.entry.repertoires.length, 1);
  assert.equal(moved.entry.repertoires[0].id, 'rep-acustico-estrada');
  assert.equal(state.songs.some((s) => s.id === targetId), false);
  assert.equal(state.repertoires[0].songIds.includes(targetId), false);
  assert.equal(state.trash.length, 1);

  // Restore from trash
  const restored = restoreSongFromTrash(state, targetId);
  state = restored.data;
  assert.ok(restored.restoredSong);
  assert.equal(restored.restoredSong.favorite, true);
  assert.equal(restored.restoredRepertoires, 1);
  assert.equal(state.songs.some((s) => s.id === targetId), true);
  assert.equal(state.repertoires[0].songIds[0], targetId);
  assert.equal(state.trash.length, 0);

  // Move to trash again and permanently delete
  state = moveSongToTrash(state, targetId).data;
  state = permanentlyDeleteFromTrash(state, targetId);
  assert.equal(state.trash.length, 0);
  assert.equal(state.songs.some((s) => s.id === targetId), false);

  // Empty trash
  state = moveSongToTrash(state, 'song-brisa-do-litoral').data;
  state = moveSongToTrash(state, 'song-sinal-verde').data;
  assert.equal(state.trash.length, 2);
  state = emptyTrash(state);
  assert.equal(state.trash.length, 0);
});

test('Etapa 1.3: smart import cleans web UI noise while preserving tabs, alignment, chords and credits', () => {
  const messyWebCopy = `
Página Inicial
Violão & Guitarra
Exibir cifras
Auto rolagem
Texto
Restaurar
Imprimir

Caminho do Vento - Trio Fictício
Composição: Ana Clara / Lucas Souza
Tom: G
Afinação: Drop D
Capotraste na 2ª casa
BPM: 96

Caminho do Vento
Trio Fictício

[Intro] Am7 G F Dm E

e|---0---2---3---|
B|---1---3---0---|
G|---2---2---0---|

[Verso 1]
G              D/F#
O vento sopra forte na estrada
Em7                Cadd9
E a música nunca vai parar



[Final] G D/F# Em7 C
`;

  const parsed = smartImportCifra(messyWebCopy);
  assert.equal(parsed.title, 'Caminho do Vento');
  assert.equal(parsed.artist, 'Trio Fictício');
  assert.equal(parsed.composer, 'Ana Clara / Lucas Souza');
  assert.equal(parsed.key, 'G');
  assert.equal(parsed.tuning, 'drop-d');
  assert.equal(parsed.capo, 2);
  assert.equal(parsed.bpm, 96);
  assert.ok(parsed.removedNoiseCount > 0);
  assert.ok(!parsed.content.includes('Auto rolagem'));
  assert.ok(!parsed.content.includes('Exibir cifras'));
  assert.ok(parsed.content.includes('e|---0---2---3---|'));
  assert.ok(parsed.content.includes('[Intro] Am7 G F Dm E'));
  assert.ok(parsed.content.includes('G              D/F#'));
  assert.ok(!parsed.content.includes('\n\n\n'));
});

test('Etapa 1.4: inline section+chords ([Intro] Am7 G F Dm E, Solo, Ponte, Final) parsed, extracted, transposed without lyric false positives', () => {
  const sample = `[Intro] Am7 G F Dm E
[Solo] G D/F# Em7 Cadd9 (2x)
[Ponte] Em7 D/F# Cadd9
[Final] C G Am F
[Verso 1]
A estrada e o sol brilham na manhã
E a gente canta em paz`;

  const intro = parseSectionWithChordsLine('[Intro] Am7 G F Dm E');
  assert.ok(intro);
  assert.equal(intro.label, 'Intro');
  assert.equal(intro.chordsPart, 'Am7 G F Dm E');

  // Lyric line after section header must NOT be parsed as chords
  assert.equal(parseSectionWithChordsLine('[Verso 1] A estrada e o sol'), null);
  assert.equal(isChordLine('A estrada e o sol brilham na manhã'), false);
  assert.equal(isChordLine('E a gente canta em paz'), false);
  assert.equal(isSectionLine('[Intro] Am7 G F Dm E'), false);

  const unique = extractUniqueChords(sample);
  for (const ch of ['Am7', 'G', 'F', 'Dm', 'E', 'D/F#', 'Em7', 'Cadd9', 'C', 'Am']) {
    assert.ok(unique.includes(ch), `Expected ${ch} in unique chords`);
  }

  const transposed = transposeContent(sample, 2, 'Bm', 'auto');
  assert.ok(transposed.includes('[Intro] Bm7 A G Em F#'));
  assert.ok(transposed.includes('[Solo] A E/G# F#m7 Dadd9 (2x)'));
  assert.ok(transposed.includes('A estrada e o sol brilham na manhã'));
  assert.ok(transposed.includes('E a gente canta em paz'));
});

test('Etapa 1.5: duplicate song detection normalizes accents, case and whitespace', () => {
  const songs = [
    { id: '1', title: 'Canção da Manhã', artist: 'João & Maria' },
    { id: '2', title: 'Horizonte de Estrada', artist: 'BoldUp Original' }
  ];

  const dup1 = findDuplicateSongs(songs, '  cancao   da manha ', 'joao & maria');
  assert.equal(dup1.length, 1);
  assert.equal(dup1[0].id, '1');

  const noDupDifferentArtist = findDuplicateSongs(songs, 'Canção da Manhã', 'Outro Artista');
  assert.equal(noDupDifferentArtist.length, 0);

  const excludedSelf = findDuplicateSongs(songs, 'Canção da Manhã', 'João & Maria', '1');
  assert.equal(excludedSelf.length, 0);
});

test('Etapa 1.6: timestamped JSON backup filename, V0.2.0 payload & V0.1.0 backward compatibility', () => {
  const dt = new Date(2026, 11, 14, 9, 5, 7);
  assert.equal(formatBackupFilename(dt), 'boldup-cifras-backup-2026-12-14-090507.json');

  // V0.1.0 legacy backup JSON
  const legacyV010Backup = JSON.stringify({
    app: 'BoldUp Cifras',
    version: '0.1.0',
    exportedAt: '2026-06-01T12:00:00.000Z',
    data: {
      songs: structuredClone(INITIAL_SONGS),
      repertoires: structuredClone(INITIAL_REPERTOIRES),
      settings: { theme: 'light', fontSize: 18, scrollSpeed: 2.0, accidentalMode: 'flat', showChordStrip: false }
    }
  });

  const parsedLegacy = parseBackupJSON(legacyV010Backup);
  assert.equal(parsedLegacy.version, '0.1.0');
  assert.equal(parsedLegacy.songs.length, INITIAL_SONGS.length);
  assert.equal(parsedLegacy.settings.theme, 'light');
  assert.equal(parsedLegacy.settings.fontSize, 18);
  assert.equal(parsedLegacy.songs[0].capo, 0);

  // V0.2.0 full backup roundtrip including trash, history, notes, rhythms
  let v2 = migrateAppData(parsedLegacy);
  v2.songs[0].notes = 'Entrar suave no dedilhado';
  v2.songs[0].bpm = 88;
  v2.songs[0].capo = 2;
  v2 = moveSongToTrash(v2, v2.songs[1].id).data;
  const payload = buildBackupPayload(v2);
  assert.equal(payload.version, APP_VERSION);
  assert.equal(payload.schemaVersion, SCHEMA_VERSION);
  assert.equal(payload.data.trash.length, 1);
  assert.ok(Array.isArray(payload.data.favorites));
  assert.ok(Array.isArray(payload.data.rhythms));

  const reparsed = parseBackupJSON(JSON.stringify(payload));
  assert.equal(reparsed.trash.length, 1);
  assert.equal(reparsed.songs[0].notes, 'Entrar suave no dedilhado');
  assert.equal(reparsed.songs[0].bpm, 88);
  assert.equal(reparsed.songs[0].capo, 2);

  // Idempotent migration
  const m1 = migrateAppData(v2);
  const m2 = migrateAppData(m1);
  assert.deepEqual(m1, m2);
});

test('Capo math, enharmonic key equivalence, tabs and view modes', () => {
  // Original G, sounding A (+2), capo 2 -> played shapes stay G (no double transposition!)
  const capoState = computeCapoState({ originalKey: 'G', soundingOffset: 2, capo: 2, accidentalMode: 'auto' });
  assert.equal(capoState.originalKey, 'G');
  assert.equal(capoState.soundingKey, 'A');
  assert.equal(capoState.playedKey, 'G');
  assert.equal(capoState.chordRenderSteps, 0);

  // Original G, sounding G (0), capo 2 -> played shapes F (G - 2 = F)
  const capo2 = computeCapoState({ originalKey: 'G', soundingOffset: 0, capo: 2, accidentalMode: 'auto' });
  assert.equal(capo2.soundingKey, 'G');
  assert.equal(capo2.playedKey, 'F');
  assert.equal(capo2.chordRenderSteps, 10);

  // Enharmonic key comparison
  assert.equal(keysAreEquivalent('C#', 'Db'), true);
  assert.equal(keysAreEquivalent('G#m', 'Abm'), true);
  assert.equal(keysAreEquivalent('C#', 'C#m'), false);

  // Tab detection & view modes
  assert.equal(isTabLine('e|---0---2---3---|'), true);
  const sheet = '[Intro] Am7 G\n\n[Verso]\nG        D\nLinha de letra';
  const chordsOnly = transformContentForViewMode(sheet, 'chords');
  assert.ok(chordsOnly.includes('[Intro] Am7 G'));
  assert.ok(chordsOnly.includes('G        D'));
  assert.ok(!chordsOnly.includes('Linha de letra'));

  const lyricsOnly = transformContentForViewMode(sheet, 'lyrics');
  assert.ok(lyricsOnly.includes('[Intro]'));
  assert.ok(!lyricsOnly.includes('Am7'));
  assert.ok(lyricsOnly.includes('Linha de letra'));
});
