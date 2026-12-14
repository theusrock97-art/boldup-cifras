/**
 * BoldUp Cifras V0.2.0 — Aplicação Principal (Mobile-First Offline PWA)
 * Evolução incremental, retrocompatível e modular sobre V0.1.0.
 */

import {
  ALL_KEYS,
  KEY_PICKER_MAJOR,
  KEY_PICKER_MINOR,
  isChordLine,
  isChordToken,
  isSectionLine,
  isTabLine,
  parseSectionWithChordsLine,
  transposeContent,
  computeCapoState,
  getSemitoneDiff,
  extractUniqueChords,
  detectKeyFromContent,
  isChordProFormat,
  parseChordPro,
  smartImportCifra,
  findDuplicateSongs,
  keysAreEquivalent,
  transformContentForViewMode,
  stripChordWrappers
} from './music.js';

import {
  lookupChordForTuning,
  renderChordSVG
} from './chords.js';

import {
  APP_VERSION,
  SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  loadAppData,
  saveAppData,
  normalizeSong,
  moveSongToTrash,
  restoreSongFromTrash,
  permanentlyDeleteFromTrash,
  emptyTrash,
  recordSongHistory,
  clearSongHistory,
  formatBackupFilename,
  buildBackupPayload,
  parseBackupJSON,
  mergeBackupData,
  generateId
} from './storage.js';

import {
  TUNING_PRESETS,
  getTuningPreset,
  ChromaticTuner,
  TapTempoTracker,
  PrecisionMetronome
} from './audio.js';

import {
  cycleRhythmStep,
  defaultBeatsForTimeSignature,
  defaultStepCountForTimeSignature,
  renderRhythmStripHTML
} from './rhythms.js';

import {
  DEFAULT_PDF_OPTIONS,
  sanitizeFilename,
  sanitizeExternalUrl,
  buildBoldUpPdfHtml,
  triggerLocalPdfPrint,
  buildPlainTextShare,
  buildChordProShare,
  downloadTextFile,
  shareContent
} from './export.js';

import { renderToolsView, renderMetronomePanel } from './tools-ui.js';
import { INITIAL_SONGS, INITIAL_REPERTOIRES } from './seed.js';
import { ICONS } from './icons.js';

// ============================================================================
// Instâncias Locais de Áudio (Afinador e Metrônomo)
// ============================================================================
const tuner = new ChromaticTuner();
const metronome = new PrecisionMetronome();
const tapTempo = new TapTempoTracker();

// ============================================================================
// Estado da Aplicação
// ============================================================================
const state = {
  data: {
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    songs: [],
    repertoires: [],
    trash: [],
    history: [],
    rhythms: [],
    settings: { ...DEFAULT_SETTINGS }
  },
  // Navegação
  activeTab: 'songs', // 'songs' | 'repertoires' | 'tools' | 'settings'
  activeTool: 'tuner', // 'tuner' | 'metronome' | 'chords' | 'scales' | 'fields' | 'rhythms'
  activeSongId: null,
  activeSetlistId: null,

  // Filtros Biblioteca
  songSearch: '',
  songFilter: 'all', // 'all' | 'favorites' | 'recent' | genre:<name>
  songSort: 'title', // 'title' | 'artist' | 'recent' | 'key'
  keyFilterOpen: false,
  keyFilterValue: '', // '' ou ex: 'G', 'Am'
  keyFilterQuality: 'all', // 'all' | 'major' | 'minor'
  keyFilterSource: 'preferred', // 'preferred' | 'original'

  // Filtros Ferramentas
  chordSearch: '',
  chordCategory: 'all',
  chordTuning: 'standard',
  theoryRoot: 'C',
  theoryScaleId: 'major',
  theoryFieldId: 'major-field',

  // Estado Afinador & Metrônomo
  tunerRunning: false,
  tunerMode: 'guitar',
  tunerTuning: 'standard',
  tunerCustomNotes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  tunerLockedString: null,
  tunerReading: null,
  tunerError: '',

  metroPlaying: false,
  metroBpm: 90,
  metroTimeSig: '4/4',
  metroSubdivision: 1,
  metroCurrentBeat: 0,

  // Repertórios expandidos
  expandedRepIds: new Set(),

  // Visualizador da Música
  soundingOffset: 0,
  activeViewMode: 'full', // 'full' | 'chords' | 'lyrics'
  stageMode: false,
  stageDockVisible: true,
  isScrolling: false,
  scrollFrameId: null,
  scrollLastTs: 0,
  scrollCarry: 0,
  wakeLock: null,

  // Estado de modais / edição (para bloquear auto-reload durante edição)
  isEditingSong: false,

  // PWA & Conectividade
  deferredInstallPrompt: null,
  swRegistered: false,
  swWaitingWorker: null,
  updateAvailable: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true
};

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

// ============================================================================
// Utilitários
// ============================================================================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTimePT(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(iso);
  }
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastRoot.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 2800);
}

function applyThemeAndPrefs() {
  const s = state.data.settings;
  document.documentElement.setAttribute('data-theme', s.theme);
  document.body.setAttribute('data-theme', s.theme);
  document.documentElement.style.setProperty('--chord-font-size', `${s.fontSize}px`);
  document.documentElement.style.setProperty('--sheet-line-height', String(s.lineHeight || 1.52));
  document.documentElement.style.setProperty('--section-spacing', `${s.sectionSpacing ?? 16}px`);

  if (s.chordColor) {
    document.documentElement.style.setProperty('--user-chord-color', s.chordColor);
  } else {
    document.documentElement.style.removeProperty('--user-chord-color');
  }

  if (s.lyricColor) {
    document.documentElement.style.setProperty('--user-lyric-color', s.lyricColor);
  } else {
    document.documentElement.style.removeProperty('--user-lyric-color');
  }

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', s.theme === 'light' ? '#F6F6F7' : '#09090B');
  }
}

async function persist() {
  await saveAppData(state.data);
}

function getSongById(id) {
  return state.data.songs.find((s) => s.id === id) || null;
}

function getRepertoireById(id) {
  return state.data.repertoires.find((r) => r.id === id) || null;
}

function getRhythmById(id) {
  return (state.data.rhythms || []).find((r) => r.id === id) || null;
}

function getEffectiveScrollSpeed(song) {
  if (song && song.scrollSpeed !== null && song.scrollSpeed !== undefined) {
    return song.scrollSpeed;
  }
  return state.data.settings.scrollSpeed;
}

function getUniqueGenres() {
  const set = new Set();
  for (const s of state.data.songs) {
    if (s.genre && s.genre.trim()) set.add(s.genre.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// ============================================================================
// Ciclo de Vida do Afinador e Metrônomo (Segurança de Microfone e Áudio)
// ============================================================================
function stopTunerSafely() {
  if (state.tunerRunning || tuner.running) {
    tuner.stop();
    state.tunerRunning = false;
    state.tunerReading = null;
  }
}

function stopMetronomeSafely() {
  if (state.metroPlaying || metronome.isPlaying) {
    metronome.stop();
    state.metroPlaying = false;
    state.metroCurrentBeat = 0;
  }
}

function updateTunerLiveDOM(reading) {
  const displayEl = document.getElementById('tuner-display');
  const noteEl = document.getElementById('tuner-note');
  const freqEl = document.getElementById('tuner-freq');
  const needleEl = document.getElementById('tuner-needle');
  const statusEl = document.getElementById('tuner-status');
  if (!displayEl || !noteEl || !freqEl || !needleEl || !statusEl) return;

  let displayNote = '—';
  let displayFreq = 'Aguardando sinal';
  let cents = 0;
  let statusText = 'Toque uma corda próxima ao microfone';
  let cls = 'is-idle';

  if (reading && reading.signal && reading.pitch) {
    if (state.tunerMode === 'guitar' && reading.guitarMatch) {
      displayNote = reading.guitarMatch.string.note;
      displayFreq = `${reading.frequency.toFixed(1)} Hz (alvo ${reading.guitarMatch.string.frequency.toFixed(1)} Hz)`;
      cents = reading.guitarMatch.cents;
      if (reading.guitarMatch.status === 'in-tune') {
        statusText = 'Afinada';
        cls = 'is-tuned';
      } else if (reading.guitarMatch.status === 'low') {
        statusText = `Baixa (${reading.guitarMatch.rawCents} cents) — aperte a tarraxa`;
        cls = 'is-low';
      } else {
        statusText = `Alta (+${reading.guitarMatch.rawCents} cents) — solte a tarraxa`;
        cls = 'is-high';
      }
    } else {
      displayNote = reading.pitch.fullNote;
      displayFreq = `${reading.pitch.frequency.toFixed(1)} Hz`;
      cents = Math.max(-50, Math.min(50, reading.pitch.cents));
      if (reading.pitch.status === 'in-tune') {
        statusText = 'Nota afinada';
        cls = 'is-tuned';
      } else if (reading.pitch.status === 'low') {
        statusText = `Baixa (${reading.pitch.cents} cents)`;
        cls = 'is-low';
      } else {
        statusText = `Alta (+${reading.pitch.cents} cents)`;
        cls = 'is-high';
      }
    }
  }

  const pct = 50 + (cents / 50) * 46;
  displayEl.className = `tuner-display ${cls}`;
  noteEl.textContent = displayNote;
  freqEl.textContent = displayFreq;
  needleEl.className = `tuner-meter-needle ${cls}`;
  needleEl.style.left = `${pct.toFixed(1)}%`;
  statusEl.className = `tuner-status ${cls}`;
  statusEl.textContent = statusText;
}

function updateMetronomePulseDOM(beatInfo) {
  state.metroCurrentBeat = beatInfo.beat;
  document.querySelectorAll('[data-metro-beat]').forEach((el) => {
    const b = Number(el.dataset.metroBeat);
    el.classList.toggle('is-active', b === beatInfo.beat && beatInfo.isMainBeat);
  });
}

async function toggleTuner() {
  if (state.tunerRunning) {
    stopTunerSafely();
    render();
    showToast('Microfone liberado');
    return;
  }

  state.tunerError = '';
  tuner.configure({
    a4Ref: state.data.settings.tunerA4 || 440,
    mode: state.tunerMode,
    tuningId: state.tunerTuning,
    customNotes: state.tunerCustomNotes,
    lockedStringIndex: state.tunerLockedString
  });

  const ok = await tuner.start({
    onReading: (reading) => {
      state.tunerReading = reading;
      updateTunerLiveDOM(reading);
    },
    onError: (msg) => {
      state.tunerRunning = false;
      state.tunerError = msg;
      render();
    }
  });

  if (ok) {
    state.tunerRunning = true;
    render();
  }
}

async function toggleMetronome() {
  if (state.metroPlaying) {
    stopMetronomeSafely();
    updateMetronomeToggleButtons();
    return;
  }

  metronome.configure({
    bpm: state.metroBpm,
    timeSignature: state.metroTimeSig,
    subdivision: state.metroSubdivision,
    accentFirst: state.data.settings.metronomeAccent !== false,
    volume: state.data.settings.metronomeVolume ?? 0.7,
    silent: Boolean(state.data.settings.metronomeSilent)
  });

  await metronome.start((beatInfo) => {
    updateMetronomePulseDOM(beatInfo);
  });
  state.metroPlaying = true;
  updateMetronomeToggleButtons();
}

function updateMetronomeToggleButtons() {
  const btn = document.getElementById('btn-metro-toggle');
  if (btn) {
    btn.className = `btn ${state.metroPlaying ? 'btn-danger' : 'btn-primary'}`;
    btn.innerHTML = `${state.metroPlaying ? ICONS.pause : ICONS.play} ${state.metroPlaying ? 'Parar' : 'Iniciar'}`;
  }
  if (!state.metroPlaying) {
    document.querySelectorAll('[data-metro-beat]').forEach((el) => el.classList.remove('is-active'));
  }
}

// ============================================================================
// Rolagem Automática & Wake Lock
// ============================================================================
function stopAutoScroll() {
  state.isScrolling = false;
  if (state.scrollFrameId) {
    cancelAnimationFrame(state.scrollFrameId);
    state.scrollFrameId = null;
  }
  state.scrollLastTs = 0;
  state.scrollCarry = 0;
  updateScrollPlayButtons();
}

function startAutoScroll() {
  if (state.isScrolling) return;
  state.isScrolling = true;
  state.scrollLastTs = 0;
  state.scrollCarry = 0;
  updateScrollPlayButtons();

  const step = (ts) => {
    if (!state.isScrolling) return;
    if (!state.scrollLastTs) state.scrollLastTs = ts;
    const dt = Math.min(100, ts - state.scrollLastTs) / 1000;
    state.scrollLastTs = ts;

    const song = getSongById(state.activeSongId);
    const speed = getEffectiveScrollSpeed(song);
    const pxPerSec = speed * 26;
    state.scrollCarry += pxPerSec * dt;

    if (state.scrollCarry >= 1) {
      const move = Math.floor(state.scrollCarry);
      state.scrollCarry -= move;
      const before = window.scrollY;
      window.scrollBy(0, move);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY >= maxScroll - 2 || (window.scrollY === before && maxScroll > 0 && window.scrollY > 0)) {
        stopAutoScroll();
        return;
      }
    }

    state.scrollFrameId = requestAnimationFrame(step);
  };

  state.scrollFrameId = requestAnimationFrame(step);
}

function toggleAutoScroll() {
  if (state.isScrolling) stopAutoScroll();
  else startAutoScroll();
}

function updateScrollPlayButtons() {
  document.querySelectorAll('[data-action="toggle-scroll"]').forEach((btn) => {
    btn.innerHTML = state.isScrolling ? ICONS.pause : ICONS.play;
    btn.classList.toggle('is-accent', state.isScrolling);
    btn.setAttribute('aria-label', state.isScrolling ? 'Pausar rolagem' : 'Iniciar rolagem automática');
  });
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !state.wakeLock) {
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => { state.wakeLock = null; });
    }
  } catch {
    // Dispositivo sem suporte a Wake Lock
  }
}

async function releaseWakeLock() {
  try {
    if (state.wakeLock) {
      await state.wakeLock.release();
      state.wakeLock = null;
    }
  } catch {
    state.wakeLock = null;
  }
}

// ============================================================================
// Renderização da Cifra (Acordes, Intro inline, Tablaturas, Modos de Visão)
// ============================================================================
function renderChordTokensHTML(chordSegment) {
  const parts = String(chordSegment || '').split(/(\s+)/);
  return parts
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return escapeHtml(part);
      if (isChordToken(part)) {
        const { core: clean } = stripChordWrappers(part);
        return `<span class="inline-chord" data-chord="${escapeHtml(clean)}" role="button" tabindex="0" title="Ver diagrama de ${escapeHtml(clean)}">${escapeHtml(part)}</span>`;
      }
      return escapeHtml(part);
    })
    .join('');
}

function renderChordSheetHTML(content, viewMode = 'full') {
  const visibleContent = transformContentForViewMode(content, viewMode, { includeTabs: true });
  const lines = String(visibleContent || '').split(/\r?\n/);
  const out = [];

  for (const line of lines) {
    if (!line.trim()) {
      out.push('<div class="sheet-line sheet-line-blank"></div>');
      continue;
    }

    if (isTabLine(line)) {
      out.push(`<div class="sheet-line sheet-line-tab">${escapeHtml(line)}</div>`);
      continue;
    }

    const mixed = parseSectionWithChordsLine(line);
    if (mixed) {
      out.push(
        `<div class="sheet-line sheet-line-mixed"><span class="sheet-line-section">${escapeHtml(mixed.label)}</span><span class="mixed-chords-inline">${renderChordTokensHTML(mixed.chordsPart.trim())}</span></div>`
      );
      continue;
    }

    if (isSectionLine(line)) {
      const cleanSection = line.trim().replace(/^\[|\]$/g, '').replace(/:$/, '');
      out.push(`<div class="sheet-line sheet-line-section-wrap"><span class="sheet-line-section">${escapeHtml(cleanSection)}</span></div>`);
      continue;
    }

    if (isChordLine(line)) {
      out.push(`<div class="sheet-line sheet-line-chord">${renderChordTokensHTML(line)}</div>`);
      continue;
    }

    out.push(`<div class="sheet-line sheet-line-lyric">${escapeHtml(line)}</div>`);
  }

  return out.join('');
}

// ============================================================================
// Navegação de Músicas & Modo Apresentação
// ============================================================================
async function openSong(songId, setlistId = null) {
  const song = getSongById(songId);
  if (!song) return;

  stopAutoScroll();
  stopTunerSafely();
  state.activeSongId = songId;
  state.activeSetlistId = setlistId;
  state.activeViewMode = song.viewMode || 'full';
  state.soundingOffset = song.preferredKey ? getSemitoneDiff(song.key || 'C', song.preferredKey) : 0;
  state.stageMode = false;
  state.stageDockVisible = true;
  document.body.classList.remove('stage-mode');
  releaseWakeLock();

  // Registra histórico local de execução
  state.data = recordSongHistory(state.data, song);
  await persist();

  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeSong() {
  stopAutoScroll();
  stopMetronomeSafely();
  state.activeSongId = null;
  state.activeSetlistId = null;
  state.stageMode = false;
  document.body.classList.remove('stage-mode');
  releaseWakeLock();
  render();
}

function enterStageMode() {
  state.stageMode = true;
  state.stageDockVisible = true;
  document.body.classList.add('stage-mode');
  requestWakeLock();
  render();
}

function exitStageMode() {
  stopAutoScroll();
  state.stageMode = false;
  document.body.classList.remove('stage-mode');
  releaseWakeLock();
  render();
}

// ============================================================================
// Biblioteca de Músicas (Busca + Filtros de Tonalidade + Histórico Recente)
// ============================================================================
function getFilteredSongs() {
  const q = state.songSearch.trim().toLowerCase();

  // Modo Recentes (Histórico)
  if (state.songFilter === 'recent') {
    const historyIds = (state.data.history || []).map((h) => h.songId);
    const list = historyIds.map((id) => getSongById(id)).filter(Boolean);
    return list.filter((s) => matchesSearchAndKeyFilters(s, q));
  }

  let list = [...state.data.songs];
  if (state.songFilter === 'favorites') {
    list = list.filter((s) => s.favorite);
  } else if (state.songFilter.startsWith('genre:')) {
    const genre = state.songFilter.slice(6);
    list = list.filter((s) => (s.genre || '').trim() === genre);
  }

  list = list.filter((s) => matchesSearchAndKeyFilters(s, q));

  list.sort((a, b) => {
    if (state.songSort === 'artist') {
      return (a.artist || '').localeCompare(b.artist || '', 'pt-BR') || (a.title || '').localeCompare(b.title || '', 'pt-BR');
    }
    if (state.songSort === 'recent') {
      return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    }
    if (state.songSort === 'key') {
      const ka = a.preferredKey || a.key || '';
      const kb = b.preferredKey || b.key || '';
      return ka.localeCompare(kb, 'pt-BR');
    }
    return (a.title || '').localeCompare(b.title || '', 'pt-BR');
  });

  return list;
}

function matchesSearchAndKeyFilters(song, q) {
  if (q) {
    const hay = `${song.title || ''} ${song.artist || ''} ${song.composer || ''} ${song.genre || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }

  const targetKey = state.keyFilterSource === 'original'
    ? (song.key || 'C')
    : (song.preferredKey || song.key || 'C');

  const isMinor = targetKey.endsWith('m');
  if (state.keyFilterQuality === 'major' && isMinor) return false;
  if (state.keyFilterQuality === 'minor' && !isMinor) return false;

  if (state.keyFilterValue && !keysAreEquivalent(targetKey, state.keyFilterValue)) {
    return false;
  }

  return true;
}

function renderSongsListMarkup() {
  const songs = getFilteredSongs();

  if (!songs.length) {
    const hasFilter = state.songSearch.trim() || state.songFilter !== 'all' || state.keyFilterValue || state.keyFilterQuality !== 'all';
    if (state.songFilter === 'recent' && !(state.data.history || []).length) {
      return `
        <div class="empty-state">
          <div class="empty-icon">${ICONS.history}</div>
          <h3>Nenhuma música tocada recentemente</h3>
          <p>Ao abrir uma cifra, ela aparecerá aqui automaticamente para acesso rápido.</p>
        </div>
      `;
    }
    return `
      <div class="empty-state">
        <div class="empty-icon">${ICONS.music}</div>
        <h3>${hasFilter ? 'Nenhuma música encontrada' : 'Sua biblioteca está vazia'}</h3>
        <p>${hasFilter ? 'Tente outro termo de busca ou limpe os filtros de gênero e tonalidade.' : 'Cadastre sua primeira cifra ou importe no formato Texto ou ChordPro.'}</p>
        ${hasFilter
          ? `<button class="btn btn-secondary btn-sm" data-action="clear-song-filters">Limpar filtros</button>`
          : `<button class="btn btn-primary btn-sm" data-action="open-new-song">${ICONS.plus} Adicionar cifra</button>`
        }
      </div>
    `;
  }

  const historyMap = new Map((state.data.history || []).map((h) => [h.songId, h.playedAt]));

  return `
    <div class="song-list">
      ${songs.map((song) => {
        const displayKey = song.preferredKey || song.key || 'C';
        const playedAt = historyMap.get(song.id);
        return `
          <article class="song-card" data-action="open-song" data-id="${escapeHtml(song.id)}" role="button" tabindex="0">
            <div class="song-key-badge" aria-label="Tom ${escapeHtml(displayKey)}">${escapeHtml(displayKey)}</div>
            <div class="song-card-body">
              <h2 class="song-card-title">${escapeHtml(song.title)}</h2>
              <div class="song-card-meta">
                <span class="song-card-artist">${escapeHtml(song.artist || 'Artista desconhecido')}</span>
                ${song.genre ? `<span class="meta-dot">•</span><span class="genre-tag">${escapeHtml(song.genre)}</span>` : ''}
              </div>
              ${(song.capo > 0 || song.bpm || song.preferredKey || (state.songFilter === 'recent' && playedAt)) ? `
                <div class="song-badges-inline">
                  ${song.preferredKey && song.preferredKey !== song.key ? `<span class="mini-badge is-accent">Orig. ${escapeHtml(song.key)}</span>` : ''}
                  ${song.capo > 0 ? `<span class="mini-badge">Capo ${song.capo}ª</span>` : ''}
                  ${song.bpm ? `<span class="mini-badge">${song.bpm} BPM</span>` : ''}
                  ${state.songFilter === 'recent' && playedAt ? `<span class="mini-badge">${escapeHtml(formatDateTimePT(playedAt))}</span>` : ''}
                </div>
              ` : ''}
            </div>
            <div class="song-card-actions">
              <button
                class="fav-btn ${song.favorite ? 'is-fav' : ''}"
                data-action="toggle-favorite"
                data-id="${escapeHtml(song.id)}"
                aria-label="${song.favorite ? 'Remover dos favoritos' : 'Marcar como favorita'}"
              >
                ${song.favorite ? ICONS.heartFill : ICONS.heart}
              </button>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function renderLibraryView() {
  const genres = getUniqueGenres();
  const favCount = state.data.songs.filter((s) => s.favorite).length;
  const recentCount = (state.data.history || []).filter((h) => Boolean(getSongById(h.songId))).length;
  const totalFiltered = getFilteredSongs().length;
  const hasKeyFilter = Boolean(state.keyFilterValue || state.keyFilterQuality !== 'all');
  const keyOptions = state.keyFilterQuality === 'minor'
    ? KEY_PICKER_MINOR
    : state.keyFilterQuality === 'major'
      ? KEY_PICKER_MAJOR
      : [...KEY_PICKER_MAJOR, ...KEY_PICKER_MINOR];

  return `
    <section aria-label="Biblioteca de músicas">
      <div class="search-box">
        ${ICONS.search}
        <input
          id="song-search-input"
          class="search-input"
          type="search"
          placeholder="Buscar por música, artista ou compositor..."
          value="${escapeHtml(state.songSearch)}"
          autocomplete="off"
        />
        ${state.songSearch ? `<button class="search-clear" id="clear-song-search" aria-label="Limpar busca">${ICONS.x}</button>` : ''}
      </div>

      <div class="chip-strip" role="tablist" aria-label="Filtros de músicas">
        <button class="chip ${state.songFilter === 'all' ? 'is-active' : ''}" data-song-filter="all">
          Todas (${state.data.songs.length})
        </button>
        <button class="chip ${state.songFilter === 'favorites' ? 'is-active' : ''}" data-song-filter="favorites">
          Favoritas (${favCount})
        </button>
        <button class="chip ${state.songFilter === 'recent' ? 'is-active' : ''}" data-song-filter="recent">
          Recentes (${recentCount})
        </button>
        <button class="chip ${state.keyFilterOpen || hasKeyFilter ? 'is-active' : ''}" id="btn-toggle-key-filter" data-action="toggle-key-filter">
          Tom${state.keyFilterValue ? `: ${escapeHtml(state.keyFilterValue)}` : state.keyFilterQuality !== 'all' ? ` (${state.keyFilterQuality === 'major' ? 'Maiores' : 'Menores'})` : ''}
        </button>
        ${genres.map((g) => `
          <button class="chip ${state.songFilter === `genre:${g}` ? 'is-active' : ''}" data-song-filter="genre:${escapeHtml(g)}">
            ${escapeHtml(g)}
          </button>
        `).join('')}
      </div>

      ${state.keyFilterOpen ? `
        <div class="key-filter-panel" aria-label="Filtros por tonalidade">
          <div class="key-filter-head">
            <div class="segmented">
              <button class="${state.keyFilterQuality === 'all' ? 'is-active' : ''}" data-key-quality="all">Todos</button>
              <button class="${state.keyFilterQuality === 'major' ? 'is-active' : ''}" data-key-quality="major">Maiores</button>
              <button class="${state.keyFilterQuality === 'minor' ? 'is-active' : ''}" data-key-quality="minor">Menores</button>
            </div>
            <div class="segmented">
              <button class="${state.keyFilterSource === 'preferred' ? 'is-active' : ''}" data-key-source="preferred">Tom preferido</button>
              <button class="${state.keyFilterSource === 'original' ? 'is-active' : ''}" data-key-source="original">Tom original</button>
            </div>
          </div>
          <div class="key-filter-pills">
            <button class="key-pill ${!state.keyFilterValue ? 'is-active' : ''}" data-key-filter="">Qualquer</button>
            ${keyOptions.map((k) => `
              <button class="key-pill ${keysAreEquivalent(state.keyFilterValue, k) ? 'is-active' : ''}" data-key-filter="${escapeHtml(k)}">${escapeHtml(k)}</button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="section-meta">
        <span class="section-label" id="songs-count-label">${totalFiltered} ${totalFiltered === 1 ? 'música' : 'músicas'}</span>
        <div style="display:flex; align-items:center; gap:8px;">
          ${state.songFilter === 'recent' && recentCount > 0 ? `
            <button class="btn btn-ghost btn-sm" style="color:var(--accent-chord);" data-action="clear-history">Limpar histórico</button>
          ` : ''}
          <select id="song-sort-select" class="sort-select" aria-label="Ordenar músicas">
            <option value="title" ${state.songSort === 'title' ? 'selected' : ''}>Ordenar: Título A-Z</option>
            <option value="artist" ${state.songSort === 'artist' ? 'selected' : ''}>Ordenar: Artista</option>
            <option value="key" ${state.songSort === 'key' ? 'selected' : ''}>Ordenar: Tom</option>
            <option value="recent" ${state.songSort === 'recent' ? 'selected' : ''}>Ordenar: Recentes</option>
          </select>
        </div>
      </div>

      <div id="song-list-region">
        ${renderSongsListMarkup()}
      </div>
    </section>

    <button class="fab" id="fab-new-song" data-action="open-new-song" aria-label="Nova cifra">
      ${ICONS.plus}
      <span>Nova Cifra</span>
    </button>
  `;
}

// ============================================================================
// Repertórios (100% preservado da V0.1.0)
// ============================================================================
function renderRepertoiresView() {
  const reps = state.data.repertoires;

  return `
    <section aria-label="Repertórios e listas personalizadas">
      <div class="section-meta" style="margin-bottom: 14px;">
        <span class="section-label">${reps.length} ${reps.length === 1 ? 'repertório' : 'repertórios'}</span>
        <button class="btn btn-primary btn-sm" id="btn-new-repertoire" data-action="open-new-repertoire">
          ${ICONS.plus} Novo Repertório
        </button>
      </div>

      ${!reps.length ? `
        <div class="empty-state">
          <div class="empty-icon">${ICONS.list}</div>
          <h3>Nenhum repertório criado</h3>
          <p>Monte listas personalizadas para ensaios, cultos ou apresentações e navegue entre músicas rapidamente.</p>
          <button class="btn btn-primary btn-sm" data-action="open-new-repertoire">${ICONS.plus} Criar repertório</button>
        </div>
      ` : reps.map((rep) => {
        const repSongs = rep.songIds.map((id) => getSongById(id)).filter(Boolean);
        const expanded = state.expandedRepIds.has(rep.id) || reps.length <= 3;

        return `
          <article class="rep-card" data-rep-id="${escapeHtml(rep.id)}">
            <div class="rep-card-head" data-action="toggle-rep" data-id="${escapeHtml(rep.id)}">
              <div>
                <h2 class="rep-title">${escapeHtml(rep.name)}</h2>
                ${rep.description ? `<p class="rep-desc">${escapeHtml(rep.description)}</p>` : ''}
              </div>
              <span class="rep-count">${repSongs.length} ${repSongs.length === 1 ? 'música' : 'músicas'}</span>
            </div>

            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
              ${repSongs.length ? `
                <button class="btn btn-primary btn-sm" data-action="play-repertoire" data-id="${escapeHtml(rep.id)}">
                  ${ICONS.play} Tocar
                </button>
              ` : ''}
              <button class="btn btn-secondary btn-sm" data-action="manage-rep-songs" data-id="${escapeHtml(rep.id)}">
                ${ICONS.plus} Músicas
              </button>
              <button class="btn btn-ghost btn-sm" data-action="edit-repertoire" data-id="${escapeHtml(rep.id)}">
                ${ICONS.edit} Editar
              </button>
              <button class="btn btn-ghost btn-sm" style="color: var(--accent-chord);" data-action="delete-repertoire" data-id="${escapeHtml(rep.id)}">
                ${ICONS.trash}
              </button>
            </div>

            ${expanded && repSongs.length ? `
              <div class="rep-songs-list">
                ${repSongs.map((s, idx) => `
                  <div class="rep-song-row">
                    <span class="rep-song-num">${idx + 1}</span>
                    <div class="rep-song-info" data-action="open-song-in-rep" data-song-id="${escapeHtml(s.id)}" data-rep-id="${escapeHtml(rep.id)}">
                      <div class="rep-song-name">${escapeHtml(s.title)}</div>
                      <div class="rep-song-sub">${escapeHtml(s.artist)} • <strong style="color:var(--accent-chord); font-family:var(--font-mono);">${escapeHtml(s.preferredKey || s.key)}</strong>${s.capo > 0 ? ` • Capo ${s.capo}ª` : ''}</div>
                    </div>
                    <div class="rep-reorder-btns">
                      <button class="icon-btn" style="width:32px;height:32px;" data-action="move-rep-song" data-rep-id="${escapeHtml(rep.id)}" data-index="${idx}" data-dir="-1" ${idx === 0 ? 'disabled style="opacity:0.25;width:32px;height:32px;"' : ''} aria-label="Mover para cima">${ICONS.chevUp}</button>
                      <button class="icon-btn" style="width:32px;height:32px;" data-action="move-rep-song" data-rep-id="${escapeHtml(rep.id)}" data-index="${idx}" data-dir="1" ${idx === repSongs.length - 1 ? 'disabled style="opacity:0.25;width:32px;height:32px;"' : ''} aria-label="Mover para baixo">${ICONS.chevDown}</button>
                      <button class="icon-btn" style="width:32px;height:32px;" data-action="remove-rep-song" data-rep-id="${escapeHtml(rep.id)}" data-song-id="${escapeHtml(s.id)}" aria-label="Remover do repertório">${ICONS.x}</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    </section>
  `;
}

// ============================================================================
// Ajustes (Personalização Visual + Lixeira + Histórico + Backup + PWA)
// ============================================================================
const CHORD_COLOR_PRESETS = [
  { label: 'Vermelho BoldUp', value: '', preview: '#FF3B4D' },
  { label: 'Âmbar Palco', value: '#F59E0B', preview: '#F59E0B' },
  { label: 'Azul Ciano', value: '#38BDF8', preview: '#38BDF8' },
  { label: 'Verde Esmeralda', value: '#22C55E', preview: '#22C55E' },
  { label: 'Branco/Preto', value: '#E4E4E7', preview: '#E4E4E7' }
];

const LYRIC_COLOR_PRESETS = [
  { label: 'Padrão do tema', value: '', preview: '#FAFAFA' },
  { label: 'Cinza suave', value: '#D4D4D8', preview: '#D4D4D8' },
  { label: 'Marfim', value: '#FEF3C7', preview: '#FEF3C7' },
  { label: 'Grafite (Claro)', value: '#18181B', preview: '#18181B' }
];

function renderSettingsView() {
  const s = state.data.settings;
  const trash = state.data.trash || [];
  const historyCount = (state.data.history || []).length;
  const isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;

  return `
    <section aria-label="Ajustes, personalização, lixeira e backup">
      <div class="settings-group-title">Aparência & Personalização Visual</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Tema do aplicativo</div>
            <div class="setting-desc">Modo escuro otimizado para palco ou modo claro</div>
          </div>
          <div class="segmented">
            <button class="${s.theme === 'dark' ? 'is-active' : ''}" data-setting-theme="dark">Escuro</button>
            <button class="${s.theme === 'light' ? 'is-active' : ''}" data-setting-theme="light">Claro</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Cor dos acordes</div>
            <div class="setting-desc">Contraste preservado com alinhamento monoespaçado</div>
          </div>
          <div class="color-swatches">
            ${CHORD_COLOR_PRESETS.map((c) => `
              <button class="color-swatch ${s.chordColor === c.value ? 'is-active' : ''}" style="background:${c.preview};" data-setting-chord-color="${c.value}" title="${c.label}" aria-label="${c.label}"></button>
            `).join('')}
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Cor da letra</div>
            <div class="setting-desc">Personalize o tom da letra na cifra</div>
          </div>
          <div class="color-swatches">
            ${LYRIC_COLOR_PRESETS.map((c) => `
              <button class="color-swatch ${s.lyricColor === c.value ? 'is-active' : ''}" style="background:${c.preview};" data-setting-lyric-color="${c.value}" title="${c.label}" aria-label="${c.label}"></button>
            `).join('')}
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Tamanho padrão da fonte</div>
            <div class="setting-desc">Aplicado na leitura das cifras (${s.fontSize}px)</div>
          </div>
          <div class="control-group">
            <button class="ctrl-btn" data-action="font-dec" aria-label="Diminuir fonte">A-</button>
            <span class="ctrl-readout is-neutral">${s.fontSize}</span>
            <button class="ctrl-btn" data-action="font-inc" aria-label="Aumentar fonte">A+</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Espaçamento entre linhas</div>
            <div class="setting-desc">Altura da linha (${Number(s.lineHeight || 1.52).toFixed(2)})</div>
          </div>
          <div class="control-group">
            <button class="ctrl-btn" data-action="lineheight-dec">−</button>
            <span class="ctrl-readout is-neutral">${Number(s.lineHeight || 1.52).toFixed(2)}</span>
            <button class="ctrl-btn" data-action="lineheight-inc">+</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Espaçamento entre seções</div>
            <div class="setting-desc">Margem acima de [Verso], [Refrão], [Ponte] (${s.sectionSpacing ?? 16}px)</div>
          </div>
          <div class="control-group">
            <button class="ctrl-btn" data-action="secspace-dec">−</button>
            <span class="ctrl-readout is-neutral">${s.sectionSpacing ?? 16}</span>
            <button class="ctrl-btn" data-action="secspace-inc">+</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Notação de acidentes</div>
            <div class="setting-desc">Preferência ao transpor cifras</div>
          </div>
          <div class="segmented">
            <button class="${s.accidentalMode === 'auto' ? 'is-active' : ''}" data-setting-acc="auto">Auto</button>
            <button class="${s.accidentalMode === 'sharp' ? 'is-active' : ''}" data-setting-acc="sharp">#</button>
            <button class="${s.accidentalMode === 'flat' ? 'is-active' : ''}" data-setting-acc="flat">b</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Barra de acordes da música</div>
            <div class="setting-desc">Exibir resumo clicável de acordes no topo da cifra</div>
          </div>
          <div class="segmented">
            <button class="${s.showChordStrip ? 'is-active' : ''}" data-setting-strip="true">Sim</button>
            <button class="${!s.showChordStrip ? 'is-active' : ''}" data-setting-strip="false">Não</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Modo apresentação — metadados</div>
            <div class="setting-desc">Exibir tom, capotraste e BPM no topo da apresentação</div>
          </div>
          <div class="segmented">
            <button class="${s.stageShowMeta !== false ? 'is-active' : ''}" data-setting-stage-meta="true">Sim</button>
            <button class="${s.stageShowMeta === false ? 'is-active' : ''}" data-setting-stage-meta="false">Não</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Modo apresentação — anotações</div>
            <div class="setting-desc">Exibir suas anotações pessoais durante a apresentação</div>
          </div>
          <div class="segmented">
            <button class="${s.stageShowNotes ? 'is-active' : ''}" data-setting-stage-notes="true">Sim</button>
            <button class="${!s.stageShowNotes ? 'is-active' : ''}" data-setting-stage-notes="false">Não</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Identidade original BoldUp</div>
            <div class="setting-desc">Restaura cores, fontes e espaçamentos originais sem apagar cifras</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-reset-visual" data-action="reset-visual-prefs">
            Restaurar padrão
          </button>
        </div>
      </div>

      <div class="settings-group-title" id="settings-trash-section">Lixeira (${trash.length})</div>
      <div class="settings-group">
        ${!trash.length ? `
          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-title">A lixeira está vazia</div>
              <div class="setting-desc">Cifras excluídas ficam guardadas aqui até você restaurá-las ou excluí-las permanentemente.</div>
            </div>
          </div>
        ` : `
          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-title">${trash.length} ${trash.length === 1 ? 'cifra na lixeira' : 'cifras na lixeira'}</div>
              <div class="setting-desc">Nenhuma exclusão permanente automática é executada.</div>
            </div>
            <button class="btn btn-danger btn-sm" id="btn-empty-trash" data-action="empty-trash">
              ${ICONS.trash} Esvaziar lixeira
            </button>
          </div>
          ${trash.map((entry) => `
            <div class="trash-item-row">
              <div style="min-width:0; flex:1;">
                <div class="setting-title">${escapeHtml(entry.song.title)}</div>
                <div class="setting-desc">
                  ${escapeHtml(entry.song.artist)} • Tom ${escapeHtml(entry.song.key || 'C')} • Excluída em ${escapeHtml(formatDateTimePT(entry.deletedAt))}
                  ${entry.repertoires && entry.repertoires.length ? `<br/>Repertórios vinculados: ${escapeHtml(entry.repertoires.map((r) => r.name).join(', '))}` : ''}
                </div>
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button class="btn btn-secondary btn-sm" data-action="restore-trash-song" data-id="${escapeHtml(entry.song.id)}">
                  ${ICONS.restore} Restaurar
                </button>
                <button class="btn btn-danger btn-sm" data-action="perm-delete-trash-song" data-id="${escapeHtml(entry.song.id)}" aria-label="Excluir permanentemente">
                  ${ICONS.trash}
                </button>
              </div>
            </div>
          `).join('')}
        `}
      </div>

      <div class="settings-group-title">Histórico & Backup Local (JSON)</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Histórico de músicas tocadas (${historyCount})</div>
            <div class="setting-desc">Armazenado somente neste dispositivo, sem envio externo</div>
          </div>
          <button class="btn btn-secondary btn-sm" data-action="clear-history" ${historyCount === 0 ? 'disabled style="opacity:0.45;"' : ''}>
            Limpar histórico
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Importar cifra (Texto, Web ou ChordPro)</div>
            <div class="setting-desc">Limpeza automática com prévia editável e detecção de duplicidades</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-settings-import" data-action="open-import-modal">
            ${ICONS.upload} Importar
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Exportar backup completo (JSON datado)</div>
            <div class="setting-desc">Inclui músicas (${state.data.songs.length}), favoritos, repertórios (${state.data.repertoires.length}), anotações, histórico, batidas e lixeira (${trash.length})</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-export-backup" data-action="export-backup">
            ${ICONS.download} Exportar
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Restaurar backup JSON</div>
            <div class="setting-desc">Compatível com backups da V0.1.0 e V0.2.0 (mesclar ou substituir)</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-restore-backup" data-action="open-restore-modal">
            ${ICONS.upload} Restaurar
          </button>
        </div>
      </div>

      <div class="settings-group-title">PWA & Uso Offline</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Status de rede e cache</div>
            <div class="setting-desc">${state.swRegistered ? 'Service Worker ativo • Pronto para uso offline' : 'Armazenamento local persistente ativo no dispositivo'}</div>
          </div>
          <span class="status-pill ${state.isOnline ? '' : 'is-offline'}">
            <span class="status-dot"></span>
            ${state.isOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        ${state.updateAvailable ? `
          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-title">Atualização disponível</div>
              <div class="setting-desc">Uma nova versão do aplicativo está pronta para ser aplicada com segurança</div>
            </div>
            <button class="btn btn-primary btn-sm" data-action="apply-sw-update">
              ${ICONS.refresh} Atualizar agora
            </button>
          </div>
        ` : ''}

        ${state.deferredInstallPrompt && !isStandalone ? `
          <div class="setting-row">
            <div class="setting-info">
              <div class="setting-title">Instalar no Android</div>
              <div class="setting-desc">Adicione o BoldUp Cifras à tela inicial para abrir em tela cheia</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btn-install-pwa" data-action="install-pwa">
              ${ICONS.smartphone} Instalar
            </button>
          </div>
        ` : ''}

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">BoldUp Cifras V${APP_VERSION}</div>
            <div class="setting-desc">Esquema v${SCHEMA_VERSION} • 100% gratuito • Sem anúncios • Dados locais</div>
          </div>
          <button class="btn btn-ghost btn-sm" data-action="reset-demo-data">
            Restaurar exemplos
          </button>
        </div>
      </div>
    </section>
  `;
}

// ============================================================================
// Tela da Música (Execução + Modo Culto / Apresentação)
// ============================================================================
function renderSongView() {
  const song = getSongById(state.activeSongId);
  if (!song) {
    closeSong();
    return '';
  }

  const accMode = state.data.settings.accidentalMode;
  const capoState = computeCapoState({
    originalKey: song.key || 'C',
    soundingOffset: state.soundingOffset,
    capo: song.capo || 0,
    accidentalMode: accMode
  });
  const transposedContent = transposeContent(song.content, capoState.chordRenderSteps, capoState.playedKey, accMode);
  const uniqueChords = extractUniqueChords(transposedContent);
  const sheetHtml = renderChordSheetHTML(transposedContent, state.activeViewMode);
  const songSpeed = getEffectiveScrollSpeed(song);
  const linkedRhythm = song.rhythmId ? getRhythmById(song.rhythmId) : null;
  const tuningPreset = getTuningPreset(song.tuning || 'standard', song.customTuning);

  // Contexto de repertório
  let setlistContext = null;
  if (state.activeSetlistId) {
    const rep = getRepertoireById(state.activeSetlistId);
    if (rep) {
      const validIds = rep.songIds.filter((id) => Boolean(getSongById(id)));
      const idx = validIds.indexOf(song.id);
      if (idx !== -1) {
        setlistContext = {
          rep,
          index: idx,
          total: validIds.length,
          prevId: idx > 0 ? validIds[idx - 1] : null,
          nextId: idx < validIds.length - 1 ? validIds[idx + 1] : null
        };
      }
    }
  }

  // Modo Culto / Apresentação Aprimorado
  if (state.stageMode) {
    const showMeta = state.data.settings.stageShowMeta !== false;
    const showNotes = Boolean(state.data.settings.stageShowNotes) && song.notes && song.notes.trim();

    return `
      <div class="stage-top-minimal" id="stage-surface">
        <div class="stage-head-text">
          <h1 class="stage-title">${escapeHtml(song.title)}</h1>
          ${showMeta ? `
            <div class="stage-meta">
              ${escapeHtml(song.artist || '')} • Tom <strong>${escapeHtml(capoState.soundingKey)}</strong>${capoState.capo > 0 ? ` • Capo <strong>${capoState.capo}ª</strong> (${escapeHtml(capoState.playedKey)})` : ''}${song.bpm ? ` • <strong>${song.bpm}</strong> BPM` : ''}
            </div>
          ` : ''}
        </div>
        <button class="btn btn-secondary btn-sm" id="btn-exit-stage" data-action="exit-stage" aria-label="Sair do modo apresentação">
          ${ICONS.exitStage} Sair
        </button>
      </div>

      ${showNotes ? `<div class="stage-notes-banner">${escapeHtml(song.notes.trim())}</div>` : ''}

      <div class="chord-sheet-wrap" id="stage-sheet-tap" style="padding-bottom: 120px;">
        <div class="chord-sheet">${sheetHtml}</div>
      </div>

      <div class="stage-dock ${state.stageDockVisible ? '' : 'is-hidden'}" id="stage-dock" role="toolbar" aria-label="Controles do modo apresentação">
        ${setlistContext ? `
          <button class="ctrl-btn" data-action="setlist-prev" ${!setlistContext.prevId ? 'disabled style="opacity:0.3"' : ''} aria-label="Música anterior">${ICONS.chevLeft}</button>
          <button class="ctrl-btn" data-action="setlist-next" ${!setlistContext.nextId ? 'disabled style="opacity:0.3"' : ''} aria-label="Próxima música">${ICONS.chevRight}</button>
          <div class="stage-divider"></div>
        ` : ''}

        <button class="ctrl-btn ${state.isScrolling ? 'is-accent' : ''}" data-action="toggle-scroll" aria-label="${state.isScrolling ? 'Pausar rolagem' : 'Iniciar rolagem'}">
          ${state.isScrolling ? ICONS.pause : ICONS.play}
        </button>
        <button class="ctrl-btn" data-action="speed-dec" aria-label="Diminuir velocidade">−</button>
        <span class="ctrl-readout is-neutral">${songSpeed.toFixed(1)}x</span>
        <button class="ctrl-btn" data-action="speed-inc" aria-label="Aumentar velocidade">+</button>

        <div class="stage-divider"></div>

        <button class="ctrl-btn ${state.metroPlaying ? 'is-accent' : ''}" data-action="open-song-metronome" aria-label="Metrônomo" title="Metrônomo">
          ${ICONS.metronome}
        </button>

        <div class="stage-divider"></div>

        <button class="ctrl-btn" data-action="font-dec" aria-label="Diminuir fonte">A-</button>
        <button class="ctrl-btn" data-action="font-inc" aria-label="Aumentar fonte">A+</button>
      </div>
    `;
  }

  // Modo Normal da Música (limpo, com menu contextual ⋮ para ações extras)
  return `
    <header class="song-header">
      <button class="icon-btn" id="btn-back-library" data-action="close-song" aria-label="Voltar">
        ${ICONS.back}
      </button>
      <div class="song-header-info">
        <h1 class="song-header-title">${escapeHtml(song.title)}</h1>
        <div class="song-header-sub">
          <span>${escapeHtml(song.artist || 'Artista desconhecido')}</span>
          <span>•</span>
          <span>Tom <span class="song-header-key">${escapeHtml(capoState.soundingKey)}</span>${capoState.capo > 0 ? ` • Capo ${capoState.capo}ª (${escapeHtml(capoState.playedKey)})` : ''}${song.bpm ? ` • ${song.bpm} BPM` : ''}</span>
        </div>
      </div>
      <button class="icon-btn ${song.favorite ? 'is-active' : ''}" id="btn-song-fav" data-action="toggle-favorite" data-id="${escapeHtml(song.id)}" aria-label="Favoritar">
        ${song.favorite ? ICONS.heartFill : ICONS.heart}
      </button>
      <button class="icon-btn" id="btn-song-edit" data-action="open-edit-song" data-id="${escapeHtml(song.id)}" aria-label="Editar música" title="Editar">
        ${ICONS.edit}
      </button>
      <button class="icon-btn is-active" id="btn-enter-stage" data-action="enter-stage" aria-label="Modo culto / apresentação" title="Modo apresentação">
        ${ICONS.stage}
      </button>
      <button class="icon-btn" id="btn-song-more" data-action="open-song-menu" data-id="${escapeHtml(song.id)}" aria-label="Mais ações" title="PDF, Compartilhar, Anotações, Duplicar...">
        ${ICONS.more}
      </button>
    </header>

    ${setlistContext ? `
      <div class="setlist-nav-bar">
        <button class="btn btn-ghost btn-sm" data-action="setlist-prev" ${!setlistContext.prevId ? 'disabled style="opacity:0.35"' : ''}>
          ${ICONS.chevLeft} Anterior
        </button>
        <div class="setlist-nav-label">
          <span>${setlistContext.index + 1}/${setlistContext.total}</span>
          ${escapeHtml(setlistContext.rep.name)}
        </div>
        <button class="btn btn-ghost btn-sm" data-action="setlist-next" ${!setlistContext.nextId ? 'disabled style="opacity:0.35"' : ''}>
          Próxima ${ICONS.chevRight}
        </button>
      </div>
    ` : ''}

    <div class="perf-bar" role="region" aria-label="Controles de execução">
      <div class="perf-row">
        <div class="control-group" aria-label="Transposição e Capotraste">
          <button class="ctrl-btn" id="btn-transpose-down" data-action="transpose-down" aria-label="Baixar meio tom">− ½</button>
          <button class="ctrl-readout" id="btn-key-picker" data-action="open-key-picker" title="Tom preferido e Capotraste">
            ${escapeHtml(capoState.soundingKey)}${capoState.capo > 0 ? ` · C${capoState.capo}` : ''}
          </button>
          <button class="ctrl-btn" id="btn-transpose-up" data-action="transpose-up" aria-label="Subir meio tom">+ ½</button>
        </div>

        <div class="segmented" role="group" aria-label="Modo de visualização">
          <button class="${state.activeViewMode === 'full' ? 'is-active' : ''}" data-view-mode="full">Completa</button>
          <button class="${state.activeViewMode === 'chords' ? 'is-active' : ''}" data-view-mode="chords">Acordes</button>
          <button class="${state.activeViewMode === 'lyrics' ? 'is-active' : ''}" data-view-mode="lyrics">Letra</button>
        </div>

        <div class="control-group" aria-label="Tamanho da fonte">
          <button class="ctrl-btn" id="btn-font-dec" data-action="font-dec" aria-label="Diminuir fonte">A-</button>
          <span class="ctrl-readout is-neutral" id="font-size-readout">${state.data.settings.fontSize}px</span>
          <button class="ctrl-btn" id="btn-font-inc" data-action="font-inc" aria-label="Aumentar fonte">A+</button>
        </div>
      </div>

      <div class="perf-row">
        <div class="scroll-control">
          <button class="ctrl-btn ${state.isScrolling ? 'is-accent' : ''}" style="background:${state.isScrolling ? 'var(--accent)' : 'var(--bg-surface)'}; border:1px solid var(--border-subtle);" id="btn-scroll-toggle" data-action="toggle-scroll" aria-label="${state.isScrolling ? 'Pausar rolagem' : 'Iniciar rolagem automática'}">
            ${state.isScrolling ? ICONS.pause : ICONS.play}
          </button>
          <input
            id="scroll-speed-slider"
            class="speed-slider"
            type="range"
            min="0.5"
            max="5"
            step="0.5"
            value="${songSpeed}"
            aria-label="Velocidade da rolagem automática desta música"
          />
          <span class="speed-val" id="scroll-speed-val" title="${song.scrollSpeed !== null ? 'Velocidade salva para esta música' : 'Velocidade padrão global'}">${songSpeed.toFixed(1)}x</span>
        </div>

        <button class="btn btn-secondary btn-sm ${state.metroPlaying ? 'btn-primary' : ''}" id="btn-song-metro" data-action="open-song-metronome">
          ${ICONS.metronome} ${song.bpm ? `${song.bpm} BPM` : 'Metrônomo'}
        </button>
      </div>
    </div>

    ${song.tuning && song.tuning !== 'standard' ? `
      <div class="song-extra-strip">
        <div class="song-extra-head">
          <span>Afinação: ${escapeHtml(tuningPreset.name)}</span>
          ${song.composer ? `<span>Comp.: ${escapeHtml(song.composer)}</span>` : ''}
        </div>
      </div>
    ` : song.composer ? `
      <div class="song-extra-strip">
        <div class="song-extra-head"><span>Composição: ${escapeHtml(song.composer)}</span></div>
      </div>
    ` : ''}

    ${linkedRhythm ? `
      <div class="song-extra-strip">
        <div class="song-extra-head">
          <span>Batida: ${escapeHtml(linkedRhythm.name)} (${escapeHtml(linkedRhythm.timeSignature)})</span>
          <button class="btn btn-ghost btn-sm" style="min-height:24px; padding:0 6px; font-size:11px;" data-action="open-song-metronome">Metrônomo</button>
        </div>
        ${renderRhythmStripHTML(linkedRhythm, { compact: true })}
      </div>
    ` : ''}

    ${song.notes && song.notes.trim() ? `
      <div class="song-extra-strip is-notes">
        <div class="song-extra-head">
          <span>Anotações pessoais</span>
          <button class="btn btn-ghost btn-sm" style="min-height:24px; padding:0 6px; font-size:11px;" data-action="open-notes-modal" data-id="${escapeHtml(song.id)}">Editar</button>
        </div>
        <p class="song-notes-text">${escapeHtml(song.notes.trim())}</p>
      </div>
    ` : ''}

    ${state.data.settings.showChordStrip && state.activeViewMode !== 'lyrics' && uniqueChords.length ? `
      <div class="chords-strip" aria-label="Acordes usados nesta música">
        ${uniqueChords.map((c) => `
          <button class="chord-pill" data-chord="${escapeHtml(c)}" data-tuning="${escapeHtml(song.tuning || 'standard')}" title="Ver diagrama de ${escapeHtml(c)}">${escapeHtml(c)}</button>
        `).join('')}
      </div>
    ` : ''}

    <div class="chord-sheet-wrap">
      <div class="chord-sheet" id="chord-sheet-content">${sheetHtml}</div>

      <div style="margin-top: 30px; padding-top: 16px; border-top: 1px solid var(--border-subtle); display: flex; flex-wrap: wrap; gap: 8px;">
        <button class="btn btn-secondary btn-sm" data-action="open-pdf-modal" data-id="${escapeHtml(song.id)}">
          ${ICONS.pdf} PDF BoldUp
        </button>
        <button class="btn btn-secondary btn-sm" data-action="open-share-modal" data-id="${escapeHtml(song.id)}">
          ${ICONS.share} Compartilhar
        </button>
        <button class="btn btn-secondary btn-sm" data-action="open-add-to-rep" data-id="${escapeHtml(song.id)}">
          ${ICONS.folderPlus} Repertório
        </button>
        ${song.youtubeUrl ? `
          <a class="btn btn-secondary btn-sm" href="${escapeHtml(sanitizeExternalUrl(song.youtubeUrl))}" target="_blank" rel="noopener noreferrer" title="Abrir referência no YouTube (requer internet)">
            ${ICONS.youtube} YouTube ${ICONS.external}
          </a>
        ` : ''}
      </div>
    </div>
  `;
}

// ============================================================================
// Renderização Principal
// ============================================================================
function render() {
  applyThemeAndPrefs();

  const updateBannerHtml = state.updateAvailable && !state.stageMode && !state.isEditingSong
    ? `
      <div class="update-banner" role="status">
        <span class="update-banner-text"><span class="update-dot"></span>Nova versão disponível</span>
        <button class="btn btn-primary btn-sm" data-action="apply-sw-update">${ICONS.refresh} Atualizar</button>
      </div>
    `
    : '';

  if (state.activeSongId) {
    appEl.innerHTML = `${updateBannerHtml}<main class="main-view is-song-view">${renderSongView()}</main>`;
    bindDynamicInputs();
    return;
  }

  let contentHtml = '';
  if (state.activeTab === 'songs') contentHtml = renderLibraryView();
  else if (state.activeTab === 'repertoires') contentHtml = renderRepertoiresView();
  else if (state.activeTab === 'tools') contentHtml = renderToolsView(state);
  else if (state.activeTab === 'settings') contentHtml = renderSettingsView();

  appEl.innerHTML = `
    <header class="top-bar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">${ICONS.logo}</div>
        <div class="brand-text">
          <h1 class="brand-title">BoldUp <span>Cifras</span></h1>
          <span class="brand-version">V${APP_VERSION}</span>
        </div>
      </div>
      <div class="top-actions">
        ${state.deferredInstallPrompt ? `
          <button class="btn btn-primary btn-sm" data-action="install-pwa" title="Instalar no celular">
            ${ICONS.smartphone} Instalar
          </button>
        ` : ''}
        <button class="icon-btn" id="btn-top-import" data-action="open-import-modal" aria-label="Importar cifra" title="Importar Texto / ChordPro">
          ${ICONS.upload}
        </button>
      </div>
    </header>
    ${updateBannerHtml}

    <main class="main-view">${contentHtml}</main>

    <nav class="bottom-nav" aria-label="Navegação principal">
      <button class="nav-item ${state.activeTab === 'songs' ? 'is-active' : ''}" id="nav-songs" data-tab="songs">
        ${ICONS.music}
        <span>Músicas</span>
      </button>
      <button class="nav-item ${state.activeTab === 'repertoires' ? 'is-active' : ''}" id="nav-repertoires" data-tab="repertoires">
        ${ICONS.list}
        <span>Repertórios</span>
      </button>
      <button class="nav-item ${state.activeTab === 'tools' ? 'is-active' : ''}" id="nav-tools" data-tab="tools">
        ${ICONS.tools}
        <span>Ferramentas</span>
      </button>
      <button class="nav-item ${state.activeTab === 'settings' ? 'is-active' : ''}" id="nav-settings" data-tab="settings">
        ${ICONS.settings}
        <span>Ajustes</span>
      </button>
    </nav>
  `;

  bindDynamicInputs();
}

function bindDynamicInputs() {
  const songSearchInput = document.getElementById('song-search-input');
  if (songSearchInput) {
    songSearchInput.addEventListener('input', (e) => {
      state.songSearch = e.target.value;
      const listRegion = document.getElementById('song-list-region');
      const countLabel = document.getElementById('songs-count-label');
      if (listRegion) listRegion.innerHTML = renderSongsListMarkup();
      if (countLabel) {
        const n = getFilteredSongs().length;
        countLabel.textContent = `${n} ${n === 1 ? 'música' : 'músicas'}`;
      }
    });
  }

  const clearSongSearch = document.getElementById('clear-song-search');
  if (clearSongSearch) {
    clearSongSearch.addEventListener('click', () => {
      state.songSearch = '';
      render();
    });
  }

  const sortSelect = document.getElementById('song-sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      state.songSort = e.target.value;
      render();
    });
  }

  const chordSearchInput = document.getElementById('chord-search-input');
  if (chordSearchInput) {
    chordSearchInput.addEventListener('input', (e) => {
      state.chordSearch = e.target.value;
      render();
      const restored = document.getElementById('chord-search-input');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
    });
  }

  const clearChordSearch = document.getElementById('clear-chord-search');
  if (clearChordSearch) {
    clearChordSearch.addEventListener('click', () => {
      state.chordSearch = '';
      render();
    });
  }

  const chordTuningSelect = document.getElementById('chord-tuning-select');
  if (chordTuningSelect) {
    chordTuningSelect.addEventListener('change', (e) => {
      state.chordTuning = e.target.value;
      render();
    });
  }

  const tunerTuningSelect = document.getElementById('tuner-tuning-select');
  if (tunerTuningSelect) {
    tunerTuningSelect.addEventListener('change', (e) => {
      state.tunerTuning = e.target.value;
      state.tunerLockedString = null;
      tuner.configure({ tuningId: state.tunerTuning, lockedStringIndex: null });
      render();
    });
  }

  document.querySelectorAll('[data-custom-string-idx]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const idx = Number(sel.dataset.customStringIdx);
      state.tunerCustomNotes[idx] = e.target.value;
      tuner.configure({ customNotes: state.tunerCustomNotes });
      render();
    });
  });

  const theoryRootSel = document.getElementById('theory-root-select');
  if (theoryRootSel) {
    theoryRootSel.addEventListener('change', (e) => {
      state.theoryRoot = e.target.value;
      render();
    });
  }

  const theoryScaleSel = document.getElementById('theory-scale-select');
  if (theoryScaleSel) {
    theoryScaleSel.addEventListener('change', (e) => {
      state.theoryScaleId = e.target.value;
      render();
    });
  }

  const theoryFieldSel = document.getElementById('theory-field-select');
  if (theoryFieldSel) {
    theoryFieldSel.addEventListener('change', (e) => {
      state.theoryFieldId = e.target.value;
      render();
    });
  }

  // Metrônomo sliders/checkboxes
  bindMetronomeInputs(document);

  // Velocidade de rolagem individual por música
  const speedSlider = document.getElementById('scroll-speed-slider');
  if (speedSlider) {
    speedSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      const song = getSongById(state.activeSongId);
      if (song) {
        song.scrollSpeed = val;
        song.updatedAt = new Date().toISOString();
      } else {
        state.data.settings.scrollSpeed = val;
      }
      const readout = document.getElementById('scroll-speed-val');
      if (readout) readout.textContent = `${val.toFixed(1)}x`;
      persist();
    });
  }

  const stageTap = document.getElementById('stage-sheet-tap');
  if (stageTap) {
    stageTap.addEventListener('click', (e) => {
      if (e.target.closest('[data-chord]')) return;
      state.stageDockVisible = !state.stageDockVisible;
      const dock = document.getElementById('stage-dock');
      if (dock) dock.classList.toggle('is-hidden', !state.stageDockVisible);
    });
  }
}

function bindMetronomeInputs(root) {
  const bpmSlider = root.querySelector('#metro-bpm-slider');
  if (bpmSlider) {
    bpmSlider.addEventListener('input', (e) => {
      state.metroBpm = Number(e.target.value);
      metronome.configure({ bpm: state.metroBpm });
      const valEl = root.querySelector('#metro-bpm-val');
      if (valEl) valEl.textContent = String(state.metroBpm);
    });
  }

  const volSlider = root.querySelector('#metro-vol-slider');
  if (volSlider) {
    volSlider.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      state.data.settings.metronomeVolume = pct / 100;
      metronome.configure({ volume: state.data.settings.metronomeVolume });
      const lbl = root.querySelector('#metro-vol-label');
      if (lbl) lbl.textContent = `${pct}%`;
      persist();
    });
  }

  const accCheck = root.querySelector('#metro-accent-check');
  if (accCheck) {
    accCheck.addEventListener('change', async (e) => {
      state.data.settings.metronomeAccent = e.target.checked;
      metronome.configure({ accentFirst: e.target.checked });
      await persist();
      if (!modalRoot.innerHTML) render();
    });
  }

  const silentCheck = root.querySelector('#metro-silent-check');
  if (silentCheck) {
    silentCheck.addEventListener('change', async (e) => {
      state.data.settings.metronomeSilent = e.target.checked;
      metronome.configure({ silent: e.target.checked });
      await persist();
      const vs = root.querySelector('#metro-vol-slider');
      if (vs) vs.disabled = e.target.checked;
    });
  }
}

// ============================================================================
// Modais (Acorde, Tom+Capo, Editor+Exclusão, Importação c/ Prévia, Duplicidade,
// Anotações, Metrônomo rápido, PDF BoldUp, Compartilhar, Ritmos, Backup)
// ============================================================================
function closeModal() {
  state.isEditingSong = false;
  modalRoot.innerHTML = '';
}

function openModal(html, onReady) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop" role="dialog" aria-modal="true">
      <div class="modal-sheet">
        ${html}
      </div>
    </div>
  `;

  const backdrop = document.getElementById('modal-backdrop');
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  modalRoot.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  if (onReady) onReady(modalRoot);
}

/**
 * Modal de Diagrama de Acorde (diferenciando afinação padrão vs afinações alternativas)
 */
function openChordModal(chordName, tuningId = 'standard', customNotes = null) {
  const info = lookupChordForTuning(chordName, tuningId, customNotes);
  let voicingIdx = 0;

  const renderInner = () => {
    if (!info) {
      return `
        <div class="modal-header">
          <h2 class="modal-title">${escapeHtml(chordName)}</h2>
          <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
        </div>
        <div class="modal-body" style="text-align:center; padding: 28px 18px;">
          <p style="color:var(--text-secondary); margin:0;">Diagrama ainda não cadastrado para <strong>${escapeHtml(chordName)}</strong>.</p>
        </div>
      `;
    }

    if (!info.tuningCompatible) {
      const preset = getTuningPreset(tuningId, customNotes);
      return `
        <div class="modal-header">
          <div>
            <h2 class="modal-title" style="font-family:var(--font-mono); font-size:20px;">${escapeHtml(info.name)}</h2>
            <div style="font-size:12px; color:var(--accent-chord); margin-top:2px;">Afinação ${escapeHtml(preset.shortName)}</div>
          </div>
          <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
        </div>
        <div class="modal-body" style="text-align:center; padding: 22px 16px;">
          <div class="alert-box is-danger" style="text-align:left;">
            <strong>Diagrama indisponível para ${escapeHtml(preset.name)}.</strong><br/>
            Para evitar posições incorretas, o BoldUp Cifras não exibe diagramas da afinação padrão como se fossem válidos para esta afinação alternativa.
          </div>
          ${info.standardReference ? `
            <button class="btn btn-secondary btn-sm" id="btn-show-std-ref">Ver referência em Afinação Padrão (apenas consulta)</button>
          ` : ''}
        </div>
      `;
    }

    const voicing = info.voicings[voicingIdx] || info.voicings[0];
    const preset = getTuningPreset(info.tuningId, customNotes);
    return `
      <div class="modal-header">
        <div>
          <h2 class="modal-title" style="font-family:var(--font-mono); font-size:20px;">${escapeHtml(info.name)}</h2>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
            ${escapeHtml(info.label)} • ${escapeHtml(preset.shortName)}${info.approximate ? ` • Base: ${escapeHtml(info.matchedName)}` : ''}
          </div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <div class="modal-body" style="text-align:center;">
        ${info.transposedTuningNote ? `<div class="alert-box" style="text-align:left;">${escapeHtml(info.transposedTuningNote)}</div>` : ''}
        ${renderChordSVG(voicing, { large: true, stringLabels: info.stringLabels })}
        <div style="font-size:13px; color:var(--text-secondary); margin-top:8px;">
          ${escapeHtml(voicing.name)}
        </div>
        ${info.voicings.length > 1 ? `
          <div style="display:flex; justify-content:center; gap:8px; margin-top:14px; flex-wrap:wrap;">
            ${info.voicings.map((v, i) => `
              <button class="btn btn-sm ${i === voicingIdx ? 'btn-primary' : 'btn-secondary'}" data-voicing-idx="${i}">
                Posição ${i + 1}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  };

  const mount = () => {
    openModal(renderInner(), (root) => {
      root.querySelectorAll('[data-voicing-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          voicingIdx = Number(btn.dataset.voicingIdx);
          mount();
        });
      });
      const stdBtn = root.querySelector('#btn-show-std-ref');
      if (stdBtn) {
        stdBtn.addEventListener('click', () => openChordModal(chordName, 'standard'));
      }
    });
  };

  mount();
}

/**
 * Modal Tom Preferido & Capotraste (0–12) sem dupla transposição
 */
function openKeyAndCapoModal() {
  const song = getSongById(state.activeSongId);
  if (!song) return;

  const accMode = state.data.settings.accidentalMode;
  const isMinor = (song.key || '').endsWith('m');
  const keysList = isMinor ? KEY_PICKER_MINOR : KEY_PICKER_MAJOR;

  const renderModal = () => {
    const capoState = computeCapoState({
      originalKey: song.key || 'C',
      soundingOffset: state.soundingOffset,
      capo: song.capo || 0,
      accidentalMode: accMode
    });

    openModal(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">Tonalidade & Capotraste</h2>
          <div style="font-size:12px; color:var(--text-secondary);">Altere o capotraste mantendo o tom sonoro desejado</div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <div class="modal-body">
        <div class="capo-summary-grid">
          <div class="capo-stat">
            <span>Tom original</span>
            <strong>${escapeHtml(capoState.originalKey)}</strong>
          </div>
          <div class="capo-stat is-highlight">
            <span>Tom sonoro</span>
            <strong>${escapeHtml(capoState.soundingKey)}</strong>
          </div>
          <div class="capo-stat">
            <span>Acordes (fôrma)</span>
            <strong>${escapeHtml(capoState.playedKey)}</strong>
          </div>
        </div>

        <div class="field" style="margin-bottom:14px;">
          <label class="field-label">Capotraste (Casa 0 a 12) — Atual: <strong>${capoState.capo === 0 ? 'Sem capo' : `${capoState.capo}ª casa`}</strong></label>
          <div class="capo-frets-grid">
            ${Array.from({ length: 13 }, (_, fret) => `
              <button type="button" class="capo-fret-btn ${capoState.capo === fret ? 'is-active' : ''}" data-pick-capo="${fret}">${fret === 0 ? '0' : `${fret}ª`}</button>
            `).join('')}
          </div>
        </div>

        <div class="field" style="margin-bottom:14px;">
          <label class="field-label">Tonalidade sonora desejada</label>
          <div class="key-grid">
            ${keysList.map((k) => `
              <button type="button" class="key-cell ${keysAreEquivalent(k, capoState.soundingKey) ? 'is-active' : ''}" data-pick-key="${escapeHtml(k)}">${escapeHtml(k)}</button>
            `).join('')}
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-save-preferred-key">
            Salvar "${escapeHtml(capoState.soundingKey)}" como tom preferido desta música
          </button>
          ${(state.soundingOffset !== 0 || song.preferredKey || song.capo > 0) ? `
            <button type="button" class="btn btn-secondary btn-block" id="btn-restore-original-key">
              Restaurar tom original (${escapeHtml(capoState.originalKey)}) e remover capo
            </button>
          ` : ''}
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-pick-capo]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          song.capo = Number(btn.dataset.pickCapo);
          song.updatedAt = new Date().toISOString();
          await persist();
          render();
          renderModal();
        });
      });

      root.querySelectorAll('[data-pick-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.pickKey;
          state.soundingOffset = getSemitoneDiff(song.key || 'C', picked);
          render();
          renderModal();
        });
      });

      const savePrefBtn = root.querySelector('#btn-save-preferred-key');
      if (savePrefBtn) {
        savePrefBtn.addEventListener('click', async () => {
          const latest = computeCapoState({
            originalKey: song.key || 'C',
            soundingOffset: state.soundingOffset,
            capo: song.capo || 0,
            accidentalMode: accMode
          });
          song.preferredKey = latest.soundingKey;
          song.updatedAt = new Date().toISOString();
          await persist();
          closeModal();
          render();
          showToast(`Tom preferido salvo em ${latest.soundingKey} (original ${song.key} preservado)`);
        });
      }

      const resetBtn = root.querySelector('#btn-restore-original-key');
      if (resetBtn) {
        resetBtn.addEventListener('click', async () => {
          song.preferredKey = '';
          song.capo = 0;
          state.soundingOffset = 0;
          song.updatedAt = new Date().toISOString();
          await persist();
          closeModal();
          render();
          showToast(`Restaurado para o tom original (${song.key})`);
        });
      }
    });
  };

  renderModal();
}

/**
 * Modal de Confirmação para Exclusão de Música (move para Lixeira)
 */
function confirmMoveSongToTrash(song, { onAfterDelete = null } = {}) {
  openConfirmModal({
    title: 'Mover cifra para a lixeira',
    message: `Deseja mover "${song.title}" para a lixeira? Ela será removida dos favoritos e repertórios ativos, mas poderá ser restaurada depois nos Ajustes.`,
    confirmLabel: 'Mover para lixeira',
    danger: true,
    onConfirm: async () => {
      const res = moveSongToTrash(state.data, song.id);
      state.data = res.data;
      await persist();
      if (state.activeSongId === song.id) {
        closeSong();
      } else {
        render();
      }
      if (onAfterDelete) onAfterDelete();
      showToast(`"${song.title}" movida para a lixeira`);
    }
  });
}

/**
 * Modal de Resolução de Duplicidade (nunca sobrescreve automaticamente)
 */
function openDuplicateResolutionModal(existingSong, candidatePayload) {
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Possível música duplicada</h2>
        <div style="font-size:12px; color:var(--text-secondary);">Já existe uma cifra com título e artista equivalentes</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="alert-box">
        <strong>Cifra já cadastrada:</strong><br/>
        ${escapeHtml(existingSong.title)} — ${escapeHtml(existingSong.artist)} (Tom ${escapeHtml(existingSong.key || 'C')})
      </div>
      <div class="action-sheet-list">
        <button class="action-sheet-item" id="btn-dup-open">
          ${ICONS.music} <span>Abrir a cifra existente</span>
        </button>
        <button class="action-sheet-item" id="btn-dup-alt">
          ${ICONS.copy} <span>Salvar como versão alternativa</span>
          <span class="action-sheet-sub">"${escapeHtml(candidatePayload.title)} (Versão 2)"</span>
        </button>
        <button class="action-sheet-item is-danger" id="btn-dup-replace">
          ${ICONS.refresh} <span>Substituir a cifra existente</span>
          <span class="action-sheet-sub">Pede confirmação</span>
        </button>
        <button class="action-sheet-item" data-close-modal>
          ${ICONS.x} <span>Cancelar</span>
        </button>
      </div>
    </div>
  `, (root) => {
    root.querySelector('#btn-dup-open').addEventListener('click', () => {
      closeModal();
      openSong(existingSong.id);
    });

    root.querySelector('#btn-dup-alt').addEventListener('click', async () => {
      const now = new Date().toISOString();
      const newSong = normalizeSong({
        ...candidatePayload,
        id: generateId('song'),
        title: `${candidatePayload.title} (Versão 2)`,
        favorite: false,
        createdAt: now,
        updatedAt: now
      });
      state.data.songs.unshift(newSong);
      await persist();
      closeModal();
      openSong(newSong.id);
      showToast('Versão alternativa salva');
    });

    root.querySelector('#btn-dup-replace').addEventListener('click', () => {
      openConfirmModal({
        title: 'Confirmar substituição',
        message: `Substituir o conteúdo de "${existingSong.title}" pela nova versão? Favorito e vínculos de repertório serão mantidos.`,
        confirmLabel: 'Substituir cifra',
        danger: true,
        onConfirm: async () => {
          Object.assign(existingSong, normalizeSong({
            ...existingSong,
            ...candidatePayload,
            id: existingSong.id,
            favorite: existingSong.favorite,
            createdAt: existingSong.createdAt,
            updatedAt: new Date().toISOString()
          }));
          await persist();
          openSong(existingSong.id);
          showToast('Cifra substituída com sucesso');
        }
      });
    });
  });
}

/**
 * Modal Criar / Editar Música (com botão vermelho de exclusão + metadados V0.2.0)
 */
function openSongEditorModal(existingSong = null, prefill = null) {
  const isEdit = Boolean(existingSong);
  state.isEditingSong = true;

  const initial = normalizeSong(existingSong || prefill || {
    title: '',
    artist: '',
    composer: '',
    genre: '',
    key: 'G',
    tuning: 'standard',
    capo: 0,
    bpm: null,
    timeSignature: '4/4',
    rhythmId: '',
    youtubeUrl: '',
    notes: '',
    content: ''
  });

  const rhythms = state.data.rhythms || [];

  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Editar Música' : 'Nova Cifra'}</h2>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <form id="song-editor-form" class="modal-body">
      ${!isEdit ? `
        <div style="display:flex; justify-content:flex-end; margin-bottom:10px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-switch-to-import">
            ${ICONS.upload} Importar Texto / ChordPro
          </button>
        </div>
      ` : ''}
      ${prefill && prefill.removedNoiseCount > 0 ? `
        <div class="alert-box">
          <strong>Prévia editável pronta:</strong> ${prefill.removedNoiseCount} ${prefill.removedNoiseCount === 1 ? 'linha irrelevante removida' : 'linhas irrelevantes removidas'} com segurança. Revise os dados antes de confirmar.
        </div>
      ` : ''}

      <div class="form-grid">
        <div class="field">
          <label class="field-label" for="field-song-title">Título *</label>
          <input class="input" id="field-song-title" name="title" required placeholder="Ex: Horizonte de Estrada" value="${escapeHtml(initial.title === 'Sem título' && !isEdit && !prefill?.title ? '' : initial.title)}" />
        </div>

        <div class="form-grid form-grid-2">
          <div class="field">
            <label class="field-label" for="field-song-artist">Artista *</label>
            <input class="input" id="field-song-artist" name="artist" required placeholder="Ex: BoldUp Original" value="${escapeHtml(initial.artist === 'Artista desconhecido' && !isEdit && !prefill?.artist ? '' : initial.artist)}" />
          </div>
          <div class="field">
            <label class="field-label" for="field-song-composer">Compositor (opcional)</label>
            <input class="input" id="field-song-composer" name="composer" placeholder="Ex: Nome do compositor" value="${escapeHtml(initial.composer)}" />
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="field">
            <label class="field-label" for="field-song-genre">Gênero</label>
            <input class="input" id="field-song-genre" name="genre" placeholder="Ex: MPB, Folk, Adoração" value="${escapeHtml(initial.genre === 'Geral' && !isEdit && !prefill?.genre ? '' : initial.genre)}" />
          </div>
          <div class="field">
            <label class="field-label" for="field-song-key">
              <span>Tom original</span>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-auto-detect-key" style="min-height:22px; padding:0 6px; font-size:11px; color:var(--accent-chord);">
                Detectar
              </button>
            </label>
            <select class="select" id="field-song-key" name="key">
              ${ALL_KEYS.map((k) => `<option value="${k}" ${k === (initial.key || 'G') ? 'selected' : ''}>${k}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="field">
            <label class="field-label" for="field-song-tuning">Afinação</label>
            <select class="select" id="field-song-tuning" name="tuning">
              ${TUNING_PRESETS.map((t) => `<option value="${t.id}" ${t.id === initial.tuning ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="field-song-capo">Capotraste (casa 0–12)</label>
            <select class="select" id="field-song-capo" name="capo">
              ${Array.from({ length: 13 }, (_, n) => `<option value="${n}" ${n === (initial.capo || 0) ? 'selected' : ''}>${n === 0 ? 'Sem capotraste (0)' : `${n}ª casa`}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="field">
            <label class="field-label" for="field-song-bpm">BPM (30–300, opcional)</label>
            <input class="input" type="number" min="30" max="300" id="field-song-bpm" name="bpm" placeholder="Ex: 84" value="${initial.bpm ?? ''}" />
          </div>
          <div class="field">
            <label class="field-label" for="field-song-rhythm">Batida / Ritmo</label>
            <select class="select" id="field-song-rhythm" name="rhythmId">
              <option value="">Nenhum padrão associado</option>
              ${rhythms.map((r) => `<option value="${escapeHtml(r.id)}" ${r.id === initial.rhythmId ? 'selected' : ''}>${escapeHtml(r.name)} (${escapeHtml(r.timeSignature)})</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="field-song-youtube">Link do YouTube / referência (opcional)</label>
          <input class="input" type="url" id="field-song-youtube" name="youtubeUrl" placeholder="https://www.youtube.com/watch?v=..." value="${escapeHtml(initial.youtubeUrl)}" />
          <span class="field-hint">Abre externamente no YouTube ou navegador. Requer conexão com a internet.</span>
        </div>

        <div class="field">
          <label class="field-label" for="field-song-notes">Anotações pessoais (opcional)</label>
          <textarea class="textarea" style="min-height:76px; font-family:var(--font-sans);" id="field-song-notes" name="notes" placeholder="Entradas, pausas, solos, dinâmicas de ensaio...">${escapeHtml(initial.notes)}</textarea>
        </div>

        <div class="field">
          <label class="field-label" for="field-song-content">Cifra e Letra *</label>
          <textarea class="textarea" id="field-song-content" name="content" required placeholder="[Intro] Am7 G F Dm E&#10;&#10;[Verso 1]&#10;G             D/F#&#10;Escreva os acordes na linha acima">${escapeHtml(initial.content)}</textarea>
          <span class="field-hint">Alinhamento horizontal e tablaturas são preservados integralmente.</span>
        </div>

        ${isEdit ? `
          <div style="margin-top:6px; padding-top:14px; border-top:1px solid var(--border-subtle); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <span style="font-size:12px; color:var(--text-muted);">Mover esta música para a lixeira</span>
            <button type="button" class="btn btn-danger btn-sm" id="btn-editor-delete-song">
              ${ICONS.trash} Excluir música
            </button>
          </div>
        ` : ''}
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="submit" form="song-editor-form" class="btn btn-primary" id="btn-save-song">
        ${isEdit ? 'Salvar alterações' : 'Cadastrar música'}
      </button>
    </div>
  `, (root) => {
    const switchBtn = root.querySelector('#btn-switch-to-import');
    if (switchBtn) {
      switchBtn.addEventListener('click', () => openImportModal());
    }

    const delBtn = root.querySelector('#btn-editor-delete-song');
    if (delBtn && isEdit) {
      delBtn.addEventListener('click', () => {
        confirmMoveSongToTrash(existingSong);
      });
    }

    const detectBtn = root.querySelector('#btn-auto-detect-key');
    const contentEl = root.querySelector('#field-song-content');
    const keyEl = root.querySelector('#field-song-key');
    if (detectBtn) {
      detectBtn.addEventListener('click', () => {
        const raw = contentEl.value;
        const parsedContent = isChordProFormat(raw) ? parseChordPro(raw).content : raw;
        const detected = detectKeyFromContent(parsedContent);
        if (ALL_KEYS.includes(detected)) {
          keyEl.value = detected;
          showToast(`Tom detectado: ${detected}`);
        }
      });
    }

    const form = root.querySelector('#song-editor-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = root.querySelector('#field-song-title').value.trim();
      const artist = root.querySelector('#field-song-artist').value.trim();
      const composer = root.querySelector('#field-song-composer').value.trim();
      const genre = root.querySelector('#field-song-genre').value.trim() || 'Geral';
      let key = root.querySelector('#field-song-key').value;
      const tuning = root.querySelector('#field-song-tuning').value;
      const capo = Number(root.querySelector('#field-song-capo').value) || 0;
      const bpmRaw = root.querySelector('#field-song-bpm').value.trim();
      const bpm = bpmRaw ? Math.max(30, Math.min(300, parseInt(bpmRaw, 10))) : null;
      const rhythmId = root.querySelector('#field-song-rhythm').value;
      const youtubeUrl = sanitizeExternalUrl(root.querySelector('#field-song-youtube').value);
      const notes = root.querySelector('#field-song-notes').value;
      let content = root.querySelector('#field-song-content').value;

      if (!title || !content.trim()) return;

      if (isChordProFormat(content)) {
        const parsed = parseChordPro(content);
        content = parsed.content;
        if (!key && parsed.key) key = parsed.key;
      }

      const payload = {
        title,
        artist: artist || 'Artista desconhecido',
        composer,
        genre,
        key,
        tuning,
        capo,
        bpm,
        rhythmId,
        youtubeUrl,
        notes,
        content
      };

      const now = new Date().toISOString();
      if (isEdit) {
        Object.assign(existingSong, normalizeSong({
          ...existingSong,
          ...payload,
          id: existingSong.id,
          favorite: existingSong.favorite,
          createdAt: existingSong.createdAt,
          updatedAt: now
        }));
        await persist();
        closeModal();
        render();
        showToast('Música atualizada');
      } else {
        // Verifica duplicidade antes de criar nova música
        const dups = findDuplicateSongs(state.data.songs, payload.title, payload.artist);
        if (dups.length > 0) {
          openDuplicateResolutionModal(dups[0], payload);
          return;
        }

        const newSong = normalizeSong({
          ...payload,
          id: generateId('song'),
          favorite: false,
          createdAt: now,
          updatedAt: now
        });
        state.data.songs.unshift(newSong);
        await persist();
        closeModal();
        await openSong(newSong.id);
        showToast('Música cadastrada com sucesso');
      }
    });
  });
}

/**
 * Modal de Importação Inteligente (Texto, Web ou ChordPro -> Prévia editável)
 */
function openImportModal() {
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">Importar Cifra</h2>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        <div class="field">
          <label class="field-label" for="import-file-input">Carregar arquivo (.txt, .cho, .chordpro, .pro)</label>
          <input type="file" id="import-file-input" class="input" accept=".txt,.cho,.chordpro,.pro,.crd,text/plain" />
        </div>

        <div class="field">
          <label class="field-label" for="import-raw-text">
            <span>Ou cole a cifra copiada abaixo</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-insert-chordpro-sample" style="min-height:24px; padding:0 8px; font-size:11px; color:var(--accent-chord);">
              Exemplo ChordPro
            </button>
          </label>
          <textarea class="textarea" id="import-raw-text" placeholder="Cole cifras de texto, páginas web ou ChordPro...&#10;&#10;Exemplo:&#10;Título - Artista&#10;Tom: G&#10;[Intro] Am7 G F Dm E"></textarea>
          <span class="field-hint">Limpeza automática segura: identifica título, artista, compositor, tom, afinação, capo e BPM preservando acordes, alinhamento e tablaturas. Você revisará a prévia antes de salvar.</span>
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-process-import">Limpar e Abrir Prévia</button>
    </div>
  `, (root) => {
    const fileInput = root.querySelector('#import-file-input');
    const textArea = root.querySelector('#import-raw-text');

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      textArea.value = text;
      showToast(`Arquivo "${file.name}" carregado`);
    });

    root.querySelector('#btn-insert-chordpro-sample').addEventListener('click', () => {
      textArea.value = `{title: Acorde da Manhã}
{artist: Exemplo ChordPro}
{composer: BoldUp Didático}
{meta: genre Acústico}
{key: D}
{capo: 2}
{tempo: 88}

[Intro] D A Bm G

{comment: Verso 1}
[D]Acorda cedo com o [A]som do violão
[Bm]Trazendo calma para o [G]meu coração`;
    });

    root.querySelector('#btn-process-import').addEventListener('click', () => {
      const raw = textArea.value.trim();
      if (!raw) {
        showToast('Cole uma cifra ou selecione um arquivo primeiro.');
        return;
      }
      const parsed = smartImportCifra(raw);
      openSongEditorModal(null, {
        title: parsed.title || '',
        artist: parsed.artist || '',
        composer: parsed.composer || '',
        genre: parsed.genre || 'Acústico',
        key: ALL_KEYS.includes(parsed.key) ? parsed.key : 'C',
        tuning: parsed.tuning || 'standard',
        capo: parsed.capo || 0,
        bpm: parsed.bpm || null,
        content: parsed.content,
        removedNoiseCount: parsed.removedNoiseCount || 0
      });
    });
  });
}

/**
 * Menu Contextual de Ações da Música (mantém tela principal limpa)
 */
function openSongActionMenu(song) {
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">${escapeHtml(song.title)}</h2>
        <div style="font-size:12px; color:var(--text-secondary);">Ações da cifra</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="action-sheet-list">
        <button class="action-sheet-item" id="menu-act-notes">
          ${ICONS.note} <span>Anotações pessoais</span>
          <span class="action-sheet-sub">${song.notes?.trim() ? 'Editar' : 'Adicionar'}</span>
        </button>
        <button class="action-sheet-item" id="menu-act-pdf">
          ${ICONS.pdf} <span>Exportar PDF BoldUp (A4)</span>
          <span class="action-sheet-sub">Offline</span>
        </button>
        <button class="action-sheet-item" id="menu-act-share">
          ${ICONS.share} <span>Compartilhar cifra</span>
          <span class="action-sheet-sub">Texto / TXT / ChordPro</span>
        </button>
        <button class="action-sheet-item" id="menu-act-duplicate">
          ${ICONS.copy} <span>Duplicar cifra</span>
          <span class="action-sheet-sub">Nova cópia independente</span>
        </button>
        <button class="action-sheet-item" id="menu-act-rep">
          ${ICONS.folderPlus} <span>Adicionar a repertório</span>
        </button>
        ${song.youtubeUrl ? `
          <a class="action-sheet-item" href="${escapeHtml(sanitizeExternalUrl(song.youtubeUrl))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">
            ${ICONS.youtube} <span>Abrir referência no YouTube</span>
            <span class="action-sheet-sub">Requer internet</span>
          </a>
        ` : ''}
        <button class="action-sheet-item is-danger" id="menu-act-trash">
          ${ICONS.trash} <span>Mover para a lixeira</span>
        </button>
      </div>
    </div>
  `, (root) => {
    root.querySelector('#menu-act-notes').addEventListener('click', () => openNotesModal(song));
    root.querySelector('#menu-act-pdf').addEventListener('click', () => openPdfExportModal(song));
    root.querySelector('#menu-act-share').addEventListener('click', () => openShareModal(song));
    root.querySelector('#menu-act-duplicate').addEventListener('click', () => openDuplicateSongModal(song));
    root.querySelector('#menu-act-rep').addEventListener('click', () => openAddSongToRepModal(song));
    root.querySelector('#menu-act-trash').addEventListener('click', () => confirmMoveSongToTrash(song));
  });
}

/**
 * Modal de Anotações Pessoais
 */
function openNotesModal(song) {
  state.isEditingSong = true;
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Anotações Pessoais</h2>
        <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(song.title)} • Independente da cifra original</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <form id="notes-form" class="modal-body">
      <div class="field">
        <label class="field-label" for="field-notes-only">Observações de ensaio, entradas, pausas, solos e dinâmicas</label>
        <textarea class="textarea" style="min-height:160px; font-family:var(--font-sans);" id="field-notes-only" placeholder="Ex: Intro dedilhada 2x, pausa antes do último refrão...">${escapeHtml(song.notes || '')}</textarea>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="submit" form="notes-form" class="btn btn-primary">Salvar anotações</button>
    </div>
  `, (root) => {
    root.querySelector('#notes-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      song.notes = root.querySelector('#field-notes-only').value;
      song.updatedAt = new Date().toISOString();
      await persist();
      closeModal();
      render();
      showToast('Anotações salvas');
    });
  });
}

/**
 * Modal Duplicar Cifra
 */
function openDuplicateSongModal(song) {
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Duplicar Cifra</h2>
        <div style="font-size:12px; color:var(--text-secondary);">Preserva letra, acordes, metadados, anotações e ajustes musicais</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <form id="dup-song-form" class="modal-body">
      <div class="field">
        <label class="field-label" for="field-dup-title">Título da cópia *</label>
        <input class="input" id="field-dup-title" required value="${escapeHtml(song.title)} (Cópia)" />
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="submit" form="dup-song-form" class="btn btn-primary">Criar cópia</button>
    </div>
  `, (root) => {
    root.querySelector('#dup-song-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const copyTitle = root.querySelector('#field-dup-title').value.trim();
      if (!copyTitle) return;
      const now = new Date().toISOString();
      const copy = normalizeSong({
        ...structuredClone(song),
        id: generateId('song'),
        title: copyTitle,
        favorite: false,
        createdAt: now,
        updatedAt: now
      });
      state.data.songs.unshift(copy);
      await persist();
      closeModal();
      await openSong(copy.id);
      showToast('Cópia criada sem alterar a original');
    });
  });
}

/**
 * Modal Metrônomo Rápido da Música (com botão explícito para salvar BPM na música)
 */
function openSongMetronomeModal(song) {
  if (song.bpm) state.metroBpm = song.bpm;
  if (song.timeSignature) state.metroTimeSig = song.timeSignature;

  const renderInner = () => {
    openModal(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">Metrônomo — ${escapeHtml(song.title)}</h2>
          <div style="font-size:12px; color:var(--text-secondary);">BPM salvo: ${song.bpm ? `${song.bpm} BPM` : 'não definido'}</div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <div class="modal-body">
        ${renderMetronomePanel(state, { compact: true, song })}
      </div>
    `, (root) => {
      bindMetronomeInputs(root);
      root.addEventListener('click', async (e) => {
        const el = e.target.closest('[data-action],[data-metro-sig],[data-metro-sub]');
        if (!el) return;

        if (el.dataset.metroSig) {
          state.metroTimeSig = el.dataset.metroSig;
          metronome.configure({ timeSignature: state.metroTimeSig });
          renderInner();
          return;
        }
        if (el.dataset.metroSub) {
          state.metroSubdivision = Number(el.dataset.metroSub);
          metronome.configure({ subdivision: state.metroSubdivision });
          renderInner();
          return;
        }
        const act = el.dataset.action;
        if (act === 'toggle-metronome') {
          await toggleMetronome();
        } else if (act === 'metro-bpm-step') {
          state.metroBpm = Math.max(30, Math.min(300, state.metroBpm + Number(el.dataset.delta)));
          metronome.configure({ bpm: state.metroBpm });
          renderInner();
        } else if (act === 'metro-tap') {
          const tapped = tapTempo.tap();
          if (tapped) {
            state.metroBpm = tapped;
            metronome.configure({ bpm: tapped });
            renderInner();
          }
        } else if (act === 'save-song-bpm') {
          song.bpm = state.metroBpm;
          song.timeSignature = state.metroTimeSig;
          song.updatedAt = new Date().toISOString();
          await persist();
          render();
          showToast(`BPM (${song.bpm}) salvo na música`);
          renderInner();
        }
      });
    });
  };

  renderInner();
}

/**
 * Modal de Exportação de PDF Personalizado BoldUp (A4, 1–2 colunas, offline)
 */
function openPdfExportModal(song) {
  const opts = {
    ...DEFAULT_PDF_OPTIONS,
    accidentalMode: state.data.settings.accidentalMode
  };
  const rhythm = song.rhythmId ? getRhythmById(song.rhythmId) : null;

  const getHtml = () => buildBoldUpPdfHtml(song, opts, {
    rhythm,
    activeSoundingOffset: state.soundingOffset
  });

  const renderPdfModal = () => {
    const html = getHtml();
    openModal(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">Exportar PDF BoldUp (A4)</h2>
          <div style="font-size:12px; color:var(--text-secondary);">Processamento 100% local e offline</div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-grid form-grid-2">
            <div class="field">
              <label class="field-label">Orientação (A4)</label>
              <div class="segmented">
                <button type="button" class="${opts.orientation === 'portrait' ? 'is-active' : ''}" data-pdf-opt="orientation" data-val="portrait">Retrato</button>
                <button type="button" class="${opts.orientation === 'landscape' ? 'is-active' : ''}" data-pdf-opt="orientation" data-val="landscape">Paisagem</button>
              </div>
            </div>
            <div class="field">
              <label class="field-label">Colunas</label>
              <div class="segmented">
                <button type="button" class="${opts.columns === 1 ? 'is-active' : ''}" data-pdf-opt="columns" data-val="1">1 coluna</button>
                <button type="button" class="${opts.columns === 2 ? 'is-active' : ''}" data-pdf-opt="columns" data-val="2">2 colunas</button>
              </div>
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="field">
              <label class="field-label">Tonalidade no PDF</label>
              <select class="select" id="pdf-key-mode">
                <option value="current" ${opts.keyMode === 'current' ? 'selected' : ''}>Tom atual na tela</option>
                <option value="preferred" ${opts.keyMode === 'preferred' ? 'selected' : ''}>Tom preferido (${escapeHtml(song.preferredKey || song.key)})</option>
                <option value="original" ${opts.keyMode === 'original' ? 'selected' : ''}>Tom original (${escapeHtml(song.key)})</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">Tamanho do texto (${opts.fontSizePt}pt)</label>
              <div class="control-group" style="width:100%; justify-content:space-between;">
                <button type="button" class="ctrl-btn" id="pdf-font-dec">A-</button>
                <span class="ctrl-readout is-neutral">${opts.fontSizePt}pt</span>
                <button type="button" class="ctrl-btn" id="pdf-font-inc">A+</button>
              </div>
            </div>
          </div>

          <div class="field">
            <label class="field-label">Cor dos acordes no PDF</label>
            <div class="color-swatches">
              ${['#D41425', '#111111', '#1D4ED8', '#047857'].map((col) => `
                <button type="button" class="color-swatch ${opts.chordColor === col ? 'is-active' : ''}" style="background:${col};" data-pdf-color="${col}"></button>
              `).join('')}
            </div>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showDiagrams" ${opts.showDiagrams ? 'checked' : ''} /><span>Diagramas</span></label>
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showNotes" ${opts.showNotes ? 'checked' : ''} /><span>Anotações</span></label>
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showBpm" ${opts.showBpm ? 'checked' : ''} /><span>BPM</span></label>
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showRhythm" ${opts.showRhythm ? 'checked' : ''} /><span>Batida</span></label>
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showTabs" ${opts.showTabs ? 'checked' : ''} /><span>Tablaturas</span></label>
            <label class="toggle-chip"><input type="checkbox" data-pdf-check="showCapo" ${opts.showCapo ? 'checked' : ''} /><span>Capotraste</span></label>
          </div>

          <iframe class="pdf-preview-frame" id="pdf-preview-frame" title="Prévia do PDF BoldUp"></iframe>

          <div class="field-hint">
            No Android (Chrome), toque em <strong>Gerar PDF / Imprimir</strong> e selecione <strong>Salvar como PDF</strong> na janela de impressão do sistema.
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" id="btn-download-pdf-html">${ICONS.download} Baixar HTML</button>
        <button type="button" class="btn btn-primary" id="btn-print-pdf">${ICONS.pdf} Gerar PDF / Imprimir</button>
      </div>
    `, (root) => {
      const iframe = root.querySelector('#pdf-preview-frame');
      if (iframe) iframe.srcdoc = html;

      root.querySelectorAll('[data-pdf-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.pdfOpt;
          opts[k] = k === 'columns' ? Number(btn.dataset.val) : btn.dataset.val;
          renderPdfModal();
        });
      });

      root.querySelectorAll('[data-pdf-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          opts.chordColor = btn.dataset.pdfColor;
          renderPdfModal();
        });
      });

      root.querySelectorAll('[data-pdf-check]').forEach((chk) => {
        chk.addEventListener('change', () => {
          opts[chk.dataset.pdfCheck] = chk.checked;
          renderPdfModal();
        });
      });

      root.querySelector('#pdf-key-mode').addEventListener('change', (e) => {
        opts.keyMode = e.target.value;
        renderPdfModal();
      });

      root.querySelector('#pdf-font-dec').addEventListener('click', () => {
        opts.fontSizePt = Math.max(9, opts.fontSizePt - 1);
        renderPdfModal();
      });

      root.querySelector('#pdf-font-inc').addEventListener('click', () => {
        opts.fontSizePt = Math.min(16, opts.fontSizePt + 1);
        renderPdfModal();
      });

      root.querySelector('#btn-print-pdf').addEventListener('click', () => {
        const res = triggerLocalPdfPrint(getHtml());
        if (res.ok) {
          showToast('Abrindo visualização de impressão / Salvar como PDF');
        } else {
          showToast('Use o botão Baixar HTML e imprima como PDF no navegador.');
        }
      });

      root.querySelector('#btn-download-pdf-html').addEventListener('click', () => {
        downloadTextFile(getHtml(), sanitizeFilename(song.title, 'html'), 'text/html;charset=utf-8');
        showToast('Folha de impressão baixada (abra e salve como PDF)');
      });
    });
  };

  renderPdfModal();
}

/**
 * Modal de Compartilhamento (Texto, TXT, ChordPro, PDF, Web Share API — anotações opt-in)
 */
function openShareModal(song) {
  let includeNotes = false;
  const accMode = state.data.settings.accidentalMode;
  const capoState = computeCapoState({
    originalKey: song.key || 'C',
    soundingOffset: state.soundingOffset,
    capo: song.capo || 0,
    accidentalMode: accMode
  });
  const transposed = transposeContent(song.content, capoState.chordRenderSteps, capoState.playedKey, accMode);
  const rhythm = song.rhythmId ? getRhythmById(song.rhythmId) : null;

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Compartilhar Cifra</h2>
        <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(song.title)} • Nenhum dado privado é incluído sem sua escolha</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      ${song.notes && song.notes.trim() ? `
        <label class="toggle-chip" style="margin-bottom:12px; width:100%;">
          <input type="checkbox" id="share-include-notes" />
          <span>Incluir minhas anotações pessoais no compartilhamento</span>
        </label>
      ` : ''}

      <div class="action-sheet-list">
        <button class="action-sheet-item" id="share-native-text">
          ${ICONS.share} <span>Compartilhar texto simples</span>
          <span class="action-sheet-sub">Web Share / Copiar</span>
        </button>
        <button class="action-sheet-item" id="share-copy-text">
          ${ICONS.copy} <span>Copiar texto simples</span>
        </button>
        <button class="action-sheet-item" id="share-download-txt">
          ${ICONS.download} <span>Baixar arquivo .TXT</span>
        </button>
        <button class="action-sheet-item" id="share-download-cho">
          ${ICONS.download} <span>Baixar / Compartilhar ChordPro (.cho)</span>
        </button>
        <button class="action-sheet-item" id="share-open-pdf">
          ${ICONS.pdf} <span>Gerar PDF Personalizado BoldUp</span>
        </button>
      </div>
    </div>
  `, (root) => {
    const notesChk = root.querySelector('#share-include-notes');
    if (notesChk) {
      notesChk.addEventListener('change', (e) => { includeNotes = e.target.checked; });
    }

    root.querySelector('#share-native-text').addEventListener('click', async () => {
      const txt = buildPlainTextShare(song, { transposedContent: transposed, capoState, includeNotes, rhythm });
      const res = await shareContent({ title: song.title, text: txt });
      if (res.ok) showToast(res.method === 'clipboard' ? 'Texto copiado!' : 'Compartilhado com sucesso');
    });

    root.querySelector('#share-copy-text').addEventListener('click', async () => {
      const txt = buildPlainTextShare(song, { transposedContent: transposed, capoState, includeNotes, rhythm });
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Cifra copiada em texto simples');
      } catch {
        downloadTextFile(txt, sanitizeFilename(song.title, 'txt'));
        showToast('Arquivo .txt baixado');
      }
    });

    root.querySelector('#share-download-txt').addEventListener('click', () => {
      const txt = buildPlainTextShare(song, { transposedContent: transposed, capoState, includeNotes, rhythm });
      downloadTextFile(txt, sanitizeFilename(song.title, 'txt'));
      showToast('Arquivo .txt baixado');
    });

    root.querySelector('#share-download-cho').addEventListener('click', async () => {
      const cho = buildChordProShare(song, { transposedContent: transposed, activeKey: capoState.soundingKey, includeNotes });
      const res = await shareContent({ title: song.title, text: cho, filename: sanitizeFilename(song.title, 'cho') });
      if (res.ok) showToast(res.method === 'download' ? 'Arquivo ChordPro baixado' : 'ChordPro compartilhado');
    });

    root.querySelector('#share-open-pdf').addEventListener('click', () => openPdfExportModal(song));
  });
}

/**
 * Modal Editor de Padrão Rítmico (Batidas)
 */
function openRhythmEditorModal(existing = null) {
  const draft = existing
    ? structuredClone(existing)
    : {
        id: generateId('rhythm'),
        name: '',
        timeSignature: '4/4',
        bpm: 90,
        steps: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'],
        beats: ['1', 'e', '2', 'e', '3', 'e', '4', 'e'],
        description: '',
        isPreset: false
      };

  const mount = () => {
    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">${existing ? 'Editar Padrão Rítmico' : 'Novo Padrão Rítmico'}</h2>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <form id="rhythm-form" class="modal-body">
        <div class="form-grid">
          <div class="field">
            <label class="field-label" for="rhythm-name">Nome do padrão *</label>
            <input class="input" id="rhythm-name" required placeholder="Ex: Pop Dedilhado 4/4" value="${escapeHtml(draft.name)}" />
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label class="field-label" for="rhythm-sig">Compasso</label>
              <select class="select" id="rhythm-sig">
                ${['2/4', '3/4', '4/4', '6/8'].map((ts) => `<option value="${ts}" ${draft.timeSignature === ts ? 'selected' : ''}>${ts}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="rhythm-bpm">BPM sugerido</label>
              <input class="input" type="number" min="30" max="300" id="rhythm-bpm" value="${draft.bpm}" />
            </div>
          </div>
          <div class="field">
            <label class="field-label">Toque nos tempos para alternar (↓ Baixo → ↑ Cima → ✕ Abafada → · Pausa)</label>
            ${renderRhythmStripHTML(draft, { interactive: true })}
          </div>
          <div class="field">
            <label class="field-label" for="rhythm-desc">Observação (opcional)</label>
            <input class="input" id="rhythm-desc" placeholder="Ex: Acentuar no tempo 2 e 4" value="${escapeHtml(draft.description)}" />
          </div>
        </div>
      </form>
      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
        <button type="submit" form="rhythm-form" class="btn btn-primary">Salvar padrão</button>
      </div>
    `, (root) => {
      const syncFields = () => {
        draft.name = root.querySelector('#rhythm-name').value;
        draft.bpm = Math.max(30, Math.min(300, Number(root.querySelector('#rhythm-bpm').value) || 90));
        draft.description = root.querySelector('#rhythm-desc').value;
      };

      root.querySelector('#rhythm-sig').addEventListener('change', (e) => {
        syncFields();
        draft.timeSignature = e.target.value;
        const cnt = defaultStepCountForTimeSignature(draft.timeSignature);
        draft.steps = Array.from({ length: cnt }, (_, i) => draft.steps[i] || (i % 2 === 0 ? 'D' : 'U'));
        draft.beats = defaultBeatsForTimeSignature(draft.timeSignature, cnt);
        mount();
      });

      root.querySelectorAll('[data-rhythm-step-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncFields();
          const idx = Number(btn.dataset.rhythmStepIdx);
          draft.steps[idx] = cycleRhythmStep(draft.steps[idx]);
          mount();
        });
      });

      root.querySelector('#rhythm-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        syncFields();
        if (!draft.name.trim()) return;
        const list = state.data.rhythms || [];
        const idx = list.findIndex((r) => r.id === draft.id);
        if (idx >= 0) list[idx] = { ...draft, name: draft.name.trim(), description: draft.description.trim() };
        else list.push({ ...draft, name: draft.name.trim(), description: draft.description.trim(), isPreset: false });
        state.data.rhythms = list;
        await persist();
        closeModal();
        render();
        showToast('Padrão rítmico salvo');
      });
    });
  };

  mount();
}

/**
 * Modais de Repertório & Confirmação (preservados da V0.1.0)
 */
function openRepertoireModal(existingRep = null) {
  const isEdit = Boolean(existingRep);
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Editar Repertório' : 'Novo Repertório'}</h2>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <form id="rep-form" class="modal-body">
      <div class="form-grid">
        <div class="field">
          <label class="field-label" for="field-rep-name">Nome do repertório *</label>
          <input class="input" id="field-rep-name" required placeholder="Ex: Ensaio de Sábado" value="${escapeHtml(existingRep ? existingRep.name : '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="field-rep-desc">Descrição (opcional)</label>
          <input class="input" id="field-rep-desc" placeholder="Ex: Músicas acústicas para voz e violão" value="${escapeHtml(existingRep ? existingRep.description : '')}" />
        </div>
      </div>
    </form>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="submit" form="rep-form" class="btn btn-primary" id="btn-save-rep">
        ${isEdit ? 'Salvar' : 'Criar'}
      </button>
    </div>
  `, (root) => {
    root.querySelector('#rep-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = root.querySelector('#field-rep-name').value.trim();
      const description = root.querySelector('#field-rep-desc').value.trim();
      if (!name) return;

      const now = new Date().toISOString();
      if (isEdit) {
        existingRep.name = name;
        existingRep.description = description;
        existingRep.updatedAt = now;
        await persist();
        closeModal();
        render();
        showToast('Repertório atualizado');
      } else {
        const newRep = { id: generateId('rep'), name, description, songIds: [], createdAt: now, updatedAt: now };
        state.data.repertoires.unshift(newRep);
        state.expandedRepIds.add(newRep.id);
        await persist();
        closeModal();
        render();
        showToast('Repertório criado');
      }
    });
  });
}

function openManageRepSongsModal(rep) {
  const selectedSet = new Set(rep.songIds);
  const allSongs = [...state.data.songs].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Músicas em "${escapeHtml(rep.name)}"</h2>
        <div style="font-size:12px; color:var(--text-secondary);">Marque as músicas que pertencem a esta lista</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      ${!allSongs.length ? '<p style="color:var(--text-secondary);">Nenhuma música cadastrada ainda.</p>' : `
        <div class="check-list">
          ${allSongs.map((s) => `
            <label class="check-row">
              <input type="checkbox" value="${escapeHtml(s.id)}" ${selectedSet.has(s.id) ? 'checked' : ''} />
              <div style="flex:1; min-width:0;">
                <div style="font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(s.title)}</div>
                <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(s.artist)} • ${escapeHtml(s.preferredKey || s.key)}</div>
              </div>
            </label>
          `).join('')}
        </div>
      `}
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-save-rep-songs">Salvar lista</button>
    </div>
  `, (root) => {
    root.querySelector('#btn-save-rep-songs').addEventListener('click', async () => {
      const checked = Array.from(root.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
      const preserved = rep.songIds.filter((id) => checked.includes(id));
      const added = checked.filter((id) => !preserved.includes(id));
      rep.songIds = [...preserved, ...added];
      rep.updatedAt = new Date().toISOString();
      state.expandedRepIds.add(rep.id);
      await persist();
      closeModal();
      render();
      showToast('Repertório atualizado');
    });
  });
}

function openAddSongToRepModal(song) {
  const reps = state.data.repertoires;
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Adicionar a Repertório</h2>
        <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(song.title)}</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      ${!reps.length ? `
        <p style="color:var(--text-secondary); margin-top:0;">Você ainda não possui repertórios.</p>
        <button class="btn btn-primary btn-sm" id="btn-create-rep-from-song">${ICONS.plus} Criar repertório</button>
      ` : `
        <div class="check-list">
          ${reps.map((r) => `
            <label class="check-row">
              <input type="checkbox" value="${escapeHtml(r.id)}" ${r.songIds.includes(song.id) ? 'checked' : ''} />
              <div style="flex:1; min-width:0;">
                <div style="font-size:14px; font-weight:600;">${escapeHtml(r.name)}</div>
                <div style="font-size:12px; color:var(--text-secondary);">${r.songIds.length} músicas</div>
              </div>
            </label>
          `).join('')}
        </div>
      `}
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Fechar</button>
      ${reps.length ? '<button type="button" class="btn btn-primary" id="btn-confirm-song-reps">Salvar</button>' : ''}
    </div>
  `, (root) => {
    const createBtn = root.querySelector('#btn-create-rep-from-song');
    if (createBtn) createBtn.addEventListener('click', () => openRepertoireModal());
    const saveBtn = root.querySelector('#btn-confirm-song-reps');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const checkedIds = new Set(Array.from(root.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value));
        for (const r of state.data.repertoires) {
          const has = r.songIds.includes(song.id);
          if (checkedIds.has(r.id) && !has) {
            r.songIds.push(song.id);
            r.updatedAt = new Date().toISOString();
          } else if (!checkedIds.has(r.id) && has) {
            r.songIds = r.songIds.filter((id) => id !== song.id);
            r.updatedAt = new Date().toISOString();
          }
        }
        await persist();
        closeModal();
        showToast('Repertórios atualizados');
      });
    }
  });
}

function openConfirmModal({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm }) {
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${escapeHtml(title)}</h2>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <p style="margin:0; color:var(--text-secondary); line-height:1.5;">${escapeHtml(message)}</p>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="btn-confirm-action">${escapeHtml(confirmLabel)}</button>
    </div>
  `, (root) => {
    root.querySelector('#btn-confirm-action').addEventListener('click', async () => {
      await onConfirm();
      closeModal();
    });
  });
}

/**
 * Exportação e Restauração de Backup JSON Datado (AAAA-MM-DD-HHMMSS)
 */
function exportBackupJSON() {
  const payload = buildBackupPayload(state.data);
  const json = JSON.stringify(payload, null, 2);
  const filename = formatBackupFilename(new Date());
  downloadTextFile(json, filename, 'application/json');
  showToast(`Backup salvo: ${filename}`);
}

function openRestoreBackupModal() {
  let parsedBackup = null;

  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">Restaurar Backup JSON</h2>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        <div class="field">
          <label class="field-label" for="backup-file-input">Selecione o arquivo .json (V0.1.0 ou V0.2.0)</label>
          <input type="file" id="backup-file-input" class="input" accept=".json,application/json" />
        </div>
        <div id="backup-preview" style="display:none; padding:12px; border-radius:12px; background:var(--bg-surface); border:1px solid var(--border-subtle); font-size:13px;"></div>
        <div id="backup-error" style="display:none; color:var(--accent-chord); font-size:13px;"></div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn btn-secondary" id="btn-backup-merge" disabled>Mesclar</button>
      <button type="button" class="btn btn-danger" id="btn-backup-replace" disabled>Substituir tudo</button>
    </div>
  `, (root) => {
    const fileInput = root.querySelector('#backup-file-input');
    const previewEl = root.querySelector('#backup-preview');
    const errorEl = root.querySelector('#backup-error');
    const mergeBtn = root.querySelector('#btn-backup-merge');
    const replaceBtn = root.querySelector('#btn-backup-replace');

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        parsedBackup = parseBackupJSON(text);
        errorEl.style.display = 'none';
        previewEl.style.display = 'block';
        previewEl.innerHTML = `
          <strong>Backup válido (V${escapeHtml(parsedBackup.version)} • esquema v${parsedBackup.schemaVersion}):</strong><br/>
          • ${parsedBackup.songs.length} músicas<br/>
          • ${parsedBackup.repertoires.length} repertórios<br/>
          • ${parsedBackup.trash.length} na lixeira • ${parsedBackup.history.length} no histórico
          ${parsedBackup.exportedAt ? `<br/>• Exportado em: ${escapeHtml(formatDateTimePT(parsedBackup.exportedAt))}` : ''}
        `;
        mergeBtn.disabled = false;
        replaceBtn.disabled = false;
      } catch (err) {
        parsedBackup = null;
        previewEl.style.display = 'none';
        errorEl.style.display = 'block';
        errorEl.textContent = err.message;
        mergeBtn.disabled = true;
        replaceBtn.disabled = true;
      }
    });

    mergeBtn.addEventListener('click', async () => {
      if (!parsedBackup) return;
      state.data = mergeBackupData(state.data, parsedBackup);
      await persist();
      closeModal();
      render();
      showToast('Backup mesclado com sucesso');
    });

    replaceBtn.addEventListener('click', () => {
      if (!parsedBackup) return;
      openConfirmModal({
        title: 'Confirmar substituição total',
        message: `Isso substituirá todos os dados locais atuais pelas ${parsedBackup.songs.length} músicas e ${parsedBackup.repertoires.length} repertórios do arquivo de backup. Deseja continuar?`,
        confirmLabel: 'Substituir tudo',
        danger: true,
        onConfirm: async () => {
          state.data = await saveAppData({
            version: APP_VERSION,
            schemaVersion: SCHEMA_VERSION,
            songs: parsedBackup.songs,
            repertoires: parsedBackup.repertoires,
            trash: parsedBackup.trash,
            history: parsedBackup.history,
            rhythms: parsedBackup.rhythms,
            settings: parsedBackup.settings || state.data.settings
          });
          render();
          showToast('Todos os dados foram restaurados');
        }
      });
    });
  });
}

// ============================================================================
// Delegação Global de Eventos
// ============================================================================
appEl.addEventListener('click', async (e) => {
  // 1. Acorde clicável
  const chordTarget = e.target.closest('[data-chord]');
  if (chordTarget) {
    e.stopPropagation();
    const song = state.activeSongId ? getSongById(state.activeSongId) : null;
    const tuningId = chordTarget.dataset.tuning || (song ? song.tuning : 'standard');
    const customNotes = song ? song.customTuning : null;
    openChordModal(chordTarget.dataset.chord, tuningId, customNotes);
    return;
  }

  // 2. Navegação inferior (libera microfone ao sair das ferramentas)
  const tabTarget = e.target.closest('[data-tab]');
  if (tabTarget) {
    if (state.activeTab === 'tools' && tabTarget.dataset.tab !== 'tools') {
      stopTunerSafely();
    }
    state.activeTab = tabTarget.dataset.tab;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  // 3. Sub-abas de ferramentas musicais (libera microfone ao sair do afinador)
  const toolTab = e.target.closest('[data-tool-tab]');
  if (toolTab) {
    if (state.activeTool === 'tuner' && toolTab.dataset.toolTab !== 'tuner') {
      stopTunerSafely();
    }
    state.activeTool = toolTab.dataset.toolTab;
    render();
    return;
  }

  // 4. Filtros de biblioteca e tonalidade
  const songFilterEl = e.target.closest('[data-song-filter]');
  if (songFilterEl) {
    state.songFilter = songFilterEl.dataset.songFilter;
    render();
    return;
  }

  const keyQualityEl = e.target.closest('[data-key-quality]');
  if (keyQualityEl) {
    state.keyFilterQuality = keyQualityEl.dataset.keyQuality;
    state.keyFilterValue = '';
    render();
    return;
  }

  const keySourceEl = e.target.closest('[data-key-source]');
  if (keySourceEl) {
    state.keyFilterSource = keySourceEl.dataset.keySource;
    render();
    return;
  }

  const keyFilterEl = e.target.closest('[data-key-filter]');
  if (keyFilterEl) {
    state.keyFilterValue = keyFilterEl.dataset.keyFilter;
    render();
    return;
  }

  // 5. Modos de visualização na cifra
  const viewModeEl = e.target.closest('[data-view-mode]');
  if (viewModeEl) {
    state.activeViewMode = viewModeEl.dataset.viewMode;
    const song = getSongById(state.activeSongId);
    if (song) {
      song.viewMode = state.activeViewMode;
      await persist();
    }
    render();
    return;
  }

  // 6. Controles de Ferramentas (Afinador, Metrônomo, Acordes)
  const tunerModeEl = e.target.closest('[data-tuner-mode]');
  if (tunerModeEl) {
    state.tunerMode = tunerModeEl.dataset.tunerMode;
    tuner.configure({ mode: state.tunerMode });
    render();
    return;
  }

  const metroSigEl = e.target.closest('[data-metro-sig]');
  if (metroSigEl) {
    state.metroTimeSig = metroSigEl.dataset.metroSig;
    metronome.configure({ timeSignature: state.metroTimeSig });
    render();
    return;
  }

  const metroSubEl = e.target.closest('[data-metro-sub]');
  if (metroSubEl) {
    state.metroSubdivision = Number(metroSubEl.dataset.metroSub);
    metronome.configure({ subdivision: state.metroSubdivision });
    render();
    return;
  }

  const chordCatEl = e.target.closest('[data-chord-cat]');
  if (chordCatEl) {
    state.chordCategory = chordCatEl.dataset.chordCat;
    render();
    return;
  }

  // 7. Configurações rápidas
  const themeBtn = e.target.closest('[data-setting-theme]');
  if (themeBtn) {
    state.data.settings.theme = themeBtn.dataset.settingTheme;
    await persist();
    render();
    return;
  }

  const accBtn = e.target.closest('[data-setting-acc]');
  if (accBtn) {
    state.data.settings.accidentalMode = accBtn.dataset.settingAcc;
    await persist();
    render();
    return;
  }

  const stripBtn = e.target.closest('[data-setting-strip]');
  if (stripBtn) {
    state.data.settings.showChordStrip = stripBtn.dataset.settingStrip === 'true';
    await persist();
    render();
    return;
  }

  const chordColorBtn = e.target.closest('[data-setting-chord-color]');
  if (chordColorBtn) {
    state.data.settings.chordColor = chordColorBtn.dataset.settingChordColor;
    await persist();
    render();
    return;
  }

  const lyricColorBtn = e.target.closest('[data-setting-lyric-color]');
  if (lyricColorBtn) {
    state.data.settings.lyricColor = lyricColorBtn.dataset.settingLyricColor;
    await persist();
    render();
    return;
  }

  const stageMetaBtn = e.target.closest('[data-setting-stage-meta]');
  if (stageMetaBtn) {
    state.data.settings.stageShowMeta = stageMetaBtn.dataset.settingStageMeta === 'true';
    await persist();
    render();
    return;
  }

  const stageNotesBtn = e.target.closest('[data-setting-stage-notes]');
  if (stageNotesBtn) {
    state.data.settings.stageShowNotes = stageNotesBtn.dataset.settingStageNotes === 'true';
    await persist();
    render();
    return;
  }

  // 8. Ações gerais
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;

  if (action === 'toggle-key-filter') {
    state.keyFilterOpen = !state.keyFilterOpen;
    render();
    return;
  }

  if (action === 'toggle-favorite') {
    e.stopPropagation();
    const song = getSongById(actionEl.dataset.id);
    if (song) {
      song.favorite = !song.favorite;
      await persist();
      render();
      showToast(song.favorite ? 'Adicionada às favoritas' : 'Removida das favoritas');
    }
    return;
  }

  if (action === 'open-song') {
    await openSong(actionEl.dataset.id);
    return;
  }

  if (action === 'open-song-in-rep') {
    await openSong(actionEl.dataset.songId, actionEl.dataset.repId);
    return;
  }

  if (action === 'close-song') {
    closeSong();
    return;
  }

  if (action === 'open-new-song') {
    openSongEditorModal(null);
    return;
  }

  if (action === 'open-edit-song') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openSongEditorModal(song);
    return;
  }

  if (action === 'open-song-menu') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openSongActionMenu(song);
    return;
  }

  if (action === 'open-notes-modal') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openNotesModal(song);
    return;
  }

  if (action === 'open-pdf-modal') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openPdfExportModal(song);
    return;
  }

  if (action === 'open-share-modal') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openShareModal(song);
    return;
  }

  if (action === 'open-song-metronome') {
    const song = getSongById(state.activeSongId);
    if (song) openSongMetronomeModal(song);
    return;
  }

  if (action === 'clear-song-filters') {
    state.songSearch = '';
    state.songFilter = 'all';
    state.keyFilterValue = '';
    state.keyFilterQuality = 'all';
    render();
    return;
  }

  if (action === 'clear-history') {
    openConfirmModal({
      title: 'Limpar histórico',
      message: 'Deseja limpar o histórico local de músicas tocadas recentemente?',
      confirmLabel: 'Limpar',
      danger: true,
      onConfirm: async () => {
        state.data = clearSongHistory(state.data);
        await persist();
        render();
        showToast('Histórico limpo');
      }
    });
    return;
  }

  // Transposição
  if (action === 'transpose-up') {
    state.soundingOffset = (state.soundingOffset + 1) % 12;
    render();
    return;
  }

  if (action === 'transpose-down') {
    state.soundingOffset = (state.soundingOffset - 1 + 12) % 12;
    render();
    return;
  }

  if (action === 'open-key-picker') {
    openKeyAndCapoModal();
    return;
  }

  // Fonte, espaçamentos e personalização
  if (action === 'font-inc' || action === 'font-dec') {
    const delta = action === 'font-inc' ? 1 : -1;
    state.data.settings.fontSize = Math.max(12, Math.min(28, state.data.settings.fontSize + delta));
    await persist();
    applyThemeAndPrefs();
    const r = document.getElementById('font-size-readout');
    if (r) r.textContent = `${state.data.settings.fontSize}px`;
    else render();
    return;
  }

  if (action === 'lineheight-inc' || action === 'lineheight-dec') {
    const delta = action === 'lineheight-inc' ? 0.08 : -0.08;
    const cur = Number(state.data.settings.lineHeight || 1.52);
    state.data.settings.lineHeight = +Math.max(1.2, Math.min(2.2, cur + delta)).toFixed(2);
    await persist();
    render();
    return;
  }

  if (action === 'secspace-inc' || action === 'secspace-dec') {
    const delta = action === 'secspace-inc' ? 2 : -2;
    const cur = Number(state.data.settings.sectionSpacing ?? 16);
    state.data.settings.sectionSpacing = Math.max(8, Math.min(32, cur + delta));
    await persist();
    render();
    return;
  }

  if (action === 'reset-visual-prefs') {
    state.data.settings = {
      ...state.data.settings,
      theme: DEFAULT_SETTINGS.theme,
      fontSize: DEFAULT_SETTINGS.fontSize,
      chordColor: DEFAULT_SETTINGS.chordColor,
      lyricColor: DEFAULT_SETTINGS.lyricColor,
      lineHeight: DEFAULT_SETTINGS.lineHeight,
      sectionSpacing: DEFAULT_SETTINGS.sectionSpacing,
      showChordStrip: DEFAULT_SETTINGS.showChordStrip
    };
    await persist();
    render();
    showToast('Configurações visuais da BoldUp restauradas');
    return;
  }

  // Rolagem automática (salva individualmente na música)
  if (action === 'toggle-scroll') {
    toggleAutoScroll();
    return;
  }

  if (action === 'speed-inc' || action === 'speed-dec') {
    const delta = action === 'speed-inc' ? 0.5 : -0.5;
    const song = getSongById(state.activeSongId);
    const next = Math.max(0.5, Math.min(5, +(getEffectiveScrollSpeed(song) + delta).toFixed(1)));
    if (song) {
      song.scrollSpeed = next;
      song.updatedAt = new Date().toISOString();
    } else {
      state.data.settings.scrollSpeed = next;
    }
    await persist();
    render();
    return;
  }

  // Modo apresentação & navegação no setlist
  if (action === 'enter-stage') {
    enterStageMode();
    return;
  }

  if (action === 'exit-stage') {
    exitStageMode();
    return;
  }

  if (action === 'setlist-prev' || action === 'setlist-next') {
    const rep = getRepertoireById(state.activeSetlistId);
    if (!rep) return;
    const validIds = rep.songIds.filter((id) => Boolean(getSongById(id)));
    const idx = validIds.indexOf(state.activeSongId);
    const nextIdx = action === 'setlist-prev' ? idx - 1 : idx + 1;
    if (nextIdx >= 0 && nextIdx < validIds.length) {
      const wasStage = state.stageMode;
      await openSong(validIds[nextIdx], rep.id);
      if (wasStage) enterStageMode();
    }
    return;
  }

  // Afinador
  if (action === 'toggle-tuner') {
    await toggleTuner();
    return;
  }

  if (action === 'tuner-a4-inc' || action === 'tuner-a4-dec' || action === 'tuner-a4-reset') {
    const cur = state.data.settings.tunerA4 || 440;
    state.data.settings.tunerA4 = action === 'tuner-a4-reset'
      ? 440
      : Math.max(415, Math.min(465, cur + (action === 'tuner-a4-inc' ? 1 : -1)));
    tuner.configure({ a4Ref: state.data.settings.tunerA4 });
    await persist();
    render();
    return;
  }

  if (action === 'tuner-lock-string') {
    const idx = Number(actionEl.dataset.stringIdx);
    state.tunerLockedString = state.tunerLockedString === idx ? null : idx;
    tuner.configure({ lockedStringIndex: state.tunerLockedString });
    render();
    return;
  }

  // Metrônomo
  if (action === 'toggle-metronome') {
    await toggleMetronome();
    return;
  }

  if (action === 'metro-bpm-step') {
    state.metroBpm = Math.max(30, Math.min(300, state.metroBpm + Number(actionEl.dataset.delta)));
    metronome.configure({ bpm: state.metroBpm });
    render();
    return;
  }

  if (action === 'metro-tap') {
    const tapped = tapTempo.tap();
    if (tapped) {
      state.metroBpm = tapped;
      metronome.configure({ bpm: tapped });
      render();
    } else {
      showToast('Continue tocando no ritmo para detectar o BPM');
    }
    return;
  }

  // Batidas / Ritmos
  if (action === 'open-rhythm-editor') {
    const existing = actionEl.dataset.id ? getRhythmById(actionEl.dataset.id) : null;
    openRhythmEditorModal(existing);
    return;
  }

  if (action === 'delete-rhythm') {
    const r = getRhythmById(actionEl.dataset.id);
    if (!r) return;
    openConfirmModal({
      title: 'Excluir padrão rítmico',
      message: `Excluir o padrão personalizado "${r.name}"?`,
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        state.data.rhythms = (state.data.rhythms || []).filter((item) => item.id !== r.id);
        for (const s of state.data.songs) {
          if (s.rhythmId === r.id) s.rhythmId = '';
        }
        await persist();
        render();
        showToast('Padrão rítmico excluído');
      }
    });
    return;
  }

  if (action === 'load-rhythm-metronome') {
    const r = getRhythmById(actionEl.dataset.id);
    if (!r) return;
    state.metroBpm = r.bpm;
    state.metroTimeSig = r.timeSignature;
    metronome.configure({ bpm: r.bpm, timeSignature: r.timeSignature });
    state.activeTool = 'metronome';
    render();
    showToast(`Metrônomo configurado: ${r.bpm} BPM (${r.timeSignature})`);
    return;
  }

  // Lixeira
  if (action === 'restore-trash-song') {
    const res = restoreSongFromTrash(state.data, actionEl.dataset.id);
    if (res.restoredSong) {
      state.data = res.data;
      await persist();
      render();
      const repNote = res.restoredRepertoires > 0 ? ` e restaurada em ${res.restoredRepertoires} repertório(s)` : '';
      showToast(`"${res.restoredSong.title}" restaurada${repNote}`);
    }
    return;
  }

  if (action === 'perm-delete-trash-song') {
    const entry = (state.data.trash || []).find((t) => t.song?.id === actionEl.dataset.id);
    if (!entry) return;
    openConfirmModal({
      title: 'Excluir permanentemente',
      message: `Deseja excluir permanentemente "${entry.song.title}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir para sempre',
      danger: true,
      onConfirm: async () => {
        state.data = permanentlyDeleteFromTrash(state.data, entry.song.id);
        await persist();
        render();
        showToast('Cifra excluída permanentemente');
      }
    });
    return;
  }

  if (action === 'empty-trash') {
    const count = (state.data.trash || []).length;
    openConfirmModal({
      title: 'Esvaziar lixeira',
      message: `Deseja excluir permanentemente todas as ${count} cifras da lixeira? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Esvaziar lixeira',
      danger: true,
      onConfirm: async () => {
        state.data = emptyTrash(state.data);
        await persist();
        render();
        showToast('Lixeira esvaziada');
      }
    });
    return;
  }

  // Acordes, Importação, Repertórios e Backup
  if (action === 'open-chord') {
    openChordModal(actionEl.dataset.chord, actionEl.dataset.tuning || 'standard');
    return;
  }

  if (action === 'open-import-modal') {
    openImportModal();
    return;
  }

  if (action === 'open-new-repertoire') {
    openRepertoireModal(null);
    return;
  }

  if (action === 'edit-repertoire') {
    const rep = getRepertoireById(actionEl.dataset.id);
    if (rep) openRepertoireModal(rep);
    return;
  }

  if (action === 'delete-repertoire') {
    const rep = getRepertoireById(actionEl.dataset.id);
    if (!rep) return;
    openConfirmModal({
      title: 'Excluir repertório',
      message: `Excluir a lista "${rep.name}"? Suas músicas continuarão salvas na biblioteca.`,
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        state.data.repertoires = state.data.repertoires.filter((r) => r.id !== rep.id);
        await persist();
        render();
        showToast('Repertório excluído');
      }
    });
    return;
  }

  if (action === 'toggle-rep') {
    const id = actionEl.dataset.id;
    if (state.expandedRepIds.has(id)) state.expandedRepIds.delete(id);
    else state.expandedRepIds.add(id);
    render();
    return;
  }

  if (action === 'play-repertoire') {
    const rep = getRepertoireById(actionEl.dataset.id);
    if (rep && rep.songIds.length) {
      const firstValid = rep.songIds.find((id) => Boolean(getSongById(id)));
      if (firstValid) await openSong(firstValid, rep.id);
    }
    return;
  }

  if (action === 'manage-rep-songs') {
    const rep = getRepertoireById(actionEl.dataset.id);
    if (rep) openManageRepSongsModal(rep);
    return;
  }

  if (action === 'move-rep-song') {
    const rep = getRepertoireById(actionEl.dataset.repId);
    const idx = Number(actionEl.dataset.index);
    const dir = Number(actionEl.dataset.dir);
    if (!rep) return;
    const target = idx + dir;
    if (target >= 0 && target < rep.songIds.length) {
      const tmp = rep.songIds[idx];
      rep.songIds[idx] = rep.songIds[target];
      rep.songIds[target] = tmp;
      rep.updatedAt = new Date().toISOString();
      await persist();
      render();
    }
    return;
  }

  if (action === 'remove-rep-song') {
    const rep = getRepertoireById(actionEl.dataset.repId);
    if (!rep) return;
    rep.songIds = rep.songIds.filter((id) => id !== actionEl.dataset.songId);
    rep.updatedAt = new Date().toISOString();
    await persist();
    render();
    return;
  }

  if (action === 'open-add-to-rep') {
    const song = getSongById(actionEl.dataset.id);
    if (song) openAddSongToRepModal(song);
    return;
  }

  if (action === 'export-backup') {
    exportBackupJSON();
    return;
  }

  if (action === 'open-restore-modal') {
    openRestoreBackupModal();
    return;
  }

  if (action === 'install-pwa') {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      const res = await state.deferredInstallPrompt.userChoice;
      if (res && res.outcome === 'accepted') showToast('BoldUp Cifras instalado!');
      state.deferredInstallPrompt = null;
      render();
    }
    return;
  }

  if (action === 'apply-sw-update') {
    if (state.isEditingSong || state.stageMode) {
      showToast('Conclua a edição ou saia do modo apresentação antes de atualizar.');
      return;
    }
    if (state.swWaitingWorker) {
      state.swWaitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
    return;
  }

  if (action === 'reset-demo-data') {
    openConfirmModal({
      title: 'Restaurar exemplos iniciais',
      message: 'Isso adicionará novamente as músicas de exemplo originais e de domínio público sem apagar suas cifras próprias.',
      confirmLabel: 'Restaurar',
      onConfirm: async () => {
        state.data = mergeBackupData(state.data, {
          songs: structuredClone(INITIAL_SONGS),
          repertoires: structuredClone(INITIAL_REPERTOIRES),
          settings: null
        });
        await persist();
        render();
        showToast('Exemplos iniciais restaurados');
      }
    });
  }
});

// Atalhos e segurança de recursos de hardware
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modalRoot.innerHTML) closeModal();
    else if (state.stageMode) exitStageMode();
  }
});

window.addEventListener('pagehide', () => {
  stopTunerSafely();
  stopMetronomeSafely();
  releaseWakeLock();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopTunerSafely();
  }
});

// Eventos PWA & Rede
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.deferredInstallPrompt = e;
  render();
});

window.addEventListener('appinstalled', () => {
  state.deferredInstallPrompt = null;
  render();
  showToast('BoldUp Cifras instalado na tela inicial');
});

window.addEventListener('online', () => {
  state.isOnline = true;
  if (state.activeTab === 'settings' && !state.activeSongId) render();
});

window.addEventListener('offline', () => {
  state.isOnline = false;
  if (state.activeTab === 'settings' && !state.activeSongId) render();
});

// ============================================================================
// Inicialização & Atualização Segura do Service Worker
// ============================================================================
let reloadingForSw = false;

async function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      state.swRegistered = true;

      const notifyWaiting = (worker) => {
        state.swWaitingWorker = worker;
        state.updateAvailable = true;
        if (!state.isEditingSong && !state.stageMode) render();
      };

      if (reg.waiting && navigator.serviceWorker.controller) {
        notifyWaiting(reg.waiting);
      }

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            notifyWaiting(installing);
          }
        });
      });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloadingForSw) return;
        if (state.isEditingSong || state.stageMode) return;
        reloadingForSw = true;
        window.location.reload();
      });
    } catch {
      state.swRegistered = false;
    }
  }
}

async function init() {
  state.data = await loadAppData();
  for (const r of state.data.repertoires) {
    state.expandedRepIds.add(r.id);
  }
  applyThemeAndPrefs();
  render();
  await registerServiceWorker();
  if (state.activeTab === 'settings') render();
}

init();
