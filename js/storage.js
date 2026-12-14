/**
 * BoldUp Cifras V0.1.0 — Armazenamento Local Persistente (IndexedDB + Fallback)
 * Garante funcionamento 100% offline e backup/restauração completos em JSON.
 */

import { INITIAL_SONGS, INITIAL_REPERTOIRES } from './seed.js';

export const APP_VERSION = '0.1.0';
const DB_NAME = 'boldup_cifras_db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'app_data';
const LS_FALLBACK_KEY = 'boldup_cifras_state_v010';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  fontSize: 16,
  scrollSpeed: 1.5,
  accidentalMode: 'auto',
  showChordStrip: true
};

let memoryFallback = null;

function createInitialData() {
  return {
    version: APP_VERSION,
    songs: structuredClone(INITIAL_SONGS),
    repertoires: structuredClone(INITIAL_REPERTOIRES),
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
 * Carrega o estado completo do IndexedDB (ou fallback).
 * Popula os dados iniciais originais/domínio público na primeira abertura.
 */
export async function loadAppData() {
  let saved = null;
  try {
    saved = await idbGet(STATE_KEY);
  } catch {
    saved = readLocalStorageFallback() || memoryFallback;
  }

  if (!saved || !Array.isArray(saved.songs)) {
    const initial = createInitialData();
    await saveAppData(initial);
    return initial;
  }

  return {
    version: APP_VERSION,
    songs: saved.songs,
    repertoires: Array.isArray(saved.repertoires) ? saved.repertoires : [],
    settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) }
  };
}

/**
 * Salva o estado completo de forma persistente.
 */
export async function saveAppData(data) {
  const payload = {
    version: APP_VERSION,
    songs: Array.isArray(data.songs) ? data.songs : [],
    repertoires: Array.isArray(data.repertoires) ? data.repertoires : [],
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }
  };

  memoryFallback = payload;
  writeLocalStorageFallback(payload);

  try {
    await idbSet(STATE_KEY, payload);
  } catch {
    // Fallback já persistido em localStorage/memória
  }
  return payload;
}

/**
 * Gera objeto estruturado de backup completo em JSON.
 */
export function buildBackupPayload(data) {
  return {
    app: 'BoldUp Cifras',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      songs: data.songs || [],
      repertoires: data.repertoires || [],
      settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }
    }
  };
}

/**
 * Valida e normaliza um JSON de backup antes da restauração.
 */
export function parseBackupJSON(jsonString) {
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Arquivo JSON inválido ou corrompido.');
  }

  const root = parsed && parsed.data ? parsed.data : parsed;
  if (!root || !Array.isArray(root.songs)) {
    throw new Error('Formato de backup não reconhecido (lista de músicas ausente).');
  }

  const songs = root.songs
    .filter((s) => s && typeof s.title === 'string' && typeof s.content === 'string')
    .map((s) => ({
      id: String(s.id || generateId('song')),
      title: s.title.trim() || 'Sem título',
      artist: String(s.artist || 'Artista desconhecido').trim(),
      genre: String(s.genre || 'Geral').trim(),
      key: String(s.key || 'C').trim(),
      content: String(s.content || ''),
      favorite: Boolean(s.favorite),
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: s.updatedAt || new Date().toISOString()
    }));

  const validSongIds = new Set(songs.map((s) => s.id));
  const repertoires = Array.isArray(root.repertoires)
    ? root.repertoires
        .filter((r) => r && typeof r.name === 'string')
        .map((r) => ({
          id: String(r.id || generateId('rep')),
          name: r.name.trim() || 'Repertório',
          description: String(r.description || '').trim(),
          songIds: Array.isArray(r.songIds)
            ? r.songIds.map(String).filter((id) => validSongIds.has(id))
            : [],
          createdAt: r.createdAt || new Date().toISOString(),
          updatedAt: r.updatedAt || new Date().toISOString()
        }))
    : [];

  const settings = root.settings
    ? { ...DEFAULT_SETTINGS, ...root.settings }
    : null;

  return {
    app: parsed.app || 'BoldUp Cifras',
    version: parsed.version || APP_VERSION,
    exportedAt: parsed.exportedAt || null,
    songs,
    repertoires,
    settings
  };
}

/**
 * Mescla dados de backup com os dados atuais sem duplicar IDs.
 */
export function mergeBackupData(currentData, backupData) {
  const songMap = new Map(currentData.songs.map((s) => [s.id, s]));
  for (const song of backupData.songs) {
    songMap.set(song.id, song);
  }

  const allSongIds = new Set(songMap.keys());
  const repMap = new Map(currentData.repertoires.map((r) => [r.id, r]));
  for (const rep of backupData.repertoires) {
    repMap.set(rep.id, {
      ...rep,
      songIds: rep.songIds.filter((id) => allSongIds.has(id))
    });
  }

  return {
    version: APP_VERSION,
    songs: Array.from(songMap.values()),
    repertoires: Array.from(repMap.values()),
    settings: backupData.settings
      ? { ...currentData.settings, ...backupData.settings }
      : currentData.settings
  };
}

/**
 * Gera um identificador único simples e compatível offline.
 */
export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
