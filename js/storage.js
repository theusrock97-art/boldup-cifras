/**
 * BoldUp Cifras V0.2.0 — Armazenamento Local Persistente (IndexedDB + Fallback)
 * Migração não destrutiva, idempotente e retrocompatível com V0.1.0.
 * Preserva DB_NAME, DB_VERSION=1, STORE_NAME='state' e chave 'app_data'.
 */

import { INITIAL_SONGS, INITIAL_REPERTOIRES } from './seed.js';

export const APP_VERSION = '0.2.0';
export const SCHEMA_VERSION = 2;
export const DB_NAME = 'boldup_cifras_db';
export const DB_VERSION = 1;
export const STORE_NAME = 'state';
export const STATE_KEY = 'app_data';
export const LS_FALLBACK_KEY = 'boldup_cifras_state_v010';
export const MAX_HISTORY_ITEMS = 50;

export const DEFAULT_SETTINGS = {
  // V0.1.0 preservados
  theme: 'dark',
  fontSize: 16,
  scrollSpeed: 1.5,
  accidentalMode: 'auto',
  showChordStrip: true,
  // V0.2.0 aditivos
  chordColor: '', // '' = vermelho padrão BoldUp
  lyricColor: '', // '' = cor padrão do tema
  lineHeight: 1.52,
  sectionSpacing: 16,
  tunerA4: 440,
  stageShowMeta: true,
  stageShowNotes: false,
  metronomeVolume: 0.7,
  metronomeAccent: true,
  metronomeSilent: false
};

export const DEFAULT_RHYTHMS = [
  {
    id: 'rhythm-pop-balada',
    name: 'Pop / Balada Acústica',
    timeSignature: '4/4',
    bpm: 84,
    steps: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'],
    beats: ['1', 'e', '2', 'e', '3', 'e', '4', 'e'],
    description: 'Padrão versátil para baladas acústicas, louvor e folk pop.',
    isPreset: true
  },
  {
    id: 'rhythm-rock-acustico',
    name: 'Rock Acústico Direto',
    timeSignature: '4/4',
    bpm: 112,
    steps: ['D', 'D', 'X', 'U', 'D', 'U', 'X', 'U'],
    beats: ['1', 'e', '2', 'e', '3', 'e', '4', 'e'],
    description: 'Batida com acento abafado nos tempos 2 e 4.',
    isPreset: true
  },
  {
    id: 'rhythm-valsa-34',
    name: 'Valsa / Guarânia (3/4)',
    timeSignature: '3/4',
    bpm: 92,
    steps: ['D', '-', 'D', 'U', 'D', 'U'],
    beats: ['1', 'e', '2', 'e', '3', 'e'],
    description: 'Pulso ternário simples com primeiro tempo marcado.',
    isPreset: true
  },
  {
    id: 'rhythm-68-adoracao',
    name: 'Balada Composta (6/8)',
    timeSignature: '6/8',
    bpm: 66,
    steps: ['D', 'D', 'U', 'D', 'D', 'U'],
    beats: ['1', '2', '3', '4', '5', '6'],
    description: 'Condução fluida em 6/8 com apoio nos tempos 1 e 4.',
    isPreset: true
  },
  {
    id: 'rhythm-marcha-24',
    name: 'Baio / Marcha Simples (2/4)',
    timeSignature: '2/4',
    bpm: 100,
    steps: ['D', 'X', 'D', 'U'],
    beats: ['1', 'e', '2', 'e'],
    description: 'Padrão binário com abafamento no contratempo.',
    isPreset: true
  }
];

let memoryFallback = null;

/**
 * Normaliza um objeto de música preservando 100% dos campos V0.1.0
 * e adicionando campos V0.2.0 com valores padrão seguros.
 */
export function normalizeSong(s) {
  const now = new Date().toISOString();
  const capoNum = Number.isFinite(Number(s?.capo)) ? Math.max(0, Math.min(12, Math.round(Number(s.capo)))) : 0;
  const rawBpm = s?.bpm !== undefined && s?.bpm !== null && s?.bpm !== '' ? Math.round(Number(s.bpm)) : null;
  const bpm = rawBpm !== null && Number.isFinite(rawBpm) && rawBpm >= 30 && rawBpm <= 300 ? rawBpm : null;
  const rawSpeed = s?.scrollSpeed !== undefined && s?.scrollSpeed !== null && s?.scrollSpeed !== '' ? Number(s.scrollSpeed) : null;
  const scrollSpeed = rawSpeed !== null && Number.isFinite(rawSpeed) && rawSpeed >= 0.5 && rawSpeed <= 5 ? +rawSpeed.toFixed(1) : null;
  const validViewModes = ['full', 'chords', 'lyrics'];
  const viewMode = validViewModes.includes(s?.viewMode) ? s.viewMode : 'full';
  const validTimeSigs = ['2/4', '3/4', '4/4', '6/8'];
  const timeSignature = validTimeSigs.includes(s?.timeSignature) ? s.timeSignature : '4/4';

  return {
    id: String(s?.id || generateId('song')),
    title: String(s?.title || '').trim() || 'Sem título',
    artist: String(s?.artist || 'Artista desconhecido').trim(),
    composer: String(s?.composer || '').trim(),
    genre: String(s?.genre || 'Geral').trim(),
    key: String(s?.key || 'C').trim(),
    preferredKey: String(s?.preferredKey || '').trim(),
    tuning: String(s?.tuning || 'standard').trim() || 'standard',
    customTuning: Array.isArray(s?.customTuning) && s.customTuning.length === 6 ? s.customTuning.map(String) : null,
    capo: capoNum,
    bpm,
    timeSignature,
    scrollSpeed,
    notes: String(s?.notes || ''),
    youtubeUrl: String(s?.youtubeUrl || '').trim(),
    rhythmId: String(s?.rhythmId || '').trim(),
    viewMode,
    content: String(s?.content || ''),
    favorite: Boolean(s?.favorite),
    createdAt: s?.createdAt || now,
    updatedAt: s?.updatedAt || now
  };
}

export function normalizeRepertoire(r, validSongIds = null) {
  const now = new Date().toISOString();
  const ids = Array.isArray(r?.songIds) ? r.songIds.map(String) : [];
  return {
    id: String(r?.id || generateId('rep')),
    name: String(r?.name || '').trim() || 'Repertório',
    description: String(r?.description || '').trim(),
    songIds: validSongIds ? ids.filter((id) => validSongIds.has(id)) : ids,
    createdAt: r?.createdAt || now,
    updatedAt: r?.updatedAt || now
  };
}

export function normalizeTrashEntry(entry) {
  if (!entry || !entry.song) return null;
  return {
    song: normalizeSong(entry.song),
    deletedAt: entry.deletedAt || new Date().toISOString(),
    wasFavorite: Boolean(entry.wasFavorite ?? entry.song.favorite),
    repertoires: Array.isArray(entry.repertoires)
      ? entry.repertoires
          .filter((ref) => ref && ref.id)
          .map((ref) => ({
            id: String(ref.id),
            name: String(ref.name || ''),
            index: Number.isFinite(Number(ref.index)) ? Number(ref.index) : -1
          }))
      : []
  };
}

export function normalizeHistoryEntry(entry) {
  if (!entry || !entry.songId) return null;
  return {
    songId: String(entry.songId),
    title: String(entry.title || ''),
    artist: String(entry.artist || ''),
    key: String(entry.key || ''),
    playedAt: entry.playedAt || new Date().toISOString()
  };
}

export function normalizeRhythm(r) {
  if (!r || !r.name) return null;
  const validTimeSigs = ['2/4', '3/4', '4/4', '6/8'];
  const validSteps = new Set(['D', 'U', 'X', '-']);
  const steps = Array.isArray(r.steps) && r.steps.length
    ? r.steps.map((st) => (validSteps.has(String(st).toUpperCase()) ? String(st).toUpperCase() : '-'))
    : ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'];
  const bpmNum = Number(r.bpm);
  return {
    id: String(r.id || generateId('rhythm')),
    name: String(r.name).trim(),
    timeSignature: validTimeSigs.includes(r.timeSignature) ? r.timeSignature : '4/4',
    bpm: Number.isFinite(bpmNum) && bpmNum >= 30 && bpmNum <= 300 ? Math.round(bpmNum) : 90,
    steps,
    beats: Array.isArray(r.beats) && r.beats.length === steps.length ? r.beats.map(String) : steps.map((_, i) => String(i + 1)),
    description: String(r.description || '').trim(),
    isPreset: Boolean(r.isPreset)
  };
}

function mergeDefaultRhythms(savedRhythms) {
  const map = new Map();
  for (const preset of DEFAULT_RHYTHMS) {
    map.set(preset.id, structuredClone(preset));
  }
  if (Array.isArray(savedRhythms)) {
    for (const item of savedRhythms) {
      const norm = normalizeRhythm(item);
      if (norm) map.set(norm.id, norm);
    }
  }
  return Array.from(map.values());
}

/**
 * Migra dados da V0.1.0 (ou V0.2.0) de forma não destrutiva e idempotente.
 */
export function migrateAppData(saved) {
  if (!saved || !Array.isArray(saved.songs)) {
    return createInitialData();
  }

  const songs = saved.songs
    .filter((s) => s && typeof s.title === 'string' && typeof s.content === 'string')
    .map(normalizeSong);

  const validSongIds = new Set(songs.map((s) => s.id));

  const repertoires = Array.isArray(saved.repertoires)
    ? saved.repertoires
        .filter((r) => r && typeof r.name === 'string')
        .map((r) => normalizeRepertoire(r, validSongIds))
    : [];

  const trash = Array.isArray(saved.trash)
    ? saved.trash.map(normalizeTrashEntry).filter(Boolean)
    : [];

  const history = Array.isArray(saved.history)
    ? saved.history.map(normalizeHistoryEntry).filter(Boolean).slice(0, MAX_HISTORY_ITEMS)
    : [];

  const rhythms = mergeDefaultRhythms(saved.rhythms);

  const settings = {
    ...DEFAULT_SETTINGS,
    ...(saved.settings && typeof saved.settings === 'object' ? saved.settings : {})
  };

  return {
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    songs,
    repertoires,
    trash,
    history,
    rhythms,
    settings
  };
}

export function createInitialData() {
  return {
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    songs: INITIAL_SONGS.map(normalizeSong),
    repertoires: structuredClone(INITIAL_REPERTOIRES),
    trash: [],
    history: [],
    rhythms: structuredClone(DEFAULT_RHYTHMS),
    settings: { ...DEFAULT_SETTINGS }
  };
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB unavailable'));
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function idbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

function readLocalStorageFallback() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalStorageFallback(data) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
      return true;
    }
  } catch {
    // Ignorar erro de cota ou sandbox
  }
  return false;
}

/**
 * Carrega o estado completo do IndexedDB (ou fallback), aplicando migração segura V0.1.0 -> V0.2.0.
 */
export async function loadAppData() {
  let saved = null;
  try {
    saved = await idbGet(STATE_KEY);
  } catch {
    saved = null;
  }

  if (!saved) {
    saved = readLocalStorageFallback() || memoryFallback;
  }

  if (!saved || !Array.isArray(saved.songs)) {
    const initial = createInitialData();
    await saveAppData(initial);
    return initial;
  }

  const migrated = migrateAppData(saved);
  // Persiste migração somente se houve atualização de versão ou esquema
  if (saved.version !== APP_VERSION || saved.schemaVersion !== SCHEMA_VERSION) {
    await saveAppData(migrated);
  }
  return migrated;
}

/**
 * Salva o estado completo de forma persistente (IndexedDB + fallback localStorage).
 */
export async function saveAppData(data) {
  const payload = migrateAppData(data);
  memoryFallback = payload;
  writeLocalStorageFallback(payload);

  try {
    await idbSet(STATE_KEY, payload);
  } catch {
    // Fallback já persistido em localStorage/memória
  }
  return payload;
}

// ============================================================================
// Operações de Lixeira (Soft Delete & Restauração)
// ============================================================================

/**
 * Move uma música para a lixeira sem exclusão permanente imediata.
 * Remove referências ativas de favoritos e repertórios, preservando dados para restauração.
 */
export function moveSongToTrash(data, songId) {
  const song = (data.songs || []).find((s) => s.id === songId);
  if (!song) return { data, entry: null };

  const repRefs = [];
  const nextRepertoires = (data.repertoires || []).map((rep) => {
    const idx = rep.songIds.indexOf(songId);
    if (idx !== -1) {
      repRefs.push({ id: rep.id, name: rep.name, index: idx });
      return {
        ...rep,
        songIds: rep.songIds.filter((id) => id !== songId),
        updatedAt: new Date().toISOString()
      };
    }
    return rep;
  });

  const wasFavorite = Boolean(song.favorite);
  const archivedSong = { ...song, favorite: false };
  const entry = {
    song: archivedSong,
    deletedAt: new Date().toISOString(),
    wasFavorite,
    repertoires: repRefs
  };

  const nextData = {
    ...data,
    songs: data.songs.filter((s) => s.id !== songId),
    repertoires: nextRepertoires,
    trash: [entry, ...(data.trash || []).filter((t) => t.song?.id !== songId)]
  };

  return { data: nextData, entry };
}

/**
 * Restaura uma música da lixeira para a biblioteca ativa, restaurando favorito
 * e vínculos aos repertórios que ainda existirem.
 */
export function restoreSongFromTrash(data, songId) {
  const trash = data.trash || [];
  const entry = trash.find((t) => t.song?.id === songId);
  if (!entry) return { data, restoredSong: null, restoredRepertoires: 0 };

  const restoredSong = normalizeSong({
    ...entry.song,
    favorite: Boolean(entry.wasFavorite),
    updatedAt: new Date().toISOString()
  });

  let restoredRepertoires = 0;
  const repRefMap = new Map((entry.repertoires || []).map((ref) => [ref.id, ref]));
  const nextRepertoires = (data.repertoires || []).map((rep) => {
    const ref = repRefMap.get(rep.id);
    if (!ref || rep.songIds.includes(restoredSong.id)) return rep;
    const nextIds = [...rep.songIds];
    if (ref.index >= 0 && ref.index <= nextIds.length) {
      nextIds.splice(ref.index, 0, restoredSong.id);
    } else {
      nextIds.push(restoredSong.id);
    }
    restoredRepertoires++;
    return {
      ...rep,
      songIds: nextIds,
      updatedAt: new Date().toISOString()
    };
  });

  const existingWithoutDup = (data.songs || []).filter((s) => s.id !== restoredSong.id);
  const nextData = {
    ...data,
    songs: [restoredSong, ...existingWithoutDup],
    repertoires: nextRepertoires,
    trash: trash.filter((t) => t.song?.id !== songId)
  };

  return { data: nextData, restoredSong, restoredRepertoires };
}

/**
 * Exclui permanentemente uma única cifra da lixeira.
 */
export function permanentlyDeleteFromTrash(data, songId) {
  return {
    ...data,
    trash: (data.trash || []).filter((t) => t.song?.id !== songId)
  };
}

/**
 * Esvazia completamente a lixeira.
 */
export function emptyTrash(data) {
  return {
    ...data,
    trash: []
  };
}

// ============================================================================
// Histórico Local de Músicas Tocadas
// ============================================================================

export function recordSongHistory(data, song) {
  if (!song || !song.id) return data;
  const entry = {
    songId: song.id,
    title: song.title || 'Sem título',
    artist: song.artist || 'Artista desconhecido',
    key: song.preferredKey || song.key || 'C',
    playedAt: new Date().toISOString()
  };
  const prev = Array.isArray(data.history) ? data.history : [];
  const filtered = prev.filter((h) => h.songId !== song.id);
  return {
    ...data,
    history: [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS)
  };
}

export function clearSongHistory(data) {
  return {
    ...data,
    history: []
  };
}

// ============================================================================
// Backup JSON Completo com Data e Retrocompatibilidade V0.1.0
// ============================================================================

/**
 * Gera nome de arquivo padronizado: boldup-cifras-backup-AAAA-MM-DD-HHMMSS.json
 */
export function formatBackupFilename(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `boldup-cifras-backup-${yyyy}-${mm}-${dd}-${hh}${min}${ss}.json`;
}

/**
 * Gera objeto estruturado de backup completo em JSON (V0.2.0).
 */
export function buildBackupPayload(data) {
  const normalized = migrateAppData(data);
  const favorites = normalized.songs.filter((s) => s.favorite).map((s) => s.id);
  const notesCount = normalized.songs.filter((s) => s.notes && s.notes.trim()).length;

  return {
    app: 'BoldUp Cifras',
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    summary: {
      songs: normalized.songs.length,
      favorites: favorites.length,
      repertoires: normalized.repertoires.length,
      trash: normalized.trash.length,
      history: normalized.history.length,
      rhythms: normalized.rhythms.length,
      songsWithNotes: notesCount
    },
    data: {
      songs: normalized.songs,
      favorites,
      repertoires: normalized.repertoires,
      settings: normalized.settings,
      trash: normalized.trash,
      history: normalized.history,
      rhythms: normalized.rhythms
    }
  };
}

/**
 * Valida e normaliza um JSON de backup (compatível com V0.1.0 e V0.2.0).
 */
export function parseBackupJSON(jsonString) {
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Arquivo JSON inválido ou corrompido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura de backup inválida.');
  }

  const root = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!root || !Array.isArray(root.songs)) {
    throw new Error('Formato de backup não reconhecido (lista de músicas ausente).');
  }

  const favSet = new Set(Array.isArray(root.favorites) ? root.favorites.map(String) : []);

  const songs = root.songs
    .filter((s) => s && typeof s.title === 'string' && typeof s.content === 'string')
    .map((s) => normalizeSong({
      ...s,
      favorite: Boolean(s.favorite || favSet.has(String(s.id)))
    }));

  const validSongIds = new Set(songs.map((s) => s.id));
  const repertoires = Array.isArray(root.repertoires)
    ? root.repertoires
        .filter((r) => r && typeof r.name === 'string')
        .map((r) => normalizeRepertoire(r, validSongIds))
    : [];

  const trash = Array.isArray(root.trash)
    ? root.trash.map(normalizeTrashEntry).filter(Boolean)
    : [];

  const history = Array.isArray(root.history)
    ? root.history.map(normalizeHistoryEntry).filter(Boolean).slice(0, MAX_HISTORY_ITEMS)
    : [];

  const rhythms = Array.isArray(root.rhythms)
    ? root.rhythms.map(normalizeRhythm).filter(Boolean)
    : [];

  const settings = root.settings && typeof root.settings === 'object'
    ? { ...DEFAULT_SETTINGS, ...root.settings }
    : null;

  return {
    app: parsed.app || 'BoldUp Cifras',
    version: parsed.version || '0.1.0',
    schemaVersion: Number(parsed.schemaVersion) || 1,
    exportedAt: parsed.exportedAt || null,
    songs,
    repertoires,
    trash,
    history,
    rhythms,
    settings
  };
}

/**
 * Mescla dados de backup com os dados atuais sem duplicar IDs.
 */
export function mergeBackupData(currentData, backupData) {
  const current = migrateAppData(currentData);

  const songMap = new Map(current.songs.map((s) => [s.id, s]));
  for (const song of (backupData.songs || [])) {
    songMap.set(song.id, normalizeSong(song));
  }

  const allSongIds = new Set(songMap.keys());
  const repMap = new Map(current.repertoires.map((r) => [r.id, r]));
  for (const rep of (backupData.repertoires || [])) {
    repMap.set(rep.id, normalizeRepertoire(rep, allSongIds));
  }

  const trashMap = new Map(current.trash.map((t) => [t.song.id, t]));
  for (const t of (backupData.trash || [])) {
    if (t?.song?.id && !allSongIds.has(t.song.id)) {
      trashMap.set(t.song.id, normalizeTrashEntry(t));
    }
  }

  const historyMap = new Map();
  for (const h of [...(current.history || []), ...(backupData.history || [])]) {
    if (!h?.songId) continue;
    const existing = historyMap.get(h.songId);
    if (!existing || new Date(h.playedAt) > new Date(existing.playedAt)) {
      historyMap.set(h.songId, normalizeHistoryEntry(h));
    }
  }
  const mergedHistory = Array.from(historyMap.values())
    .sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt))
    .slice(0, MAX_HISTORY_ITEMS);

  const rhythmMap = new Map(current.rhythms.map((r) => [r.id, r]));
  for (const r of (backupData.rhythms || [])) {
    const norm = normalizeRhythm(r);
    if (norm) rhythmMap.set(norm.id, norm);
  }

  return {
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    songs: Array.from(songMap.values()),
    repertoires: Array.from(repMap.values()),
    trash: Array.from(trashMap.values()),
    history: mergedHistory,
    rhythms: Array.from(rhythmMap.values()),
    settings: backupData.settings
      ? { ...current.settings, ...backupData.settings }
      : current.settings
  };
}

/**
 * Gera um identificador único simples e compatível offline.
 */
export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
