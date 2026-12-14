import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  APP_VERSION,
  SCHEMA_VERSION,
  DB_NAME,
  DB_VERSION,
  STORE_NAME,
  STATE_KEY,
  LS_FALLBACK_KEY,
  migrateAppData,
  recordSongHistory,
  clearSongHistory,
  moveSongToTrash,
  restoreSongFromTrash,
  buildBackupPayload,
  parseBackupJSON
} from '../js/storage.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Etapa 6: Simulated V0.1.0 user installation upgrades cleanly to V0.2.0 with zero data loss', () => {
  // Simula instalação existente da V0.1.0 com dados fictícios representativos
  const v010InstalledState = {
    version: '0.1.0',
    songs: [
      {
        id: 'song-ficticia-1',
        title: 'Luz da Manhã',
        artist: 'Banda Fictícia Sul',
        genre: 'Adoração',
        key: 'G',
        content: '[Intro] Em7 C G D\n\n[Verso 1]\nG          D/F#\nQuando a luz clareia o dia',
        favorite: true,
        createdAt: '2026-02-01T10:00:00.000Z',
        updatedAt: '2026-02-02T14:30:00.000Z'
      },
      {
        id: 'song-ficticia-2',
        title: 'Vento no Violão',
        artist: 'Dupla Fictícia',
        genre: 'Folk',
        key: 'Dm',
        content: '[Verso 1]\nDm      C     Bb\nO vento passa devagar',
        favorite: false,
        createdAt: '2026-02-05T11:00:00.000Z',
        updatedAt: '2026-02-05T11:00:00.000Z'
      }
    ],
    repertoires: [
      {
        id: 'rep-culto-domingo',
        name: 'Culto de Domingo (Fictício)',
        description: 'Ordem de ensaio',
        songIds: ['song-ficticia-1', 'song-ficticia-2'],
        createdAt: '2026-02-06T09:00:00.000Z',
        updatedAt: '2026-02-06T09:00:00.000Z'
      }
    ],
    settings: {
      theme: 'light',
      fontSize: 19,
      scrollSpeed: 2.5,
      accidentalMode: 'flat',
      showChordStrip: false
    }
  };

  // Migração V0.1.0 -> V0.2.0
  const upgraded = migrateAppData(v010InstalledState);

  assert.equal(upgraded.version, APP_VERSION);
  assert.equal(upgraded.schemaVersion, SCHEMA_VERSION);
  assert.equal(upgraded.songs.length, 2);
  assert.equal(upgraded.songs[0].id, 'song-ficticia-1');
  assert.equal(upgraded.songs[0].favorite, true);
  assert.equal(upgraded.songs[0].content, v010InstalledState.songs[0].content);
  assert.equal(upgraded.songs[0].capo, 0);
  assert.equal(upgraded.songs[0].tuning, 'standard');
  assert.equal(upgraded.songs[0].viewMode, 'full');

  // Repertórios e ordem preservados
  assert.equal(upgraded.repertoires.length, 1);
  assert.deepEqual(upgraded.repertoires[0].songIds, ['song-ficticia-1', 'song-ficticia-2']);

  // Configurações originais preservadas + novos padrões adicionados
  assert.equal(upgraded.settings.theme, 'light');
  assert.equal(upgraded.settings.fontSize, 19);
  assert.equal(upgraded.settings.scrollSpeed, 2.5);
  assert.equal(upgraded.settings.accidentalMode, 'flat');
  assert.equal(upgraded.settings.showChordStrip, false);
  assert.equal(upgraded.settings.tunerA4, 440);
  assert.ok(upgraded.rhythms.length >= 5);

  // Idempotência da migração
  assert.deepEqual(migrateAppData(upgraded), upgraded);
});

test('Etapa 6: Rollback compatibility — V0.2.0 state preserves V0.1.0 IndexedDB keys and read contract', () => {
  // Identificadores de armazenamento idênticos à V0.1.0
  assert.equal(DB_NAME, 'boldup_cifras_db');
  assert.equal(DB_VERSION, 1);
  assert.equal(STORE_NAME, 'state');
  assert.equal(STATE_KEY, 'app_data');
  assert.equal(LS_FALLBACK_KEY, 'boldup_cifras_state_v010');

  let state = migrateAppData({
    version: '0.1.0',
    songs: [{ id: 's1', title: 'Teste', artist: 'Art', genre: 'Pop', key: 'C', content: 'C G\nOla', favorite: true }],
    repertoires: [{ id: 'r1', name: 'Lista', description: '', songIds: ['s1'] }],
    settings: { theme: 'dark', fontSize: 16, scrollSpeed: 1.5, accidentalMode: 'auto', showChordStrip: true }
  });

  state.songs[0].capo = 3;
  state.songs[0].bpm = 100;
  state.songs[0].notes = 'Nota local';
  state = recordSongHistory(state, state.songs[0]);

  // Contrato de leitura da V0.1.0: acessa songs, repertoires e settings sem quebrar
  const serialized = JSON.stringify(state);
  const reloadedByV010 = JSON.parse(serialized);
  assert.ok(Array.isArray(reloadedByV010.songs));
  assert.equal(reloadedByV010.songs[0].title, 'Teste');
  assert.equal(reloadedByV010.songs[0].content, 'C G\nOla');
  assert.equal(reloadedByV010.songs[0].favorite, true);
  assert.deepEqual(reloadedByV010.repertoires[0].songIds, ['s1']);
  assert.equal(reloadedByV010.settings.theme, 'dark');

  // Backup V0.2.0 também restaura em cadeia completa
  const bk = parseBackupJSON(JSON.stringify(buildBackupPayload(state)));
  assert.equal(bk.songs[0].capo, 3);
  assert.equal(bk.history.length, 1);
});

test('Etapa 6: Playback history ordering, deduplication and clearing', () => {
  let state = migrateAppData({
    songs: [
      { id: 's1', title: 'Um', artist: 'A', key: 'G', content: 'G\nA' },
      { id: 's2', title: 'Dois', artist: 'B', key: 'D', content: 'D\nB' }
    ],
    repertoires: [],
    settings: {}
  });

  state = recordSongHistory(state, state.songs[0]);
  state = recordSongHistory(state, state.songs[1]);
  assert.equal(state.history.length, 2);
  assert.equal(state.history[0].songId, 's2');

  // Reabrir s1 move para o topo sem duplicar
  state = recordSongHistory(state, state.songs[0]);
  assert.equal(state.history.length, 2);
  assert.equal(state.history[0].songId, 's1');

  state = clearSongHistory(state);
  assert.equal(state.history.length, 0);
});

test('Etapa 6: PWA manifest and Service Worker V0.2.0 integrity (all cached assets exist on disk)', () => {
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.id, './index.html');
  assert.equal(manifest.name, 'BoldUp Cifras');
  assert.equal(manifest.short_name, 'BoldUp Cifras');
  assert.equal(manifest.version, '0.2.0');
  assert.equal(manifest.start_url, './index.html');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    const iconPath = path.join(ROOT, icon.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(iconPath), `Missing manifest icon: ${icon.src}`);
  }

  const swRaw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(swRaw.includes("CACHE_NAME = 'boldup-cifras-v0.2.0-r1'"));
  assert.ok(swRaw.includes('SKIP_WAITING'));
  assert.ok(!swRaw.includes('indexedDB.deleteDatabase'), 'SW must never clear IndexedDB');
  assert.ok(!swRaw.includes('localStorage.clear'), 'SW must never clear localStorage');

  // Extrai todos os ativos em CORE_ASSETS e garante que existem em disco
  const assetsBlock = /CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(swRaw);
  assert.ok(assetsBlock, 'CORE_ASSETS array not found in sw.js');
  const assetMatches = [...assetsBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(assetMatches.length >= 18, `Expected >= 18 offline assets, found ${assetMatches.length}`);

  for (const asset of assetMatches) {
    if (asset === './') continue;
    const filePath = path.join(ROOT, asset.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(filePath), `SW CORE_ASSET missing on disk: ${asset}`);
  }
});
