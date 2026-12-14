/**
 * BoldUp Cifras V0.2.0 — Padrões Rítmicos e Batidas
 * Representação visual de batidas (Baixo ↓, Cima ↑, Abafada ✕, Pausa ·)
 * com associação a compasso e BPM.
 */

export const RHYTHM_SYMBOLS = {
  D: { symbol: '↓', label: 'Baixo', cls: 'is-down' },
  U: { symbol: '↑', label: 'Cima', cls: 'is-up' },
  X: { symbol: '✕', label: 'Abafada', cls: 'is-mute' },
  '-': { symbol: '·', label: 'Pausa', cls: 'is-rest' }
};

export const RHYTHM_STEP_CYCLE = ['D', 'U', 'X', '-'];

export function cycleRhythmStep(current) {
  const idx = RHYTHM_STEP_CYCLE.indexOf(String(current || '-').toUpperCase());
  return RHYTHM_STEP_CYCLE[(idx + 1) % RHYTHM_STEP_CYCLE.length];
}

export function defaultBeatsForTimeSignature(timeSignature, stepCount) {
  if (timeSignature === '6/8') {
    return Array.from({ length: stepCount }, (_, i) => String((i % 6) + 1));
  }
  return Array.from({ length: stepCount }, (_, i) => (i % 2 === 0 ? String(Math.floor(i / 2) + 1) : 'e'));
}

export function defaultStepCountForTimeSignature(timeSignature) {
  if (timeSignature === '2/4') return 4;
  if (timeSignature === '3/4') return 6;
  if (timeSignature === '6/8') return 6;
  return 8;
}

/**
 * Converte um padrão em string compacta (ex: "↓ · ↓ ↑ · ↑ ↓ ↑") para PDF/texto.
 */
export function formatRhythmText(rhythm) {
  if (!rhythm || !Array.isArray(rhythm.steps)) return '';
  return rhythm.steps.map((s) => (RHYTHM_SYMBOLS[s] || RHYTHM_SYMBOLS['-']).symbol).join(' ');
}

/**
 * Renderiza faixa visual dos tempos/batidas (versão completa ou compacta para execução).
 */
export function renderRhythmStripHTML(rhythm, { compact = false, interactive = false } = {}) {
  if (!rhythm || !Array.isArray(rhythm.steps)) return '';
  const beats = Array.isArray(rhythm.beats) && rhythm.beats.length === rhythm.steps.length
    ? rhythm.beats
    : defaultBeatsForTimeSignature(rhythm.timeSignature, rhythm.steps.length);

  return `
    <div class="rhythm-strip ${compact ? 'is-compact' : ''}" role="group" aria-label="Padrão rítmico ${rhythm.name || ''}">
      ${rhythm.steps.map((step, i) => {
        const meta = RHYTHM_SYMBOLS[step] || RHYTHM_SYMBOLS['-'];
        const tag = interactive ? 'button type="button"' : 'div';
        const closeTag = interactive ? 'button' : 'div';
        const attrs = interactive ? `data-rhythm-step-idx="${i}" title="Clique para alternar (${meta.label})"` : `title="${meta.label}"`;
        return `
          <${tag} class="rhythm-cell ${meta.cls} ${interactive ? 'is-interactive' : ''}" ${attrs}>
            <span class="rhythm-arrow">${meta.symbol}</span>
            <span class="rhythm-beat">${beats[i] || ''}</span>
          </${closeTag}>
        `;
      }).join('')}
    </div>
  `;
}
