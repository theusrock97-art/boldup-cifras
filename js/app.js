/**
 * BoldUp Cifras V0.1.0 — Aplicação Principal (Mobile-First Offline PWA)
 */

import {
  ALL_KEYS,
  KEY_PICKER_MAJOR,
  KEY_PICKER_MINOR,
  isChordLine,
  isChordToken,
  isSectionLine,
  transposeKey,
  transposeContent,
  getSemitoneDiff,
  extractUniqueChords,
  detectKeyFromContent,
  isChordProFormat,
  parseChordPro,
  parsePlainTextCifra,
  toChordPro,
  stripChordWrappers
} from './music.js';

import {
  CHORD_CATEGORIES,
  getAllChords,
  lookupChord,
  renderChordSVG
} from './chords.js';

import {
  APP_VERSION,
  DEFAULT_SETTINGS,
  loadAppData,
  saveAppData,
  buildBackupPayload,
  parseBackupJSON,
  mergeBackupData,
  generateId
} from './storage.js';

import { INITIAL_SONGS, INITIAL_REPERTOIRES } from './seed.js';
import { ICONS } from './icons.js';

// ============================================================================
// Estado da Aplicação
// ============================================================================
const state = {
  data: {
    version: APP_VERSION,
    songs: [],
    repertoires: [],
    settings: { ...DEFAULT_SETTINGS }
  },
  // Navegação
  activeTab: 'songs', // 'songs' | 'repertoires' | 'chords' | 'settings'
  activeSongId: null,
  activeSetlistId: null, // quando aberta a partir de um repertório

  // Filtros Biblioteca
  songSearch: '',
  songFilter: 'all', // 'all' | 'favorites' | genre:<name>
  songSort: 'title', // 'title' | 'artist' | 'recent' | 'key'

  // Filtros Acordes
  chordSearch: '',
  chordCategory: 'all',

  // Repertórios expandidos
  expandedRepIds: new Set(),

  // Visualizador da Música
  transposeSteps: 0,
  stageMode: false,
  stageDockVisible: true,
  isScrolling: false,
  scrollFrameId: null,
  scrollLastTs: 0,
  scrollCarry: 0,
  wakeLock: null,

  // PWA & Conectividade
  deferredInstallPrompt: null,
  swRegistered: false,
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

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastRoot.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

function applyThemeAndPrefs() {
  const { theme, fontSize } = state.data.settings;
  document.documentElement.setAttribute('data-theme', theme);
  document.body.setAttribute('data-theme', theme);
  document.documentElement.style.setProperty('--chord-font-size', `${fontSize}px`);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#F6F6F7' : '#09090B');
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

function getUniqueGenres() {
  const set = new Set();
  for (const s of state.data.songs) {
    if (s.genre && s.genre.trim()) set.add(s.genre.trim());
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// ============================================================================
// Rolagem Automática & Wake Lock (Tela sempre acesa no palco)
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
    if (!state.scrollLastTs) {
      state.scrollLastTs = ts;
    }
    const dt = Math.min(100, ts - state.scrollLastTs) / 1000;
    state.scrollLastTs = ts;

    // Velocidade suave: speed 1.0 = ~26 px/seg, speed 5.0 = ~130 px/seg
    const pxPerSec = state.data.settings.scrollSpeed * 26;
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
  if (state.isScrolling) {
    stopAutoScroll();
  } else {
    startAutoScroll();
  }
}

function updateScrollPlayButtons() {
  const btns = document.querySelectorAll('[data-action="toggle-scroll"]');
  btns.forEach((btn) => {
    btn.innerHTML = state.isScrolling ? ICONS.pause : ICONS.play;
    btn.classList.toggle('is-accent', state.isScrolling);
    btn.setAttribute('aria-label', state.isScrolling ? 'Pausar rolagem' : 'Iniciar rolagem automática');
  });
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !state.wakeLock) {
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
      });
    }
  } catch {
    // Dispositivo ou navegador não suporta Wake Lock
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
// Renderização da Cifra (Linhas + Acordes Clicáveis)
// ============================================================================
function renderChordSheetHTML(content) {
  const lines = String(content || '').split(/\r?\n/);
  const out = [];

  for (const line of lines) {
    if (!line.trim()) {
      out.push('<div class="sheet-line sheet-line-blank"></div>');
      continue;
    }

    if (isSectionLine(line)) {
      const cleanSection = line.trim().replace(/^\[|\]$/g, '').replace(/:$/, '');
      out.push(`<div class="sheet-line"><span class="sheet-line-section">${escapeHtml(cleanSection)}</span></div>`);
      continue;
    }

    if (isChordLine(line)) {
      const parts = line.split(/(\s+)/);
      const htmlLine = parts
        .map((part) => {
          if (!part || /^\s+$/.test(part)) return escapeHtml(part);
          if (isChordToken(part)) {
            const { core: clean } = stripChordWrappers(part);
            return `<span class="inline-chord" data-chord="${escapeHtml(clean)}" role="button" tabindex="0" title="Ver diagrama de ${escapeHtml(clean)}">${escapeHtml(part)}</span>`;
          }
          return escapeHtml(part);
        })
        .join('');
      out.push(`<div class="sheet-line sheet-line-chord">${htmlLine}</div>`);
      continue;
    }

    out.push(`<div class="sheet-line sheet-line-lyric">${escapeHtml(line)}</div>`);
  }

  return out.join('');
}

// ============================================================================
// Navegação & Views
// ============================================================================
function openSong(songId, setlistId = null) {
  stopAutoScroll();
  state.activeSongId = songId;
  state.activeSetlistId = setlistId;
  state.transposeSteps = 0;
  state.stageMode = false;
  state.stageDockVisible = true;
  document.body.classList.remove('stage-mode');
  releaseWakeLock();
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeSong() {
  stopAutoScroll();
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

function getFilteredSongs() {
  const q = state.songSearch.trim().toLowerCase();
  let list = [...state.data.songs];

  if (state.songFilter === 'favorites') {
    list = list.filter((s) => s.favorite);
  } else if (state.songFilter.startsWith('genre:')) {
    const genre = state.songFilter.slice(6);
    list = list.filter((s) => (s.genre || '').trim() === genre);
  }

  if (q) {
    list = list.filter(
      (s) =>
        (s.title || '').toLowerCase().includes(q) ||
        (s.artist || '').toLowerCase().includes(q) ||
        (s.genre || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (state.songSort === 'artist') {
      return (a.artist || '').localeCompare(b.artist || '', 'pt-BR') || (a.title || '').localeCompare(b.title || '', 'pt-BR');
    }
    if (state.songSort === 'recent') {
      return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    }
    if (state.songSort === 'key') {
      return (a.key || '').localeCompare(b.key || '', 'pt-BR');
    }
    return (a.title || '').localeCompare(b.title || '', 'pt-BR');
  });

  return list;
}

function renderSongsListMarkup() {
  const songs = getFilteredSongs();

  if (!songs.length) {
    const hasFilter = state.songSearch.trim() || state.songFilter !== 'all';
    return `
      <div class="empty-state">
        <div class="empty-icon">${ICONS.music}</div>
        <h3>${hasFilter ? 'Nenhuma música encontrada' : 'Sua biblioteca está vazia'}</h3>
        <p>${hasFilter ? 'Tente outro termo de busca ou limpe os filtros selecionados.' : 'Cadastre sua primeira cifra ou importe no formato Texto ou ChordPro.'}</p>
        ${hasFilter
          ? `<button class="btn btn-secondary btn-sm" data-action="clear-song-filters">Limpar filtros</button>`
          : `<button class="btn btn-primary btn-sm" data-action="open-new-song">${ICONS.plus} Adicionar cifra</button>`
        }
      </div>
    `;
  }

  return `
    <div class="song-list">
      ${songs.map((song) => `
        <article class="song-card" data-action="open-song" data-id="${escapeHtml(song.id)}" role="button" tabindex="0">
          <div class="song-key-badge" aria-label="Tom ${escapeHtml(song.key || 'C')}">${escapeHtml(song.key || 'C')}</div>
          <div class="song-card-body">
            <h2 class="song-card-title">${escapeHtml(song.title)}</h2>
            <div class="song-card-meta">
              <span class="song-card-artist">${escapeHtml(song.artist || 'Artista desconhecido')}</span>
              ${song.genre ? `<span class="meta-dot">•</span><span class="genre-tag">${escapeHtml(song.genre)}</span>` : ''}
            </div>
          </div>
          <div class="song-card-actions">
            <button
              class="fav-btn ${song.favorite ? 'is-fav' : ''}"
              data-action="toggle-favorite"
              data-id="${escapeHtml(song.id)}"
              aria-label="${song.favorite ? 'Remover dos favoritos' : 'Marcar como favorita'}"
              title="${song.favorite ? 'Favorita' : 'Favoritar'}"
            >
              ${song.favorite ? ICONS.heartFill : ICONS.heart}
            </button>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderLibraryView() {
  const genres = getUniqueGenres();
  const favCount = state.data.songs.filter((s) => s.favorite).length;
  const totalFiltered = getFilteredSongs().length;

  return `
    <section aria-label="Biblioteca de músicas">
      <div class="search-box">
        ${ICONS.search}
        <input
          id="song-search-input"
          class="search-input"
          type="search"
          placeholder="Buscar por música ou artista..."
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
        ${genres.map((g) => `
          <button class="chip ${state.songFilter === `genre:${g}` ? 'is-active' : ''}" data-song-filter="genre:${escapeHtml(g)}">
            ${escapeHtml(g)}
          </button>
        `).join('')}
      </div>

      <div class="section-meta">
        <span class="section-label" id="songs-count-label">${totalFiltered} ${totalFiltered === 1 ? 'música' : 'músicas'}</span>
        <select id="song-sort-select" class="sort-select" aria-label="Ordenar músicas">
          <option value="title" ${state.songSort === 'title' ? 'selected' : ''}>Ordenar: Título A-Z</option>
          <option value="artist" ${state.songSort === 'artist' ? 'selected' : ''}>Ordenar: Artista</option>
          <option value="key" ${state.songSort === 'key' ? 'selected' : ''}>Ordenar: Tom</option>
          <option value="recent" ${state.songSort === 'recent' ? 'selected' : ''}>Ordenar: Recentes</option>
        </select>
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
          <p>Monte listas personalizadas para ensaios, shows ou momentos acústicos e navegue entre músicas rapidamente.</p>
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
                      <div class="rep-song-sub">${escapeHtml(s.artist)} • <strong style="color:var(--accent-chord); font-family:var(--font-mono);">${escapeHtml(s.key)}</strong></div>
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

function getFilteredChords() {
  const q = state.chordSearch.trim().toLowerCase();
  return getAllChords().filter((c) => {
    if (state.chordCategory !== 'all' && c.category !== state.chordCategory) return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.label.toLowerCase().includes(q);
  });
}

function renderChordsGridMarkup() {
  const chords = getFilteredChords();
  if (!chords.length) {
    return `
      <div class="empty-state">
        <div class="empty-icon">${ICONS.grid}</div>
        <h3>Acorde não encontrado</h3>
        <p>Tente buscar pela cifra (ex: G, Am7, C7M, D/F#) ou mude a categoria.</p>
      </div>
    `;
  }

  return `
    <div class="chords-grid">
      ${chords.map((chord) => `
        <article class="chord-card" data-action="open-chord" data-chord="${escapeHtml(chord.name)}" role="button" tabindex="0">
          <div class="chord-card-name">${escapeHtml(chord.name)}</div>
          ${renderChordSVG(chord.voicings[0])}
          <div class="chord-card-sub">${escapeHtml(chord.voicings.length > 1 ? `${chord.voicings.length} posições` : chord.voicings[0].name)}</div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderChordsView() {
  const filtered = getFilteredChords();
  return `
    <section aria-label="Dicionário de acordes de violão">
      <div class="search-box">
        ${ICONS.search}
        <input
          id="chord-search-input"
          class="search-input"
          type="search"
          placeholder="Buscar acorde (ex: Am7, C7M, D/F#, F)..."
          value="${escapeHtml(state.chordSearch)}"
          autocomplete="off"
        />
        ${state.chordSearch ? `<button class="search-clear" id="clear-chord-search" aria-label="Limpar busca">${ICONS.x}</button>` : ''}
      </div>

      <div class="chip-strip" role="tablist" aria-label="Categorias de acordes">
        ${CHORD_CATEGORIES.map((cat) => `
          <button class="chip ${state.chordCategory === cat.id ? 'is-active' : ''}" data-chord-cat="${cat.id}">
            ${cat.label}
          </button>
        `).join('')}
      </div>

      <div class="section-meta">
        <span class="section-label" id="chords-count-label">${filtered.length} ${filtered.length === 1 ? 'acorde' : 'acordes'} • Afinação Padrão (E A D G B e)</span>
      </div>

      <div id="chord-grid-region">
        ${renderChordsGridMarkup()}
      </div>
    </section>
  `;
}

function renderSettingsView() {
  const { theme, accidentalMode, fontSize, showChordStrip } = state.data.settings;
  const isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;

  return `
    <section aria-label="Ajustes, importação e backup">
      <div class="settings-group-title">Aparência & Leitura</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Tema do aplicativo</div>
            <div class="setting-desc">Modo escuro otimizado para leitura em palco</div>
          </div>
          <div class="segmented">
            <button class="${theme === 'dark' ? 'is-active' : ''}" data-setting-theme="dark">Escuro</button>
            <button class="${theme === 'light' ? 'is-active' : ''}" data-setting-theme="light">Claro</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Notação de acidentes</div>
            <div class="setting-desc">Preferência ao transpor cifras</div>
          </div>
          <div class="segmented">
            <button class="${accidentalMode === 'auto' ? 'is-active' : ''}" data-setting-acc="auto">Auto</button>
            <button class="${accidentalMode === 'sharp' ? 'is-active' : ''}" data-setting-acc="sharp">#</button>
            <button class="${accidentalMode === 'flat' ? 'is-active' : ''}" data-setting-acc="flat">b</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Tamanho padrão da fonte</div>
            <div class="setting-desc">Aplicado na leitura das cifras (${fontSize}px)</div>
          </div>
          <div class="control-group">
            <button class="ctrl-btn" data-action="font-dec" aria-label="Diminuir fonte">A-</button>
            <span class="ctrl-readout is-neutral">${fontSize}</span>
            <button class="ctrl-btn" data-action="font-inc" aria-label="Aumentar fonte">A+</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Barra de acordes da música</div>
            <div class="setting-desc">Exibir resumo clicável de acordes no topo da cifra</div>
          </div>
          <div class="segmented">
            <button class="${showChordStrip ? 'is-active' : ''}" data-setting-strip="true">Sim</button>
            <button class="${!showChordStrip ? 'is-active' : ''}" data-setting-strip="false">Não</button>
          </div>
        </div>
      </div>

      <div class="settings-group-title">Importação & Backup Local (JSON)</div>
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Importar cifra (Texto ou ChordPro)</div>
            <div class="setting-desc">Cole uma cifra ou carregue arquivo .txt / .cho / .chordpro</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-settings-import" data-action="open-import-modal">
            ${ICONS.upload} Importar
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Exportar backup completo</div>
            <div class="setting-desc">Baixa todas as músicas (${state.data.songs.length}), repertórios (${state.data.repertoires.length}) e ajustes em JSON</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-export-backup" data-action="export-backup">
            ${ICONS.download} Exportar
          </button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-title">Restaurar backup JSON</div>
            <div class="setting-desc">Mescle ou substitua seus dados a partir de um arquivo JSON</div>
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
            <div class="setting-desc">Uso pessoal • 100% gratuito • Sem anúncios • Dados locais</div>
          </div>
          <button class="btn btn-ghost btn-sm" data-action="reset-demo-data" title="Restaurar músicas de exemplo iniciais">
            Restaurar exemplos
          </button>
        </div>
      </div>
    </section>
  `;
}

function renderSongView() {
  const song = getSongById(state.activeSongId);
  if (!song) {
    closeSong();
    return '';
  }

  const accMode = state.data.settings.accidentalMode;
  const currentKey = transposeKey(song.key || 'C', state.transposeSteps, accMode);
  const transposedContent = transposeContent(song.content, state.transposeSteps, currentKey, accMode);
  const uniqueChords = extractUniqueChords(transposedContent);
  const sheetHtml = renderChordSheetHTML(transposedContent);

  // Contexto de repertório (se aberto via lista)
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

  // Modo Apresentação (Sem Distrações)
  if (state.stageMode) {
    return `
      <div class="stage-top-minimal" id="stage-surface">
        <div class="stage-head-text">
          <h1 class="stage-title">${escapeHtml(song.title)}</h1>
          <div class="stage-meta">
            ${escapeHtml(song.artist || '')} • Tom <strong>${escapeHtml(currentKey)}</strong>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" id="btn-exit-stage" data-action="exit-stage" aria-label="Sair do modo apresentação" title="Sair do modo apresentação">
          ${ICONS.exitStage} Sair
        </button>
      </div>

      <div class="chord-sheet-wrap" id="stage-sheet-tap" style="padding-bottom: 110px;">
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
        <span class="ctrl-readout is-neutral">${state.data.settings.scrollSpeed.toFixed(1)}x</span>
        <button class="ctrl-btn" data-action="speed-inc" aria-label="Aumentar velocidade">+</button>

        <div class="stage-divider"></div>

        <button class="ctrl-btn" data-action="transpose-down" aria-label="Baixar meio tom">♭</button>
        <span class="ctrl-readout" data-action="open-key-picker" title="Escolher tom">${escapeHtml(currentKey)}</span>
        <button class="ctrl-btn" data-action="transpose-up" aria-label="Subir meio tom">♯</button>

        <div class="stage-divider"></div>

        <button class="ctrl-btn" data-action="font-dec" aria-label="Diminuir fonte">A-</button>
        <button class="ctrl-btn" data-action="font-inc" aria-label="Aumentar fonte">A+</button>
      </div>
    `;
  }

  // Modo Normal de Visualização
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
          <span>Tom <span class="song-header-key">${escapeHtml(currentKey)}</span>${state.transposeSteps !== 0 ? ` (orig. ${escapeHtml(song.key || 'C')})` : ''}</span>
        </div>
      </div>
      <button class="icon-btn ${song.favorite ? 'is-active' : ''}" id="btn-song-fav" data-action="toggle-favorite" data-id="${escapeHtml(song.id)}" aria-label="Favoritar">
        ${song.favorite ? ICONS.heartFill : ICONS.heart}
      </button>
      <button class="icon-btn" id="btn-song-edit" data-action="open-edit-song" data-id="${escapeHtml(song.id)}" aria-label="Editar música" title="Editar">
        ${ICONS.edit}
      </button>
      <button class="icon-btn is-active" id="btn-enter-stage" data-action="enter-stage" aria-label="Modo apresentação" title="Modo apresentação sem distrações">
        ${ICONS.stage}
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
        <div class="control-group" aria-label="Transposição de tom">
          <button class="ctrl-btn" id="btn-transpose-down" data-action="transpose-down" aria-label="Baixar meio tom">− ½</button>
          <button class="ctrl-readout" id="btn-key-picker" data-action="open-key-picker" title="Selecionar tom ou salvar transposição">
            ${escapeHtml(currentKey)}
          </button>
          <button class="ctrl-btn" id="btn-transpose-up" data-action="transpose-up" aria-label="Subir meio tom">+ ½</button>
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
            value="${state.data.settings.scrollSpeed}"
            aria-label="Velocidade da rolagem automática"
          />
          <span class="speed-val" id="scroll-speed-val">${state.data.settings.scrollSpeed.toFixed(1)}x</span>
        </div>

        ${state.transposeSteps !== 0 ? `
          <button class="btn btn-secondary btn-sm" id="btn-reset-key" data-action="reset-transpose" title="Voltar ao tom original">
            Original (${escapeHtml(song.key || 'C')})
          </button>
        ` : ''}
      </div>
    </div>

    ${state.data.settings.showChordStrip && uniqueChords.length ? `
      <div class="chords-strip" aria-label="Acordes usados nesta música">
        ${uniqueChords.map((c) => `
          <button class="chord-pill" data-chord="${escapeHtml(c)}" title="Ver diagrama de ${escapeHtml(c)}">${escapeHtml(c)}</button>
        `).join('')}
      </div>
    ` : ''}

    <div class="chord-sheet-wrap">
      <div class="chord-sheet" id="chord-sheet-content">${sheetHtml}</div>

      <div style="margin-top: 32px; padding-top: 18px; border-top: 1px solid var(--border-subtle); display: flex; flex-wrap: wrap; gap: 8px;">
        <button class="btn btn-secondary btn-sm" data-action="open-add-to-rep" data-id="${escapeHtml(song.id)}">
          ${ICONS.folderPlus} Repertório
        </button>
        <button class="btn btn-secondary btn-sm" data-action="copy-chordpro" data-id="${escapeHtml(song.id)}">
          ${ICONS.copy} Copiar ChordPro
        </button>
        <button class="btn btn-danger btn-sm" data-action="delete-song" data-id="${escapeHtml(song.id)}" style="margin-left: auto;">
          ${ICONS.trash} Excluir
        </button>
      </div>
    </div>
  `;
}

// ============================================================================
// Renderização Principal
// ============================================================================
function render() {
  applyThemeAndPrefs();

  if (state.activeSongId) {
    appEl.innerHTML = `<main class="main-view is-song-view">${renderSongView()}</main>`;
    bindDynamicInputs();
    return;
  }

  let contentHtml = '';
  if (state.activeTab === 'songs') contentHtml = renderLibraryView();
  else if (state.activeTab === 'repertoires') contentHtml = renderRepertoiresView();
  else if (state.activeTab === 'chords') contentHtml = renderChordsView();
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
      <button class="nav-item ${state.activeTab === 'chords' ? 'is-active' : ''}" id="nav-chords" data-tab="chords">
        ${ICONS.grid}
        <span>Acordes</span>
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
      const existingClear = document.getElementById('clear-song-search');
      if (state.songSearch && !existingClear) {
        const btn = document.createElement('button');
        btn.className = 'search-clear';
        btn.id = 'clear-song-search';
        btn.setAttribute('aria-label', 'Limpar busca');
        btn.innerHTML = ICONS.x;
        btn.addEventListener('click', () => {
          state.songSearch = '';
          render();
        });
        songSearchInput.parentElement.appendChild(btn);
      } else if (!state.songSearch && existingClear) {
        existingClear.remove();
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
      const gridRegion = document.getElementById('chord-grid-region');
      const countLabel = document.getElementById('chords-count-label');
      if (gridRegion) gridRegion.innerHTML = renderChordsGridMarkup();
      if (countLabel) {
        const n = getFilteredChords().length;
        countLabel.textContent = `${n} ${n === 1 ? 'acorde' : 'acordes'} • Afinação Padrão (E A D G B e)`;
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

  const speedSlider = document.getElementById('scroll-speed-slider');
  if (speedSlider) {
    speedSlider.addEventListener('input', (e) => {
      state.data.settings.scrollSpeed = parseFloat(e.target.value);
      const readout = document.getElementById('scroll-speed-val');
      if (readout) readout.textContent = `${state.data.settings.scrollSpeed.toFixed(1)}x`;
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

// ============================================================================
// Modais (Cadastro/Edição, Importação, Diagrama, Seletor de Tom, Repertórios, Backup)
// ============================================================================
function closeModal() {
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
 * Modal de Diagrama de Acorde (com seletor de posições/voicings)
 */
function openChordModal(chordName) {
  const info = lookupChord(chordName);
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

    const voicing = info.voicings[voicingIdx] || info.voicings[0];
    return `
      <div class="modal-header">
        <div>
          <h2 class="modal-title" style="font-family:var(--font-mono); font-size:20px;">${escapeHtml(info.name)}</h2>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
            ${escapeHtml(info.label)}${info.approximate ? ` • Diagrama base: ${escapeHtml(info.matchedName)}` : ''}
          </div>
        </div>
        <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
      </div>
      <div class="modal-body" style="text-align:center;">
        ${renderChordSVG(voicing, { large: true })}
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
    });
  };

  mount();
}

/**
 * Modal Seletor de Tom (com opção de salvar transposição permanentemente)
 */
function openKeyPickerModal() {
  const song = getSongById(state.activeSongId);
  if (!song) return;
  const currentKey = transposeKey(song.key || 'C', state.transposeSteps, state.data.settings.accidentalMode);
  const isMinor = (song.key || '').endsWith('m');
  const keysList = isMinor ? KEY_PICKER_MINOR : KEY_PICKER_MAJOR;

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Escolher Tonalidade</h2>
        <div style="font-size:12px; color:var(--text-secondary);">Tom original: ${escapeHtml(song.key || 'C')} • Atual: ${escapeHtml(currentKey)}</div>
      </div>
      <button class="icon-btn" data-close-modal aria-label="Fechar">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="key-grid">
        ${keysList.map((k) => `
          <button class="key-cell ${k === currentKey ? 'is-active' : ''}" data-pick-key="${escapeHtml(k)}">${escapeHtml(k)}</button>
        `).join('')}
      </div>
      ${state.transposeSteps !== 0 ? `
        <div style="margin-top: 16px; display:flex; flex-direction:column; gap:8px;">
          <button class="btn btn-primary btn-block" id="btn-save-transposed-key">
            Salvar música permanentemente em ${escapeHtml(currentKey)}
          </button>
          <button class="btn btn-secondary btn-block" id="btn-modal-reset-key">
            Voltar ao tom original (${escapeHtml(song.key || 'C')})
          </button>
        </div>
      ` : ''}
    </div>
  `, (root) => {
    root.querySelectorAll('[data-pick-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.pickKey;
        state.transposeSteps = getSemitoneDiff(song.key || 'C', picked);
        closeModal();
        render();
      });
    });

    const saveBtn = root.querySelector('#btn-save-transposed-key');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const nextKey = transposeKey(song.key || 'C', state.transposeSteps, state.data.settings.accidentalMode);
        song.content = transposeContent(song.content, state.transposeSteps, nextKey, state.data.settings.accidentalMode);
        song.key = nextKey;
        song.updatedAt = new Date().toISOString();
        state.transposeSteps = 0;
        await persist();
        closeModal();
        render();
        showToast(`Tom salvo permanentemente em ${nextKey}`);
      });
    }

    const resetBtn = root.querySelector('#btn-modal-reset-key');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.transposeSteps = 0;
        closeModal();
        render();
      });
    }
  });
}

/**
 * Modal Criar / Editar Música
 */
function openSongEditorModal(existingSong = null, prefill = null) {
  const isEdit = Boolean(existingSong);
  const initial = existingSong || prefill || {
    title: '',
    artist: '',
    genre: '',
    key: 'G',
    content: ''
  };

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
      <div class="form-grid">
        <div class="field">
          <label class="field-label" for="field-song-title">Título *</label>
          <input class="input" id="field-song-title" name="title" required placeholder="Ex: Horizonte de Estrada" value="${escapeHtml(initial.title)}" />
        </div>

        <div class="form-grid form-grid-2">
          <div class="field">
            <label class="field-label" for="field-song-artist">Artista *</label>
            <input class="input" id="field-song-artist" name="artist" required placeholder="Ex: BoldUp Original" value="${escapeHtml(initial.artist)}" />
          </div>
          <div class="field">
            <label class="field-label" for="field-song-genre">Gênero</label>
            <input class="input" id="field-song-genre" name="genre" placeholder="Ex: MPB, Folk, Rock" value="${escapeHtml(initial.genre)}" />
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="field-song-key">
            <span>Tonalidade</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-auto-detect-key" style="min-height:26px; padding:0 8px; font-size:11px; color:var(--accent-chord);">
              Detectar pela cifra
            </button>
          </label>
          <select class="select" id="field-song-key" name="key">
            ${ALL_KEYS.map((k) => `<option value="${k}" ${k === (initial.key || 'G') ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label class="field-label" for="field-song-content">Cifra e Letra *</label>
          <textarea class="textarea" id="field-song-content" name="content" required placeholder="[Verso 1]&#10;G             D/F#&#10;Escreva os acordes na linha acima&#10;Em7           Cadd9&#10;Ou cole em formato ChordPro [G]Letra...">${escapeHtml(initial.content)}</textarea>
          <span class="field-hint">Dica: se você colar ChordPro (com [G] inline), o app converte automaticamente ao salvar.</span>
        </div>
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
      const genre = root.querySelector('#field-song-genre').value.trim() || 'Geral';
      let key = root.querySelector('#field-song-key').value;
      let content = root.querySelector('#field-song-content').value;

      if (!title || !content.trim()) return;

      // Converte automaticamente se o usuário colou ChordPro no campo da cifra
      if (isChordProFormat(content)) {
        const parsed = parseChordPro(content);
        content = parsed.content;
        if (!key && parsed.key) key = parsed.key;
      }

      const now = new Date().toISOString();
      if (isEdit) {
        existingSong.title = title;
        existingSong.artist = artist || 'Artista desconhecido';
        existingSong.genre = genre;
        existingSong.key = key;
        existingSong.content = content;
        existingSong.updatedAt = now;
        state.transposeSteps = 0;
        await persist();
        closeModal();
        render();
        showToast('Música atualizada');
      } else {
        const newSong = {
          id: generateId('song'),
          title,
          artist: artist || 'Artista desconhecido',
          genre,
          key,
          content,
          favorite: false,
          createdAt: now,
          updatedAt: now
        };
        state.data.songs.unshift(newSong);
        await persist();
        closeModal();
        openSong(newSong.id);
        showToast('Música cadastrada com sucesso');
      }
    });
  });
}

/**
 * Modal de Importação (Texto simples ou ChordPro — colar ou carregar arquivo)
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
            <span>Ou cole o conteúdo abaixo</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-insert-chordpro-sample" style="min-height:24px; padding:0 8px; font-size:11px; color:var(--accent-chord);">
              Exemplo ChordPro
            </button>
          </label>
          <textarea class="textarea" id="import-raw-text" placeholder="{title: Minha Canção}&#10;{artist: Meu Nome}&#10;{key: G}&#10;&#10;[G]Quando o [D/F#]dia [Em7]clarear..."></textarea>
          <span class="field-hint">Detecta automaticamente formato ChordPro ({title}, [Acorde]Letra) ou cifra em texto simples.</span>
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-process-import">Analisar e Revisar</button>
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
{meta: genre Acústico}
{key: D}

{comment: Verso 1}
[D]Acorda cedo com o [A]som do violão
[Bm]Trazendo calma para o [G]meu coração
[D]Cada compasso abre um [A]novo lugar
[G]Pra melodia livre [A7]ecoar [D]no ar`;
    });

    root.querySelector('#btn-process-import').addEventListener('click', () => {
      const raw = textArea.value.trim();
      if (!raw) {
        showToast('Cole uma cifra ou selecione um arquivo primeiro.');
        return;
      }
      const parsed = isChordProFormat(raw) ? parseChordPro(raw) : parsePlainTextCifra(raw);
      openSongEditorModal(null, {
        title: parsed.title || '',
        artist: parsed.artist || '',
        genre: parsed.genre || 'Acústico',
        key: ALL_KEYS.includes(parsed.key) ? parsed.key : 'C',
        content: parsed.content
      });
    });
  });
}

/**
 * Modal de Repertório (Criar / Editar)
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
        const newRep = {
          id: generateId('rep'),
          name,
          description,
          songIds: [],
          createdAt: now,
          updatedAt: now
        };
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

/**
 * Modal Gerenciar Músicas de um Repertório
 */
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
                <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(s.artist)} • ${escapeHtml(s.key)}</div>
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
      // Preserva a ordem existente das músicas que continuam no repertório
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

/**
 * Modal Adicionar uma Música específica aos Repertórios
 */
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
    if (createBtn) {
      createBtn.addEventListener('click', () => openRepertoireModal());
    }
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

/**
 * Modal de Confirmação Genérica
 */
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
 * Exportação e Restauração de Backup JSON
 */
function exportBackupJSON() {
  const payload = buildBackupPayload(state.data);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateTag = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `boldup-cifras-backup-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Backup JSON exportado com sucesso');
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
          <label class="field-label" for="backup-file-input">Selecione o arquivo .json de backup</label>
          <input type="file" id="backup-file-input" class="input" accept=".json,application/json" />
        </div>
        <div id="backup-preview" style="display:none; padding:12px; border-radius:12px; background:var(--bg-surface); border:1px solid var(--border-subtle); font-size:13px;"></div>
        <div id="backup-error" style="display:none; color:var(--accent-chord); font-size:13px;"></div>
      </div>
    </div>
    <div class="modal-footer" id="backup-footer">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
      <button type="button" class="btn btn-secondary" id="btn-backup-merge" disabled>Mesclar</button>
      <button type="button" class="btn btn-primary" id="btn-backup-replace" disabled>Substituir tudo</button>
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
          <strong>Backup válido encontrado:</strong><br/>
          • ${parsedBackup.songs.length} músicas<br/>
          • ${parsedBackup.repertoires.length} repertórios
          ${parsedBackup.exportedAt ? `<br/>• Exportado em: ${escapeHtml(new Date(parsedBackup.exportedAt).toLocaleString('pt-BR'))}` : ''}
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

    replaceBtn.addEventListener('click', async () => {
      if (!parsedBackup) return;
      state.data = {
        version: APP_VERSION,
        songs: parsedBackup.songs,
        repertoires: parsedBackup.repertoires,
        settings: parsedBackup.settings || state.data.settings
      };
      await persist();
      closeModal();
      render();
      showToast('Todos os dados foram restaurados');
    });
  });
}

// ============================================================================
// Delegação Global de Eventos
// ============================================================================
appEl.addEventListener('click', async (e) => {
  // 1. Acorde clicável (na faixa ou dentro da cifra)
  const chordTarget = e.target.closest('[data-chord]');
  if (chordTarget) {
    e.stopPropagation();
    openChordModal(chordTarget.dataset.chord);
    return;
  }

  // 2. Navegação inferior
  const tabTarget = e.target.closest('[data-tab]');
  if (tabTarget) {
    state.activeTab = tabTarget.dataset.tab;
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  // 3. Filtros de biblioteca
  const songFilterEl = e.target.closest('[data-song-filter]');
  if (songFilterEl) {
    state.songFilter = songFilterEl.dataset.songFilter;
    render();
    return;
  }

  // 4. Categorias de acordes
  const chordCatEl = e.target.closest('[data-chord-cat]');
  if (chordCatEl) {
    state.chordCategory = chordCatEl.dataset.chordCat;
    render();
    return;
  }

  // 5. Configurações rápidas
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

  // 6. Ações gerais
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;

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
    openSong(actionEl.dataset.id);
    return;
  }

  if (action === 'open-song-in-rep') {
    openSong(actionEl.dataset.songId, actionEl.dataset.repId);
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

  if (action === 'delete-song') {
    const song = getSongById(actionEl.dataset.id);
    if (!song) return;
    openConfirmModal({
      title: 'Excluir música',
      message: `Deseja excluir permanentemente "${song.title}"? Ela também será removida dos repertórios.`,
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        state.data.songs = state.data.songs.filter((s) => s.id !== song.id);
        for (const r of state.data.repertoires) {
          r.songIds = r.songIds.filter((id) => id !== song.id);
        }
        await persist();
        closeSong();
        showToast('Música excluída');
      }
    });
    return;
  }

  if (action === 'clear-song-filters') {
    state.songSearch = '';
    state.songFilter = 'all';
    render();
    return;
  }

  if (action === 'transpose-up') {
    state.transposeSteps = (state.transposeSteps + 1) % 12;
    render();
    return;
  }

  if (action === 'transpose-down') {
    state.transposeSteps = (state.transposeSteps - 1 + 12) % 12;
    render();
    return;
  }

  if (action === 'reset-transpose') {
    state.transposeSteps = 0;
    render();
    return;
  }

  if (action === 'open-key-picker') {
    openKeyPickerModal();
    return;
  }

  if (action === 'font-inc') {
    state.data.settings.fontSize = Math.min(28, state.data.settings.fontSize + 1);
    await persist();
    applyThemeAndPrefs();
    const r = document.getElementById('font-size-readout');
    if (r) r.textContent = `${state.data.settings.fontSize}px`;
    else render();
    return;
  }

  if (action === 'font-dec') {
    state.data.settings.fontSize = Math.max(12, state.data.settings.fontSize - 1);
    await persist();
    applyThemeAndPrefs();
    const r = document.getElementById('font-size-readout');
    if (r) r.textContent = `${state.data.settings.fontSize}px`;
    else render();
    return;
  }

  if (action === 'toggle-scroll') {
    toggleAutoScroll();
    return;
  }

  if (action === 'speed-inc') {
    state.data.settings.scrollSpeed = Math.min(5, +(state.data.settings.scrollSpeed + 0.5).toFixed(1));
    await persist();
    render();
    return;
  }

  if (action === 'speed-dec') {
    state.data.settings.scrollSpeed = Math.max(0.5, +(state.data.settings.scrollSpeed - 0.5).toFixed(1));
    await persist();
    render();
    return;
  }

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
      openSong(validIds[nextIdx], rep.id);
      if (wasStage) enterStageMode();
    }
    return;
  }

  if (action === 'open-chord') {
    openChordModal(actionEl.dataset.chord);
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
      if (firstValid) openSong(firstValid, rep.id);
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

  if (action === 'copy-chordpro') {
    const song = getSongById(actionEl.dataset.id);
    if (!song) return;
    const accMode = state.data.settings.accidentalMode;
    const currentKey = transposeKey(song.key || 'C', state.transposeSteps, accMode);
    const transposed = transposeContent(song.content, state.transposeSteps, currentKey, accMode);
    const text = toChordPro({ ...song, key: currentKey, content: transposed });
    try {
      await navigator.clipboard.writeText(text);
      showToast('Cifra copiada em formato ChordPro');
    } catch {
      showToast('Não foi possível acessar a área de transferência');
    }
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
      if (res && res.outcome === 'accepted') {
        showToast('BoldUp Cifras instalado!');
      }
      state.deferredInstallPrompt = null;
      render();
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

// Atalhos de teclado úteis (Esc fecha modal ou sai do modo palco; Espaço pausa/retoma rolagem)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modalRoot.innerHTML) {
      closeModal();
    } else if (state.stageMode) {
      exitStageMode();
    }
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
// Inicialização & Service Worker
// ============================================================================
async function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      state.swRegistered = true;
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
