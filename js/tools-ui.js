/**
 * BoldUp Cifras V0.2.0 — Interface da Central de Ferramentas Musicais
 * Reúne Afinador, Metrônomo, Acordes (com afinações), Escalas, Campos Harmônicos e Batidas.
 */

import {
  TUNING_PRESETS,
  getTuningPreset,
  getTuningStrings,
  TIME_SIGNATURES
} from './audio.js';

import {
  CHORD_CATEGORIES,
  getAllChords,
  renderChordSVG
} from './chords.js';

import {
  THEORY_ROOTS,
  SCALES_CATALOG,
  HARMONIC_FIELDS_CATALOG,
  buildScale,
  buildHarmonicField,
  renderScaleFretboardSVG
} from './theory.js';

import { renderRhythmStripHTML } from './rhythms.js';
import { ICONS } from './icons.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const TOOL_TABS = [
  { id: 'tuner', label: 'Afinador' },
  { id: 'metronome', label: 'Metrônomo' },
  { id: 'chords', label: 'Acordes' },
  { id: 'scales', label: 'Escalas' },
  { id: 'fields', label: 'Campos' },
  { id: 'rhythms', label: 'Batidas' }
];

const CUSTOM_STRING_NOTES = [
  'C2', 'C#2', 'D2', 'Eb2', 'E2', 'F2', 'F#2', 'G2', 'Ab2', 'A2', 'Bb2', 'B2',
  'C3', 'C#3', 'D3', 'Eb3', 'E3', 'F3', 'F#3', 'G3', 'Ab3', 'A3', 'Bb3', 'B3',
  'C4', 'C#4', 'D4', 'Eb4', 'E4', 'F4', 'F#4', 'G4'
];

export function renderToolsView(state) {
  const activeTool = state.activeTool || 'tuner';
  let body = '';
  if (activeTool === 'tuner') body = renderTunerPanel(state);
  else if (activeTool === 'metronome') body = renderMetronomePanel(state);
  else if (activeTool === 'chords') body = renderChordsToolPanel(state);
  else if (activeTool === 'scales') body = renderScalesPanel(state);
  else if (activeTool === 'fields') body = renderHarmonicFieldsPanel(state);
  else if (activeTool === 'rhythms') body = renderRhythmsPanel(state);

  return `
    <section aria-label="Ferramentas musicais">
      <div class="chip-strip tool-subnav" role="tablist" aria-label="Selecionar ferramenta musical">
        ${TOOL_TABS.map((t) => `
          <button class="chip ${activeTool === t.id ? 'is-active' : ''}" id="tool-tab-${t.id}" data-tool-tab="${t.id}" role="tab" aria-selected="${activeTool === t.id}">
            ${t.label}
          </button>
        `).join('')}
      </div>
      <div class="tool-panel">${body}</div>
    </section>
  `;
}

function renderTunerPanel(state) {
  const a4 = state.data.settings.tunerA4 || 440;
  const tuningId = state.tunerTuning || 'standard';
  const customNotes = state.tunerCustomNotes || ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
  const strings = getTuningStrings(tuningId, a4, customNotes);
  const preset = getTuningPreset(tuningId, customNotes);
  const r = state.tunerReading;

  let displayNote = '—';
  let displayFreq = 'Aguardando sinal';
  let cents = 0;
  let statusText = state.tunerRunning ? 'Toque uma corda próxima ao microfone' : 'Microfone desligado (ativação sob demanda)';
  let statusCls = 'is-idle';

  if (r && r.signal && r.pitch) {
    if (state.tunerMode === 'guitar' && r.guitarMatch) {
      displayNote = r.guitarMatch.string.note;
      displayFreq = `${r.frequency.toFixed(1)} Hz (alvo ${r.guitarMatch.string.frequency.toFixed(1)} Hz)`;
      cents = r.guitarMatch.cents;
      if (r.guitarMatch.status === 'in-tune') {
        statusText = 'Afinada';
        statusCls = 'is-tuned';
      } else if (r.guitarMatch.status === 'low') {
        statusText = `Baixa (${r.guitarMatch.rawCents} cents) — aperte a tarraxa`;
        statusCls = 'is-low';
      } else {
        statusText = `Alta (+${r.guitarMatch.rawCents} cents) — solte a tarraxa`;
        statusCls = 'is-high';
      }
    } else {
      displayNote = r.pitch.fullNote;
      displayFreq = `${r.pitch.frequency.toFixed(1)} Hz`;
      cents = Math.max(-50, Math.min(50, r.pitch.cents));
      if (r.pitch.status === 'in-tune') {
        statusText = 'Nota afinada';
        statusCls = 'is-tuned';
      } else if (r.pitch.status === 'low') {
        statusText = `Baixa (${r.pitch.cents} cents)`;
        statusCls = 'is-low';
      } else {
        statusText = `Alta (+${r.pitch.cents} cents)`;
        statusCls = 'is-high';
      }
    }
  }

  const needlePct = 50 + (cents / 50) * 46;

  return `
    <div class="tool-card">
      <div class="tool-card-head">
        <div>
          <h2 class="tool-title">Afinador ${state.tunerMode === 'chromatic' ? 'Cromático' : 'de Violão'}</h2>
          <p class="tool-subtitle">Processamento local (YIN) • Nenhum áudio é gravado ou enviado</p>
        </div>
        <div class="segmented">
          <button class="${state.tunerMode === 'guitar' ? 'is-active' : ''}" data-tuner-mode="guitar">Violão</button>
          <button class="${state.tunerMode === 'chromatic' ? 'is-active' : ''}" data-tuner-mode="chromatic">Cromático</button>
        </div>
      </div>

      ${state.tunerError ? `
        <div class="alert-box is-danger" role="alert">
          ${escapeHtml(state.tunerError)}
        </div>
      ` : ''}

      <div class="tuner-display ${statusCls}" id="tuner-display">
        <div class="tuner-note" id="tuner-note">${escapeHtml(displayNote)}</div>
        <div class="tuner-freq" id="tuner-freq">${escapeHtml(displayFreq)}</div>

        <div class="tuner-meter" aria-label="Indicador de afinação em cents">
          <div class="tuner-meter-labels">
            <span>−50¢ Baixa</span>
            <span>0¢</span>
            <span>+50¢ Alta</span>
          </div>
          <div class="tuner-meter-track">
            <div class="tuner-meter-center"></div>
            <div class="tuner-meter-needle ${statusCls}" id="tuner-needle" style="left: ${needlePct.toFixed(1)}%;"></div>
          </div>
        </div>

        <div class="tuner-status ${statusCls}" id="tuner-status">${escapeHtml(statusText)}</div>
      </div>

      <div class="tuner-actions">
        <button class="btn ${state.tunerRunning ? 'btn-danger' : 'btn-primary'} btn-block" id="btn-tuner-toggle" data-action="toggle-tuner">
          ${ICONS.mic} ${state.tunerRunning ? 'Parar Afinador e Liberar Microfone' : 'Ativar Microfone e Afinar'}
        </button>
      </div>

      <div class="tool-controls-grid">
        <div class="field">
          <label class="field-label" for="tuner-tuning-select">Afinação (${escapeHtml(preset.shortName)})</label>
          <select class="select" id="tuner-tuning-select">
            ${TUNING_PRESETS.map((t) => `<option value="${t.id}" ${t.id === tuningId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label class="field-label">Referência A4: <strong>${a4} Hz</strong></label>
          <div class="control-group" style="width:100%; justify-content:space-between;">
            <button class="ctrl-btn" data-action="tuner-a4-dec" aria-label="Reduzir referência A4">−1</button>
            <button class="ctrl-readout is-neutral" data-action="tuner-a4-reset" title="Restaurar 440 Hz">${a4} Hz</button>
            <button class="ctrl-btn" data-action="tuner-a4-inc" aria-label="Aumentar referência A4">+1</button>
          </div>
        </div>
      </div>

      ${tuningId === 'custom' ? `
        <div class="custom-tuning-grid" aria-label="Configurar cordas personalizadas">
          ${customNotes.map((n, idx) => `
            <label class="custom-string-cell">
              <span>${6 - idx}ª</span>
              <select class="select select-compact" data-custom-string-idx="${idx}">
                ${CUSTOM_STRING_NOTES.map((opt) => `<option value="${opt}" ${opt === n ? 'selected' : ''}>${opt}</option>`).join('')}
              </select>
            </label>
          `).join('')}
        </div>
      ` : ''}

      <div class="strings-bar" aria-label="Cordas alvo da afinação">
        ${strings.map((st) => {
          const isLocked = state.tunerLockedString === st.index;
          const isMatched = r && r.signal && r.guitarMatch && r.guitarMatch.string.index === st.index;
          return `
            <button class="string-pill ${isLocked ? 'is-locked' : ''} ${isMatched ? 'is-matched' : ''}" data-action="tuner-lock-string" data-string-idx="${st.index}" title="Fixar ${st.stringNumber}ª corda (${st.note})">
              <span class="string-num">${st.stringNumber}ª</span>
              <strong class="string-note">${escapeHtml(st.note)}</strong>
              <span class="string-hz">${st.frequency.toFixed(0)}Hz</span>
            </button>
          `;
        }).join('')}
      </div>
      <p class="field-hint" style="margin-top:8px;">
        Toque em uma corda acima para travar a referência manual (toque novamente para voltar ao modo automático).
      </p>
    </div>
  `;
}

export function renderMetronomePanel(state, { compact = false, song = null } = {}) {
  const bpm = state.metroBpm || 90;
  const sig = state.metroTimeSig || '4/4';
  const beatsPerBar = (TIME_SIGNATURES[sig] || TIME_SIGNATURES['4/4']).beatsPerBar;
  const sub = state.metroSubdivision || 1;
  const volume = Math.round((state.data.settings.metronomeVolume ?? 0.7) * 100);
  const accent = state.data.settings.metronomeAccent !== false;
  const silent = Boolean(state.data.settings.metronomeSilent);

  return `
    <div class="tool-card ${compact ? 'is-compact-card' : ''}">
      ${!compact ? `
        <div class="tool-card-head">
          <div>
            <h2 class="tool-title">Metrônomo</h2>
            <p class="tool-subtitle">Agendamento local Web Audio • 30 a 300 BPM</p>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-tap-tempo" data-action="metro-tap">
            Tap Tempo
          </button>
        </div>
      ` : ''}

      <div class="metro-pulse-row" id="metro-pulse-row" aria-label="Indicador visual de pulsação">
        ${Array.from({ length: beatsPerBar }, (_, i) => `
          <div class="metro-dot ${i === 0 && accent ? 'is-first' : ''} ${state.metroCurrentBeat === i + 1 ? 'is-active' : ''}" data-metro-beat="${i + 1}">
            <span>${i + 1}</span>
          </div>
        `).join('')}
      </div>

      <div class="metro-bpm-stage">
        <button class="ctrl-btn" data-action="metro-bpm-step" data-delta="-5" aria-label="Reduzir 5 BPM">−5</button>
        <button class="ctrl-btn" data-action="metro-bpm-step" data-delta="-1" aria-label="Reduzir 1 BPM">−1</button>
        <div class="metro-bpm-readout">
          <strong id="metro-bpm-val">${bpm}</strong>
          <span>BPM</span>
        </div>
        <button class="ctrl-btn" data-action="metro-bpm-step" data-delta="1" aria-label="Aumentar 1 BPM">+1</button>
        <button class="ctrl-btn" data-action="metro-bpm-step" data-delta="5" aria-label="Aumentar 5 BPM">+5</button>
      </div>

      <input type="range" id="metro-bpm-slider" class="speed-slider" style="width:100%; margin: 10px 0 14px;" min="30" max="300" step="1" value="${bpm}" aria-label="Ajustar BPM manualmente" />

      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
        <button class="btn ${state.metroPlaying ? 'btn-danger' : 'btn-primary'}" style="flex:1;" id="btn-metro-toggle" data-action="toggle-metronome">
          ${state.metroPlaying ? ICONS.pause : ICONS.play} ${state.metroPlaying ? 'Parar' : 'Iniciar'}
        </button>
        ${compact ? `
          <button class="btn btn-secondary" id="btn-tap-tempo" data-action="metro-tap">Tap</button>
        ` : ''}
        ${song ? `
          <button class="btn btn-secondary" data-action="save-song-bpm" data-id="${escapeHtml(song.id)}" title="Salvar ${bpm} BPM nesta música">
            Salvar ${bpm} BPM na música
          </button>
        ` : ''}
      </div>

      <div class="tool-controls-grid">
        <div class="field">
          <label class="field-label">Compasso</label>
          <div class="segmented" style="width:100%;">
            ${Object.keys(TIME_SIGNATURES).map((ts) => `
              <button class="${sig === ts ? 'is-active' : ''}" style="flex:1;" data-metro-sig="${ts}">${ts}</button>
            `).join('')}
          </div>
        </div>

        <div class="field">
          <label class="field-label">Subdivisão</label>
          <div class="segmented" style="width:100%;">
            <button class="${sub === 1 ? 'is-active' : ''}" style="flex:1;" data-metro-sub="1">1x</button>
            <button class="${sub === 2 ? 'is-active' : ''}" style="flex:1;" data-metro-sub="2">2x</button>
            <button class="${sub === 3 ? 'is-active' : ''}" style="flex:1;" data-metro-sub="3">3x</button>
            <button class="${sub === 4 ? 'is-active' : ''}" style="flex:1;" data-metro-sub="4">4x</button>
          </div>
        </div>
      </div>

      <div class="metro-options-row">
        <label class="toggle-chip">
          <input type="checkbox" id="metro-accent-check" ${accent ? 'checked' : ''} />
          <span>Acentuar 1º tempo</span>
        </label>
        <label class="toggle-chip">
          <input type="checkbox" id="metro-silent-check" ${silent ? 'checked' : ''} />
          <span>Modo visual silencioso</span>
        </label>
      </div>

      <div class="field" style="margin-top:10px;">
        <label class="field-label">Volume do clique: <strong id="metro-vol-label">${volume}%</strong></label>
        <input type="range" id="metro-vol-slider" class="speed-slider" style="width:100%;" min="0" max="100" step="5" value="${volume}" ${silent ? 'disabled' : ''} aria-label="Volume do metrônomo" />
      </div>
    </div>
  `;
}

export function renderChordsToolPanel(state) {
  const tuningId = state.chordTuning || 'standard';
  const preset = getTuningPreset(tuningId);
  const q = (state.chordSearch || '').trim().toLowerCase();
  const chords = getAllChords(tuningId).filter((c) => {
    if (state.chordCategory !== 'all' && c.category !== state.chordCategory) return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.label.toLowerCase().includes(q);
  });

  return `
    <div class="field" style="margin-bottom:10px;">
      <label class="field-label" for="chord-tuning-select">Afinação dos diagramas</label>
      <select class="select" id="chord-tuning-select">
        ${TUNING_PRESETS.filter((t) => t.id !== 'custom').map((t) => `
          <option value="${t.id}" ${t.id === tuningId ? 'selected' : ''}>${escapeHtml(t.name)}</option>
        `).join('')}
      </select>
    </div>

    ${tuningId !== 'standard' ? `
      <div class="alert-box" style="margin-bottom:10px;">
        ${tuningId === 'half-step-down' || tuningId === 'full-step-down'
          ? `Exibindo fôrmas compatíveis com <strong>${escapeHtml(preset.shortName)}</strong> (mesma digitação da afinação padrão, soando transposta).`
          : `Exibindo somente diagramas verificados especificamente para <strong>${escapeHtml(preset.name)}</strong>. Diagramas de afinação padrão não são exibidos como válidos aqui.`
        }
      </div>
    ` : ''}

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
      <span class="section-label" id="chords-count-label">${chords.length} ${chords.length === 1 ? 'acorde' : 'acordes'} • ${escapeHtml(preset.shortName)}</span>
    </div>

    <div id="chord-grid-region">
      ${!chords.length ? `
        <div class="empty-state">
          <div class="empty-icon">${ICONS.grid}</div>
          <h3>Acorde não encontrado nesta afinação</h3>
          <p>Altere a busca, categoria ou selecione outra afinação acima.</p>
        </div>
      ` : `
        <div class="chords-grid">
          ${chords.map((chord) => `
            <article class="chord-card" data-action="open-chord" data-chord="${escapeHtml(chord.name)}" data-tuning="${escapeHtml(tuningId)}" role="button" tabindex="0">
              <div class="chord-card-name">${escapeHtml(chord.name)}</div>
              ${renderChordSVG(chord.voicings[0], { stringLabels: chord.stringLabels })}
              <div class="chord-card-sub">${escapeHtml(chord.voicings.length > 1 ? `${chord.voicings.length} posições` : chord.voicings[0].name)}</div>
            </article>
          `).join('')}
        </div>
      `}
    </div>
  `;
}

function renderScalesPanel(state) {
  const root = state.theoryRoot || 'C';
  const scaleId = state.theoryScaleId || 'major';
  const scale = buildScale(root, scaleId);
  const tuningPreset = getTuningPreset(state.tunerTuning || 'standard', state.tunerCustomNotes);
  const useFlats = scale.notes.some((n) => n.includes('b'));

  return `
    <div class="tool-card">
      <div class="tool-card-head">
        <div>
          <h2 class="tool-title">${escapeHtml(root)} — ${escapeHtml(scale.name)}</h2>
          <p class="tool-subtitle">${escapeHtml(scale.description)}</p>
        </div>
      </div>

      <div class="tool-controls-grid">
        <div class="field">
          <label class="field-label" for="theory-root-select">Tonalidade (Tônica)</label>
          <select class="select" id="theory-root-select">
            ${THEORY_ROOTS.map((r) => `<option value="${r}" ${r === root ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="theory-scale-select">Escala</label>
          <select class="select" id="theory-scale-select">
            ${SCALES_CATALOG.map((s) => `<option value="${s.id}" ${s.id === scaleId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="theory-steps-grid">
        ${scale.steps.map((st) => `
          <div class="theory-step-card ${st.isRoot ? 'is-root' : ''}">
            <span class="theory-degree">${escapeHtml(st.degree)}</span>
            <strong class="theory-note">${escapeHtml(st.note)}</strong>
            <span class="theory-interval">${escapeHtml(st.interval)}</span>
          </div>
        `).join('')}
      </div>

      <div class="fretboard-wrap">
        <div class="fretboard-caption">
          <span>Braço do violão (casas 0–12 • ${escapeHtml(tuningPreset.shortName)})</span>
          <span class="root-legend"><i class="root-dot"></i> Tônica (${escapeHtml(root)})</span>
        </div>
        ${renderScaleFretboardSVG({
          rootIndex: scale.rootIndex,
          pitchClasses: scale.pitchClasses,
          tuningNotes: tuningPreset.notes,
          useFlats
        })}
      </div>
    </div>
  `;
}

function renderHarmonicFieldsPanel(state) {
  const root = state.theoryRoot || 'C';
  const fieldId = state.theoryFieldId || 'major-field';
  const field = buildHarmonicField(root, fieldId);
  const tuningPreset = getTuningPreset(state.tunerTuning || 'standard', state.tunerCustomNotes);
  const useFlats = field.notes.some((n) => n.includes('b'));

  return `
    <div class="tool-card">
      <div class="tool-card-head">
        <div>
          <h2 class="tool-title">${escapeHtml(root)}${fieldId === 'natural-minor-field' ? 'm' : ''} — ${escapeHtml(field.name)}</h2>
          <p class="tool-subtitle">Toque em qualquer acorde para abrir o diagrama no violão</p>
        </div>
      </div>

      <div class="tool-controls-grid">
        <div class="field">
          <label class="field-label" for="theory-root-select">Tonalidade</label>
          <select class="select" id="theory-root-select">
            ${THEORY_ROOTS.map((r) => `<option value="${r}" ${r === root ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="theory-field-select">Tipo de Campo</label>
          <select class="select" id="theory-field-select">
            ${HARMONIC_FIELDS_CATALOG.map((f) => `<option value="${f.id}" ${f.id === fieldId ? 'selected' : ''}>${escapeHtml(f.name)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="harmonic-table">
        ${field.items.map((item) => `
          <div class="harmonic-row ${item.isRoot ? 'is-root' : ''}">
            <div class="harmonic-degree">
              <strong>${escapeHtml(item.degree)}</strong>
              <span>${escapeHtml(item.interval)}</span>
            </div>
            <div class="harmonic-chords">
              <button class="chord-pill" data-chord="${escapeHtml(item.triad)}">${escapeHtml(item.triad)}</button>
              <button class="chord-pill is-tetrad" data-chord="${escapeHtml(item.tetrad)}">${escapeHtml(item.tetrad)}</button>
            </div>
            <div class="harmonic-fn">${escapeHtml(item.harmonicFunction)}</div>
          </div>
        `).join('')}
      </div>

      <div class="fretboard-wrap" style="margin-top:14px;">
        <div class="fretboard-caption">
          <span>Notas do campo no braço (${escapeHtml(tuningPreset.shortName)})</span>
          <span class="root-legend"><i class="root-dot"></i> Tônica (${escapeHtml(root)})</span>
        </div>
        ${renderScaleFretboardSVG({
          rootIndex: field.rootIndex,
          pitchClasses: field.pitchClasses,
          tuningNotes: tuningPreset.notes,
          useFlats
        })}
      </div>
    </div>
  `;
}

function renderRhythmsPanel(state) {
  const rhythms = state.data.rhythms || [];
  return `
    <div class="section-meta" style="margin-bottom:12px;">
      <span class="section-label">${rhythms.length} padrões rítmicos</span>
      <button class="btn btn-primary btn-sm" id="btn-new-rhythm" data-action="open-rhythm-editor">
        ${ICONS.plus} Novo Padrão
      </button>
    </div>

    <div class="rhythm-legend">
      <span><strong>↓</strong> Baixo</span>
      <span><strong>↑</strong> Cima</span>
      <span><strong>✕</strong> Abafada</span>
      <span><strong>·</strong> Pausa</span>
    </div>

    <div class="rhythm-list">
      ${rhythms.map((r) => `
        <article class="tool-card rhythm-card">
          <div class="tool-card-head" style="margin-bottom:8px;">
            <div>
              <h3 class="tool-title" style="font-size:15px;">${escapeHtml(r.name)}</h3>
              <p class="tool-subtitle">${escapeHtml(r.timeSignature)} • ${r.bpm} BPM${r.isPreset ? ' • Exemplo didático' : ' • Personalizado'}</p>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-secondary btn-sm" data-action="load-rhythm-metronome" data-id="${escapeHtml(r.id)}" title="Abrir no metrônomo">
                ${ICONS.metronome}
              </button>
              <button class="btn btn-ghost btn-sm" data-action="open-rhythm-editor" data-id="${escapeHtml(r.id)}" aria-label="Editar padrão">
                ${ICONS.edit}
              </button>
              ${!r.isPreset ? `
                <button class="btn btn-ghost btn-sm" style="color:var(--accent-chord);" data-action="delete-rhythm" data-id="${escapeHtml(r.id)}" aria-label="Excluir padrão">
                  ${ICONS.trash}
                </button>
              ` : ''}
            </div>
          </div>
          ${renderRhythmStripHTML(r)}
          ${r.description ? `<p class="field-hint" style="margin-top:8px;">${escapeHtml(r.description)}</p>` : ''}
        </article>
      `).join('')}
    </div>
  `;
}
