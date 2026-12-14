/**
 * BoldUp Cifras V0.2.0 — Exportação de PDF Personalizado BoldUp & Compartilhamento
 * 100% local e offline. Sem APIs pagas, sem envio externo automático.
 */

import {
  isChordLine,
  isSectionLine,
  isTabLine,
  parseSectionWithChordsLine,
  transposeContent,
  computeCapoState,
  getSemitoneDiff,
  extractUniqueChords,
  toChordPro,
  transformContentForViewMode
} from './music.js';

import { lookupChordForTuning, renderChordSVG } from './chords.js';
import { formatRhythmText } from './rhythms.js';
import { getTuningPreset } from './audio.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFilename(name, ext = 'txt') {
  const base = String(name || 'cifra')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'cifra';
  return `${base}.${ext}`;
}

/**
 * Valida URL opcional de referência/YouTube (somente http/https).
 */
export function sanitizeExternalUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

/**
 * Agrupa linhas da cifra em blocos indivisíveis (par acorde+letra ou seção+primeira linha)
 * para evitar quebras indesejadas entre páginas ou colunas no PDF.
 */
function buildPrintBlocksHTML(content, { chordColor = '#D41425', includeTabs = true } = {}) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      blocks.push('<div class="pdf-blank"></div>');
      i++;
      continue;
    }

    if (isTabLine(line)) {
      if (!includeTabs) {
        i++;
        continue;
      }
      const tabLines = [];
      while (i < lines.length && isTabLine(lines[i])) {
        tabLines.push(escapeHtml(lines[i]));
        i++;
      }
      blocks.push(`<pre class="pdf-block pdf-tab">${tabLines.join('\n')}</pre>`);
      continue;
    }

    const mixed = parseSectionWithChordsLine(line);
    if (mixed) {
      blocks.push(
        `<div class="pdf-block pdf-mixed"><span class="pdf-section">${escapeHtml(mixed.label)}</span> <span class="pdf-chords" style="color:${escapeHtml(chordColor)}">${escapeHtml(mixed.chordsPart.trim())}</span></div>`
      );
      i++;
      continue;
    }

    if (isSectionLine(line)) {
      const label = line.trim().replace(/^\[|\]$/g, '').replace(/:$/, '');
      blocks.push(`<div class="pdf-section-wrap"><span class="pdf-section">${escapeHtml(label)}</span></div>`);
      i++;
      continue;
    }

    if (isChordLine(line)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() !== '' && !isChordLine(next) && !isSectionLine(next) && !parseSectionWithChordsLine(next) && !isTabLine(next)) {
        // Par acorde + letra protegido contra quebra de página/coluna
        blocks.push(
          `<div class="pdf-block pdf-pair"><div class="pdf-chord-line" style="color:${escapeHtml(chordColor)}">${escapeHtml(line)}</div><div class="pdf-lyric-line">${escapeHtml(next)}</div></div>`
        );
        i += 2;
        continue;
      }
      blocks.push(`<div class="pdf-block pdf-chord-line" style="color:${escapeHtml(chordColor)}">${escapeHtml(line)}</div>`);
      i++;
      continue;
    }

    blocks.push(`<div class="pdf-block pdf-lyric-line">${escapeHtml(line)}</div>`);
    i++;
  }

  return blocks.join('\n');
}

export const DEFAULT_PDF_OPTIONS = {
  orientation: 'portrait', // 'portrait' | 'landscape'
  columns: 1, // 1 | 2
  fontSizePt: 11, // 9..16
  chordColor: '#D41425',
  keyMode: 'preferred', // 'original' | 'preferred' | 'current'
  showDiagrams: true,
  showNotes: false,
  showBpm: true,
  showRhythm: true,
  showTabs: true,
  showCapo: true,
  accidentalMode: 'auto'
};

/**
 * Gera HTML completo pronto para impressão/PDF A4 (100% offline, identidade BoldUp).
 */
export function buildBoldUpPdfHtml(song, options = {}, { rhythm = null, activeSoundingOffset = null } = {}) {
  const cfg = { ...DEFAULT_PDF_OPTIONS, ...options };
  const originalKey = song.key || 'C';
  let soundingOffset = 0;

  if (cfg.keyMode === 'current' && activeSoundingOffset !== null) {
    soundingOffset = activeSoundingOffset;
  } else if (cfg.keyMode === 'preferred' && song.preferredKey) {
    soundingOffset = getSemitoneDiff(originalKey, song.preferredKey);
  }

  const capo = cfg.showCapo ? (song.capo || 0) : 0;
  const capoState = computeCapoState({
    originalKey,
    soundingOffset,
    capo,
    accidentalMode: cfg.accidentalMode
  });

  const transposed = transposeContent(song.content, capoState.chordRenderSteps, capoState.playedKey, cfg.accidentalMode);
  const filteredContent = transformContentForViewMode(transposed, 'full', { includeTabs: cfg.showTabs });
  const uniqueChords = extractUniqueChords(filteredContent);
  const tuningPreset = getTuningPreset(song.tuning || 'standard', song.customTuning);

  const metaPills = [];
  if (capoState.capo > 0) {
    metaPills.push(`Tom sonoro: <strong>${escapeHtml(capoState.soundingKey)}</strong>`);
    metaPills.push(`Capo: <strong>${capoState.capo}ª casa</strong>`);
    metaPills.push(`Acordes executados: <strong>${escapeHtml(capoState.playedKey)}</strong>`);
  } else {
    metaPills.push(`Tom: <strong>${escapeHtml(capoState.soundingKey)}</strong>${capoState.soundingKey !== capoState.originalKey ? ` (orig. ${escapeHtml(capoState.originalKey)})` : ''}`);
  }
  if (song.tuning && song.tuning !== 'standard') {
    metaPills.push(`Afinação: <strong>${escapeHtml(tuningPreset.shortName)}</strong>`);
  }
  if (cfg.showBpm && song.bpm) {
    metaPills.push(`BPM: <strong>${escapeHtml(song.bpm)}</strong> (${escapeHtml(song.timeSignature || '4/4')})`);
  }
  if (cfg.showRhythm && rhythm) {
    metaPills.push(`Batida: <strong>${escapeHtml(rhythm.name)}</strong> (${escapeHtml(formatRhythmText(rhythm))})`);
  }

  let diagramsHTML = '';
  if (cfg.showDiagrams && uniqueChords.length) {
    const renderedCards = uniqueChords
      .slice(0, 14)
      .map((ch) => {
        const info = lookupChordForTuning(ch, song.tuning || 'standard', song.customTuning);
        if (!info || !info.tuningCompatible || !info.voicings.length) return '';
        const svg = renderChordSVG(info.voicings[0], { stringLabels: info.stringLabels })
          .replace(/var\(--accent\)/g, cfg.chordColor)
          .replace(/var\(--accent-chord\)/g, cfg.chordColor)
          .replace(/var\(--text-muted\)/g, '#52525B');
        return `<div class="pdf-chord-card"><div class="pdf-chord-card-name" style="color:${escapeHtml(cfg.chordColor)}">${escapeHtml(ch)}</div>${svg}</div>`;
      })
      .filter(Boolean);

    if (renderedCards.length) {
      diagramsHTML = `
        <section class="pdf-diagrams-section">
          <div class="pdf-subhead">Diagramas de Acordes (${escapeHtml(tuningPreset.shortName)})</div>
          <div class="pdf-diagrams-grid">${renderedCards.join('')}</div>
        </section>
      `;
    }
  }

  const notesHTML = cfg.showNotes && song.notes && song.notes.trim()
    ? `
      <section class="pdf-notes-section">
        <div class="pdf-subhead">Anotações de Execução</div>
        <div class="pdf-notes-body">${escapeHtml(song.notes.trim()).replace(/\n/g, '<br/>')}</div>
      </section>
    `
    : '';

  const sheetBlocks = buildPrintBlocksHTML(filteredContent, {
    chordColor: cfg.chordColor,
    includeTabs: cfg.showTabs
  });

  const colCount = Number(cfg.columns) === 2 ? 2 : 1;
  const fontPt = Math.max(8, Math.min(18, Number(cfg.fontSizePt) || 11));
  const orientation = cfg.orientation === 'landscape' ? 'landscape' : 'portrait';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(song.title)} — BoldUp Cifras PDF</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 12mm 13mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #111111;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .pdf-page {
      max-width: ${orientation === 'landscape' ? '270mm' : '184mm'};
      margin: 0 auto;
    }
    .pdf-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding-bottom: 10px;
      border-bottom: 2px solid #111111;
      margin-bottom: 10px;
    }
    .pdf-title {
      margin: 0;
      font-size: 20pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #09090B;
      line-height: 1.15;
    }
    .pdf-artist {
      margin-top: 3px;
      font-size: 11pt;
      color: #3F3F46;
      font-weight: 600;
    }
    .pdf-composer {
      margin-top: 2px;
      font-size: 9pt;
      color: #71717A;
    }
    .pdf-brand {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 9pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #111111;
      white-space: nowrap;
    }
    .pdf-brand-mark {
      width: 18px;
      height: 18px;
      border-radius: 5px;
      background: #D41425;
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 900;
    }
    .pdf-brand span { color: #D41425; }
    .pdf-meta-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      padding: 6px 10px;
      background: #F4F4F5;
      border-radius: 6px;
      font-size: 9pt;
      color: #27272A;
      margin-bottom: 12px;
    }
    .pdf-sheet {
      font-family: "JetBrains Mono", "SFMono-Regular", ui-monospace, "Roboto Mono", Menlo, Consolas, monospace;
      font-size: ${fontPt}pt;
      line-height: 1.48;
      column-count: ${colCount};
      column-gap: 22px;
      column-rule: ${colCount === 2 ? '1px solid #E4E4E7' : 'none'};
    }
    .pdf-block {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .pdf-pair {
      margin-bottom: 3px;
    }
    .pdf-chord-line, .pdf-chords {
      font-weight: 700;
      white-space: pre;
      color: ${escapeHtml(cfg.chordColor)};
    }
    .pdf-lyric-line {
      white-space: pre-wrap;
      color: #111111;
    }
    .pdf-section-wrap {
      break-after: avoid;
      page-break-after: avoid;
      margin: 10px 0 3px 0;
    }
    .pdf-mixed {
      margin: 8px 0 4px 0;
      white-space: pre-wrap;
    }
    .pdf-section {
      display: inline-block;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif;
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      background: #F4F4F5;
      border: 1px solid #D4D4D8;
      border-radius: 4px;
      padding: 1px 6px;
      color: #18181B;
    }
    .pdf-blank { height: 7px; }
    .pdf-tab {
      margin: 6px 0;
      padding: 6px 8px;
      background: #FAFAFA;
      border-left: 2px solid #D41425;
      font-size: ${Math.max(8, fontPt - 1.5)}pt;
      line-height: 1.3;
      overflow: hidden;
    }
    .pdf-subhead {
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #52525B;
      margin-bottom: 6px;
    }
    .pdf-notes-section {
      margin-top: 12px;
      padding: 8px 10px;
      border: 1px solid #E4E4E7;
      border-left: 3px solid #D41425;
      border-radius: 6px;
      background: #FAFAFA;
      break-inside: avoid;
    }
    .pdf-notes-body {
      font-size: 9.5pt;
      color: #27272A;
      line-height: 1.45;
    }
    .pdf-diagrams-section {
      margin-top: 14px;
      padding-top: 10px;
      border-top: 1px solid #E4E4E7;
      break-inside: avoid;
    }
    .pdf-diagrams-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
      gap: 8px;
    }
    .pdf-chord-card {
      border: 1px solid #E4E4E7;
      border-radius: 6px;
      padding: 4px;
      text-align: center;
      color: #111111;
    }
    .pdf-chord-card-name {
      font-family: ui-monospace, monospace;
      font-size: 9.5pt;
      font-weight: 800;
      margin-bottom: 2px;
    }
    .pdf-chord-card svg {
      width: 68px;
      height: auto;
      display: block;
      margin: 0 auto;
    }
    .pdf-footer {
      margin-top: 16px;
      padding-top: 6px;
      border-top: 1px solid #E4E4E7;
      display: flex;
      justify-content: space-between;
      font-size: 8pt;
      color: #71717A;
    }
  </style>
</head>
<body>
  <div class="pdf-page">
    <header class="pdf-header">
      <div>
        <h1 class="pdf-title">${escapeHtml(song.title)}</h1>
        <div class="pdf-artist">${escapeHtml(song.artist || 'Artista desconhecido')}${song.genre ? ` • ${escapeHtml(song.genre)}` : ''}</div>
        ${song.composer ? `<div class="pdf-composer">Composição: ${escapeHtml(song.composer)}</div>` : ''}
      </div>
      <div class="pdf-brand">
        <span class="pdf-brand-mark">B</span>
        BoldUp <span>Cifras</span>
      </div>
    </header>

    <div class="pdf-meta-bar">${metaPills.map((p) => `<span>${p}</span>`).join('')}</div>

    <main class="pdf-sheet">${sheetBlocks}</main>

    ${notesHTML}
    ${diagramsHTML}

    <footer class="pdf-footer">
      <span>BoldUp Cifras V0.2.0 • Impressão Offline</span>
      <span>${escapeHtml(song.title)}${song.artist ? ` — ${escapeHtml(song.artist)}` : ''}</span>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Dispara impressão local (Salvar como PDF no Android/Desktop) usando iframe isolado.
 * Retorna { ok, method } para feedback claro ao usuário.
 */
export function triggerLocalPdfPrint(pdfHtml) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { ok: false, method: 'unsupported' };
  }

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(pdfHtml);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        // Fallback: abrir em nova aba se iframe print falhar
        const blob = new Blob([pdfHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }
      setTimeout(() => iframe.remove(), 4000);
    }, 220);

    return { ok: true, method: 'print' };
  } catch {
    return { ok: false, method: 'fallback-needed' };
  }
}

// ============================================================================
// Compartilhamento (Texto simples, TXT, ChordPro, Web Share API, Download)
// ============================================================================

export function buildPlainTextShare(song, { transposedContent = null, capoState = null, includeNotes = false, rhythm = null } = {}) {
  const lines = [
    `${song.title || 'Sem título'} — ${song.artist || 'Artista desconhecido'}`
  ];
  if (song.composer) lines.push(`Composição: ${song.composer}`);
  if (capoState) {
    if (capoState.capo > 0) {
      lines.push(`Tom sonoro: ${capoState.soundingKey} | Capotraste: ${capoState.capo}ª casa | Acordes: ${capoState.playedKey}`);
    } else {
      lines.push(`Tom: ${capoState.soundingKey}`);
    }
  } else if (song.key) {
    lines.push(`Tom: ${song.key}`);
  }
  if (song.bpm) lines.push(`BPM: ${song.bpm} (${song.timeSignature || '4/4'})`);
  if (rhythm) lines.push(`Batida: ${rhythm.name} (${formatRhythmText(rhythm)})`);
  lines.push('', transposedContent ?? song.content ?? '');
  if (includeNotes && song.notes && song.notes.trim()) {
    lines.push('', '--- Anotações ---', song.notes.trim());
  }
  return lines.join('\n').trim();
}

export function buildChordProShare(song, { transposedContent = null, activeKey = null, includeNotes = false } = {}) {
  return toChordPro(
    {
      ...song,
      key: activeKey || song.key || 'C',
      content: transposedContent ?? song.content ?? ''
    },
    { includeNotes }
  );
}

export function downloadTextFile(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Usa Web Share API quando disponível; faz fallback seguro para download ou clipboard.
 */
export async function shareContent({ title, text, filename = null, mimeType = 'text/plain;charset=utf-8' }) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (filename && typeof File !== 'undefined' && typeof navigator.canShare === 'function') {
        const file = new File([text], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title, files: [file] });
          return { ok: true, method: 'web-share-file' };
        }
      }
      await navigator.share({ title, text });
      return { ok: true, method: 'web-share-text' };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { ok: false, method: 'cancelled' };
      }
    }
  }

  if (filename) {
    downloadTextFile(text, filename, mimeType);
    return { ok: true, method: 'download' };
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    } catch {}
  }

  return { ok: false, method: 'unavailable' };
}
