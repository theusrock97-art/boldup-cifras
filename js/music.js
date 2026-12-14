/**
 * BoldUp Cifras V0.2.0 — Motor Musical, Transposição, Capotraste,
 * Parser ChordPro, Limpeza de Importação e Detecção de Duplicidades.
 * Preserva posicionamento horizontal dos acordes e tablaturas.
 */

export const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const ALL_KEYS = [
  'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'
];

export const KEY_PICKER_MAJOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEY_PICKER_MINOR = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

export const NOTE_TO_INDEX = {
  'C': 0, 'B#': 0,
  'C#': 1, 'Db': 1,
  'D': 2,
  'D#': 3, 'Eb': 3,
  'E': 4, 'Fb': 4,
  'F': 5, 'E#': 5,
  'F#': 6, 'Gb': 6,
  'G': 7,
  'G#': 8, 'Ab': 8,
  'A': 9,
  'A#': 10, 'Bb': 10,
  'B': 11, 'Cb': 11
};

const FLAT_KEYS = new Set([
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb',
  'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'
]);

/**
 * Regex rigorosa para reconhecer acordes modernos e notação brasileira (7M, 7(9), m7(b5), etc.)
 */
const CHORD_REGEX = /^([A-G](?:#|b|♯|♭)?)((?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-)?(?:[0-9]{1,2}(?:\/[0-9]{1,2})?)?(?:M|maj|min|dim|aug|sus[24]?|add[0-9]{1,2}|[#b+-][0-9]{1,2}|°|º|ø|\+)*?(?:\([#b0-9mM+,/ -]+\))*?)(\/[A-G](?:#|b|♯|♭)?)?$/;

const SECTION_KEYWORDS = 'Intro|Introdução|Introducao|Verso|Estrofe|Pré-Refrão|Pre-Refrão|Pre-Refrao|Refrão|Refrao|Coro|Ponte|Bridge|Solo|Interlúdio|Interludio|Final|Finalização|Finalizacao|Outro|Coda|Primeira Parte|Segunda Parte|Terceira Parte|Parte\\s*[A-Z0-9]+|Instrumental|Turnaround|Tag|Refrão Final';

const SECTION_REGEX = new RegExp(`^\\s*(\\[[^\\]]+\\]|(?:${SECTION_KEYWORDS})(?:\\s*\\d*)?:?)\\s*$`, 'i');

// Captura prefixo de seção seguido de acordes na mesma linha, ex: "[Intro] Am7 G F Dm E" ou "Solo: G D Em C"
const SECTION_INLINE_PREFIX_REGEX = new RegExp(
  `^(\\s*)(\\[(?:${SECTION_KEYWORDS})(?:\\s*\\d*)?\\]|(?:${SECTION_KEYWORDS})(?:\\s*\\d*)?:)(\\s+)(.+)$`,
  'i'
);

const BAR_NOISE_REGEX = /^(\||\|\||:|\/|%|x\d+|\d+x|\(\d+x\)|\(x\d+\)|-|–|—|\(|\)|\.|,|\*)+$/i;

// Linhas de tablatura (ex: "e|---0---2---|", "E|--3-5-7--|")
const TAB_LINE_REGEX = /^\s*([eBGDAE][#b]?)\s*\|[-0-9hHpPbB\/\\~xX()^sS|.\s*]{4,}$/;

/**
 * Normaliza símbolos unicode ♯ e ♭ para # e b.
 */
export function normalizeAccidentals(text) {
  return String(text || '').replace(/♯/g, '#').replace(/♭/g, 'b');
}

/**
 * Normaliza chave textual (sem acentos, minúsculas, espaços simples) para comparação e duplicidades.
 */
export function normalizeCompareText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compara duas tonalidades considerando enarmonias (ex: C# == Db, G#m == Abm).
 */
export function keysAreEquivalent(keyA, keyB) {
  const a = parseKeyInfo(keyA);
  const b = parseKeyInfo(keyB);
  if (!a || !b) return false;
  return a.index === b.index && a.isMinor === b.isMinor;
}

export function parseKeyInfo(key) {
  if (!key) return null;
  const norm = normalizeAccidentals(String(key).trim());
  const match = /^([A-G][#b]?)(m?)$/.exec(norm);
  if (!match) return null;
  const idx = NOTE_TO_INDEX[match[1]];
  if (idx === undefined) return null;
  return { root: match[1], isMinor: match[2] === 'm', index: idx, normalized: match[1] + match[2] };
}

/**
 * Detecta se uma linha faz parte de uma tablatura de violão/guitarra.
 */
export function isTabLine(line) {
  return TAB_LINE_REGEX.test(String(line || ''));
}

/**
 * Remove apenas delimitadores externos ao redor do acorde (ex: "(G)", "|Am|", "[C]"),
 * preservando parênteses internos de tensões como Bm7(b5) ou G7(13).
 */
export function stripChordWrappers(rawToken) {
  let token = String(rawToken || '').trim();
  let lead = '';
  let trail = '';

  const leadPipe = /^[\[\|]+/.exec(token);
  if (leadPipe) {
    lead += leadPipe[0];
    token = token.slice(leadPipe[0].length);
  }
  const trailPipe = /[\]\|*,]+$/.exec(token);
  if (trailPipe) {
    trail = trailPipe[0] + trail;
    token = token.slice(0, token.length - trailPipe[0].length);
  }
  while (token.startsWith('(') && token.endsWith(')')) {
    let depth = 0;
    let wrapsEntire = true;
    for (let i = 0; i < token.length - 1; i++) {
      if (token[i] === '(') depth++;
      else if (token[i] === ')') depth--;
      if (depth === 0) {
        wrapsEntire = false;
        break;
      }
    }
    if (!wrapsEntire) break;
    lead += '(';
    trail = ')' + trail;
    token = token.slice(1, -1);
  }

  return { lead, core: normalizeAccidentals(token), trail };
}

/**
 * Verifica se um token isolado é um acorde válido.
 */
export function isChordToken(rawToken) {
  if (!rawToken) return false;
  const { core: cleaned } = stripChordWrappers(rawToken);

  if (!cleaned || cleaned.length > 18) return false;

  const match = CHORD_REGEX.exec(cleaned);
  if (!match) return false;

  const [, root, quality = '', bass = ''] = match;
  if (!(root in NOTE_TO_INDEX)) return false;

  if (quality) {
    const validQuality = /^(?:(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-)?(?:[0-9]{1,2}(?:\/[0-9]{1,2})?)?(?:M|maj|m|sus[24]?|add[0-9]{1,2}|dim|aug|[#b+-][0-9]{1,2}|°|º|ø|\+)*)(?:\([#b0-9mM+,/ -]+\))*$/;
    if (!validQuality.test(quality)) return false;
  }

  if (bass) {
    const bassNote = bass.slice(1);
    if (!(bassNote in NOTE_TO_INDEX)) return false;
  }

  return true;
}

/**
 * Analisa se uma linha combina cabeçalho de seção + sequência de acordes na mesma linha.
 * Ex: "[Intro] Am7 G F Dm E", "Solo: G D/F# Em7 C (2x)", "[Final] C G Am F".
 * Retorna { indent, rawPrefix, label, gap, chordsPart } ou null se não for o caso.
 */
export function parseSectionWithChordsLine(line) {
  const str = String(line || '');
  const match = SECTION_INLINE_PREFIX_REGEX.exec(str);
  if (!match) return null;

  const [, indent, rawPrefix, gap, rest] = match;
  const trimmedRest = rest.trim();
  if (!trimmedRest) return null;
  if (/[!?;]$/.test(trimmedRest)) return null;

  const tokens = trimmedRest.split(/\s+/);
  let chordCount = 0;
  for (const tok of tokens) {
    if (BAR_NOISE_REGEX.test(tok)) continue;
    if (isChordToken(tok)) {
      chordCount++;
    } else {
      return null;
    }
  }

  if (chordCount === 0) return null;

  const label = rawPrefix.trim().replace(/^\[|\]$/g, '').replace(/:$/, '').trim();
  return { indent, rawPrefix, label, gap, chordsPart: rest };
}

/**
 * Determina se uma linha de texto é um cabeçalho de seção puro (ex: [Refrão], Intro:).
 */
export function isSectionLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  if (/\[[A-G][^\]]*\][^\s]/.test(trimmed)) return false;
  if (parseSectionWithChordsLine(line)) return false;
  return SECTION_REGEX.test(trimmed);
}

/**
 * Determina se uma linha é composta por acordes (cifra acima da letra).
 * Evita identificar palavras comuns de letra como acordes.
 */
export function isChordLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  if (isTabLine(line)) return false;
  if (isSectionLine(trimmed)) return false;
  if (parseSectionWithChordsLine(line)) return false;
  if (/[!?;]$/.test(trimmed)) return false;

  const tokens = trimmed.split(/\s+/);
  let chordCount = 0;

  for (const token of tokens) {
    if (BAR_NOISE_REGEX.test(token)) continue;
    if (isChordToken(token)) {
      chordCount++;
    } else {
      return false;
    }
  }

  if (chordCount === 0) return false;

  return true;
}

/**
 * Decide se devemos preferir bemóis (b) ou sustenidos (#) para uma tonalidade alvo.
 */
export function shouldPreferFlat(targetKey, accidentalMode = 'auto') {
  if (accidentalMode === 'flat') return true;
  if (accidentalMode === 'sharp') return false;
  if (!targetKey) return false;
  const norm = normalizeAccidentals(targetKey.trim());
  return FLAT_KEYS.has(norm) || norm.includes('b');
}

/**
 * Transpõe uma nota simples (ex: "F#", +2 -> "G#").
 */
export function transposeNote(note, semitones, preferFlat = false) {
  const norm = normalizeAccidentals(note);
  const idx = NOTE_TO_INDEX[norm];
  if (idx === undefined) return note;
  const nextIdx = ((idx + semitones) % 12 + 12) % 12;
  return preferFlat ? NOTES_FLAT[nextIdx] : NOTES_SHARP[nextIdx];
}

/**
 * Transpõe um acorde completo, incluindo baixo (ex: "D/F#", +2 -> "E/G#").
 */
export function transposeChord(chordToken, semitones, preferFlat = false) {
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return chordToken;

  const { lead, core, trail } = stripChordWrappers(chordToken);
  const match = CHORD_REGEX.exec(core);
  if (!match) return chordToken;

  const [, root, quality = '', bass = ''] = match;
  const newRoot = transposeNote(root, steps, preferFlat);
  const newBass = bass ? '/' + transposeNote(bass.slice(1), steps, preferFlat) : '';

  return `${lead}${newRoot}${quality}${newBass}${trail}`;
}

/**
 * Transpõe a tonalidade principal da música (ex: "G" + 2 -> "A", "Am" + 2 -> "Bm").
 */
export function transposeKey(key, semitones, accidentalMode = 'auto') {
  if (!key) return '';
  const norm = normalizeAccidentals(key.trim());
  const match = /^([A-G][#b]?)(m?)$/.exec(norm);
  if (!match) return key;
  const [, root, minor] = match;
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return norm;

  const idx = NOTE_TO_INDEX[root];
  if (idx === undefined) return key;
  const nextIdx = (idx + steps) % 12;

  let useFlat;
  if (accidentalMode === 'flat') {
    useFlat = true;
  } else if (accidentalMode === 'sharp') {
    useFlat = false;
  } else {
    const naturalMajor = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const naturalMinor = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
    return (minor ? naturalMinor[nextIdx] : naturalMajor[nextIdx]) + minor;
  }

  return (useFlat ? NOTES_FLAT[nextIdx] : NOTES_SHARP[nextIdx]) + minor;
}

/**
 * Calcula a diferença em semitons entre duas tonalidades.
 */
export function getSemitoneDiff(fromKey, toKey) {
  const fromMatch = /^([A-G][#b]?)/.exec(normalizeAccidentals(fromKey || ''));
  const toMatch = /^([A-G][#b]?)/.exec(normalizeAccidentals(toKey || ''));
  if (!fromMatch || !toMatch) return 0;
  const a = NOTE_TO_INDEX[fromMatch[1]];
  const b = NOTE_TO_INDEX[toMatch[1]];
  if (a === undefined || b === undefined) return 0;
  return ((b - a) % 12 + 12) % 12;
}

/**
 * Calcula as tonalidades com Capotraste sem jamais aplicar dupla transposição.
 *
 * Teoria musical:
 * - `originalKey`: tom em que a cifra base está escrita (sem capo).
 * - `soundingOffset`: deslocamento em semitons desejado na tonalidade SONORA (ex: tom preferido / +1/2 / -1/2).
 * - `capo`: casa do capotraste (0..12).
 * - `soundingKey` = originalKey + soundingOffset (o tom que realmente soa).
 * - `playedKey`   = soundingKey - capo (as formas de acordes executadas com o capo).
 * - `chordRenderSteps` = (soundingOffset - capo) mod 12 — passo único aplicado ao texto da cifra!
 */
export function computeCapoState({ originalKey = 'C', soundingOffset = 0, capo = 0, accidentalMode = 'auto' }) {
  const safeCapo = Math.max(0, Math.min(12, Math.round(Number(capo) || 0)));
  const safeOffset = ((Math.round(Number(soundingOffset) || 0) % 12) + 12) % 12;
  const soundingKey = transposeKey(originalKey, safeOffset, accidentalMode);
  const chordRenderSteps = ((safeOffset - safeCapo) % 12 + 12) % 12;
  const playedKey = transposeKey(originalKey, chordRenderSteps, accidentalMode);

  return {
    originalKey: normalizeAccidentals(originalKey || 'C'),
    soundingKey,
    playedKey,
    capo: safeCapo,
    soundingOffset: safeOffset,
    chordRenderSteps
  };
}

/**
 * Transpõe uma linha de acordes preservando o alinhamento horizontal.
 */
export function transposeChordLine(line, semitones, preferFlat = false) {
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return line;

  const parts = line.split(/(\s+)/);
  let carryDelta = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    if (/^\s+$/.test(part)) {
      if (carryDelta !== 0 && i > 0) {
        const currentLen = part.length;
        if (carryDelta > 0) {
          const shrink = Math.min(carryDelta, Math.max(0, currentLen - 1));
          parts[i] = ' '.repeat(currentLen - shrink);
          carryDelta -= shrink;
        } else {
          parts[i] = part + ' '.repeat(-carryDelta);
          carryDelta = 0;
        }
      }
    } else if (isChordToken(part)) {
      const next = transposeChord(part, steps, preferFlat);
      carryDelta += next.length - part.length;
      parts[i] = next;
    }
  }

  return parts.join('');
}

/**
 * Transpõe todo o texto da cifra preservando letra, seções, tablaturas e alinhamento.
 * Também transpõe linhas mistas como "[Intro] Am7 G F Dm E".
 */
export function transposeContent(content, semitones, targetKey = '', accidentalMode = 'auto') {
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return content || '';

  const preferFlat = shouldPreferFlat(targetKey, accidentalMode);
  const lines = String(content || '').split(/\r?\n/);

  return lines
    .map((line) => {
      if (isTabLine(line)) return line;
      const mixed = parseSectionWithChordsLine(line);
      if (mixed) {
        return `${mixed.indent}${mixed.rawPrefix}${mixed.gap}${transposeChordLine(mixed.chordsPart, steps, preferFlat)}`;
      }
      if (isChordLine(line)) {
        return transposeChordLine(line, steps, preferFlat);
      }
      return line;
    })
    .join('\n');
}

/**
 * Extrai todos os acordes únicos presentes na cifra (incluindo linhas "[Intro] Am7 G F Dm E").
 */
export function extractUniqueChords(content) {
  const seen = new Set();
  const result = [];
  const lines = String(content || '').split(/\r?\n/);

  for (const line of lines) {
    let chordSource = null;
    const mixed = parseSectionWithChordsLine(line);
    if (mixed) {
      chordSource = mixed.chordsPart;
    } else if (isChordLine(line)) {
      chordSource = line;
    }
    if (!chordSource) continue;

    const tokens = chordSource.trim().split(/\s+/);
    for (const raw of tokens) {
      if (!isChordToken(raw)) continue;
      const { core: clean } = stripChordWrappers(raw);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }

  return result;
}

/**
 * Tenta detectar o tom inicial a partir do primeiro acorde da cifra.
 */
export function detectKeyFromContent(content) {
  const chords = extractUniqueChords(content);
  if (!chords.length) return 'C';
  const first = chords[0];
  const match = /^([A-G][#b]?)(m(?!aj))?/.exec(first);
  if (!match) return 'C';
  return match[1] + (match[2] ? 'm' : '');
}

/**
 * Filtra conteúdo para os 3 modos de visualização sem alterar o texto armazenado:
 * - 'full': cifra completa (letra, acordes, seções, tablaturas)
 * - 'chords': somente acordes (mantém seções, linhas de acordes e tablaturas; oculta letras)
 * - 'lyrics': somente letra (mantém seções e letras; oculta linhas puras de acordes e tablaturas)
 */
export function transformContentForViewMode(content, viewMode = 'full', { includeTabs = true } = {}) {
  const lines = String(content || '').split(/\r?\n/);
  const out = [];

  for (const line of lines) {
    if (isTabLine(line)) {
      if (includeTabs && viewMode !== 'lyrics') {
        out.push(line);
      }
      continue;
    }

    if (viewMode === 'full') {
      out.push(line);
      continue;
    }

    if (!line.trim()) {
      out.push('');
      continue;
    }

    const mixed = parseSectionWithChordsLine(line);
    if (mixed) {
      if (viewMode === 'chords') {
        out.push(line);
      } else {
        out.push(`[${mixed.label}]`);
      }
      continue;
    }

    if (isSectionLine(line)) {
      out.push(line);
      continue;
    }

    if (isChordLine(line)) {
      if (viewMode === 'chords') out.push(line);
      continue;
    }

    // Linha de letra
    if (viewMode === 'lyrics') {
      out.push(line);
    }
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ============================================================================
// ChordPro & Limpeza Inteligente de Importação
// ============================================================================

export function isChordProFormat(text) {
  if (!text) return false;
  if (/^\s*\{(title|t|subtitle|st|artist|composer|key|capo|tempo|bpm|tuning|comment|c|soc|start_of_chorus|sov|start_of_verse)\b/im.test(text)) {
    return true;
  }
  const lines = text.split(/\r?\n/);
  let inlineMatches = 0;
  for (const line of lines) {
    const matches = line.match(/\[([A-G][#b♯♭]?[^\]\s]{0,12})\]/g);
    if (matches) {
      const hasLyrics = line.replace(/\[[^\]]+\]/g, '').trim().length > 0;
      const validChords = matches.every((m) => isChordToken(m.slice(1, -1)));
      if (validChords && (hasLyrics || matches.length >= 2)) {
        inlineMatches++;
      }
    }
  }
  return inlineMatches >= 1;
}

function mapTuningString(raw) {
  const s = normalizeCompareText(raw);
  if (!s) return '';
  if (s.includes('drop d') || s === 'd a d g b e') return 'drop-d';
  if (s.includes('dadgad') || s === 'd a d g a d') return 'dadgad';
  if (s.includes('open d') || s.includes('re aberto') || s === 'd a d f# a d') return 'open-d';
  if (s.includes('open g') || s.includes('sol aberto') || s === 'd g d g b d') return 'open-g';
  if (s.includes('meio tom') || s.includes('half step') || s.includes('eb ab db gb bb eb') || s.includes('d# g# c# f# a# d#')) return 'half-step-down';
  if (s.includes('um tom') || s.includes('full step') || s.includes('d g c f a d')) return 'full-step-down';
  if (s.includes('padrao') || s.includes('standard') || s === 'e a d g b e') return 'standard';
  return '';
}

export function parseChordPro(input) {
  const lines = String(input || '').split(/\r?\n/);
  let title = '';
  let artist = '';
  let composer = '';
  let genre = '';
  let key = '';
  let capo = 0;
  let bpm = null;
  let tuning = '';
  const outputLines = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const dirMatch = /^\{([a-zA-Z_]+)(?::\s*(.*?))?\}$/.exec(trimmed);
    if (dirMatch) {
      const directive = dirMatch[1].toLowerCase();
      const value = (dirMatch[2] || '').trim();

      if (directive === 'title' || directive === 't') title = value;
      else if (directive === 'subtitle' || directive === 'st' || directive === 'artist' || directive === 'a') artist = value;
      else if (directive === 'composer') composer = value;
      else if (directive === 'key') key = normalizeAccidentals(value);
      else if (directive === 'genre') genre = value;
      else if (directive === 'capo') {
        const n = parseInt(value, 10);
        if (Number.isFinite(n) && n >= 0 && n <= 12) capo = n;
      } else if (directive === 'tempo' || directive === 'bpm') {
        const n = parseInt(value, 10);
        if (Number.isFinite(n) && n >= 30 && n <= 300) bpm = n;
      } else if (directive === 'tuning') {
        tuning = mapTuningString(value) || tuning;
      } else if (directive === 'meta') {
        const metaMatch = /^(\w+)\s+(.+)$/.exec(value);
        if (metaMatch) {
          const mk = metaMatch[1].toLowerCase();
          const mv = metaMatch[2].trim();
          if (mk === 'artist') artist = mv;
          if (mk === 'composer') composer = mv;
          if (mk === 'genre') genre = mv;
          if (mk === 'key') key = normalizeAccidentals(mv);
          if (mk === 'capo') {
            const n = parseInt(mv, 10);
            if (Number.isFinite(n) && n >= 0 && n <= 12) capo = n;
          }
          if (mk === 'bpm' || mk === 'tempo') {
            const n = parseInt(mv, 10);
            if (Number.isFinite(n) && n >= 30 && n <= 300) bpm = n;
          }
          if (mk === 'tuning') tuning = mapTuningString(mv) || tuning;
        }
      } else if (directive === 'comment' || directive === 'c') {
        if (value) outputLines.push(`[${value}]`);
      } else if (directive === 'start_of_chorus' || directive === 'soc') {
        outputLines.push(value ? `[${value}]` : '[Refrão]');
      } else if (directive === 'start_of_verse' || directive === 'sov') {
        outputLines.push(value ? `[${value}]` : '[Verso]');
      } else if (directive === 'start_of_bridge' || directive === 'sob') {
        outputLines.push(value ? `[${value}]` : '[Ponte]');
      } else if (['end_of_chorus', 'eoc', 'end_of_verse', 'eov', 'end_of_bridge', 'eob'].includes(directive)) {
        outputLines.push('');
      }
      continue;
    }

    if (/\[[^\]]+\]/.test(rawLine) && !isSectionLine(rawLine) && !parseSectionWithChordsLine(rawLine)) {
      const tokenRegex = /\[([^\]]+)\]/g;
      let match;
      let lastIndex = 0;
      let lyricLine = '';
      const chordPlacements = [];
      let foundValidChord = false;

      while ((match = tokenRegex.exec(rawLine)) !== null) {
        const before = rawLine.slice(lastIndex, match.index);
        lyricLine += before;
        const candidate = normalizeAccidentals(match[1].trim());
        if (isChordToken(candidate)) {
          foundValidChord = true;
          chordPlacements.push({ pos: lyricLine.length, chord: candidate });
        } else {
          lyricLine += match[0];
        }
        lastIndex = tokenRegex.lastIndex;
      }
      lyricLine += rawLine.slice(lastIndex);

      if (foundValidChord) {
        let chordLine = '';
        for (const item of chordPlacements) {
          let targetPos = item.pos;
          if (chordLine.length > targetPos || (chordLine.length > 0 && chordLine.length === targetPos)) {
            targetPos = chordLine.length + 1;
          }
          chordLine += ' '.repeat(Math.max(0, targetPos - chordLine.length)) + item.chord;
        }
        outputLines.push(chordLine);
        if (lyricLine.trim().length > 0) {
          outputLines.push(lyricLine);
        }
        continue;
      }
    }

    outputLines.push(rawLine);
  }

  const content = outputLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const detectedKey = key || detectKeyFromContent(content);

  return {
    title,
    artist,
    composer,
    genre,
    key: detectedKey,
    capo,
    bpm,
    tuning: tuning || 'standard',
    content,
    removedNoiseCount: 0,
    format: 'chordpro'
  };
}

// Padrões seguros de ruído típico de interfaces web copiadas (nunca correspondem a letra musical)
const SAFE_UI_NOISE_PATTERNS = [
  /^(página inicial|início|home|buscar|pesquisar|entrar|login|cadastre-se|criar conta|minha conta)$/i,
  /^(exibir|ocultar|mostrar)\s+(cifra|cifras|acordes|tablatura|letra|vídeo|video|vídeo-aula|diagramas)$/i,
  /^(auto\s*rolagem|rolagem\s+automática|velocidade\s+de\s+rolagem|parar\s+rolagem)$/i,
  /^(restaurar|imprimir|corrigir\s+letra|corrigir\s+cifra|baixar\s+cifra|baixar\s+pdf|compartilhar|favoritar|adicionar\s+à\s+lista|salvar\s+na\s+lista)$/i,
  /^(texto|mini\s+player|canhoto|acordes\s+simplificados|simplificar\s+cifra|ver\s+acordes|ouvir\s+música)$/i,
  /^(principal|violão\s*&\s*guitarra|violão|guitarra|ukulele|teclado|baixo|cavaco|bateria)\s*$/i,
  /^(versão\s+principal|versão\s+simplificada|videoaula|vídeo\s+aula|tabs?|cifra\s+club\s+pro|assinatura|anúncio|publicidade)$/i,
  /^(menor|maior|meio\s+tom|1\/2\s+tom|baixar\s+tom|subir\s+tom)$/i,
  /^\d+[\.,]?\d*\s*(exibições|visualizações|views|curtidas|likes)$/i,
  /^(copiado|link\s+copiado|salvar\s+alterações|fechar|cancelar|enviar\s+correção)$/i
];

function isSafeUiNoiseLine(trimmedLine) {
  if (!trimmedLine) return false;
  if (trimmedLine.length > 65) return false;
  // Nunca descartar se contiver tablatura, seção ou acordes
  if (isTabLine(trimmedLine) || isSectionLine(trimmedLine) || isChordLine(trimmedLine) || parseSectionWithChordsLine(trimmedLine)) {
    return false;
  }
  return SAFE_UI_NOISE_PATTERNS.some((rx) => rx.test(trimmedLine));
}

/**
 * Converte e limpa texto simples copiado da internet ou documentos,
 * extraindo metadados e removendo apenas ruído de UI com segurança,
 * preservando rigorosamente acordes, alinhamento, letras, tablaturas e créditos.
 */
export function parsePlainTextCifra(input) {
  const raw = String(input || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = raw.split('\n');

  let title = '';
  let artist = '';
  let composer = '';
  let genre = '';
  let key = '';
  let capo = 0;
  let bpm = null;
  let tuning = '';
  let removedNoiseCount = 0;

  const cleaned = [];
  let inHeaderZone = true;
  let seenMusicalContent = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Preserva tablaturas integralmente sem qualquer alteração
    if (isTabLine(line)) {
      seenMusicalContent = true;
      inHeaderZone = false;
      cleaned.push(line);
      continue;
    }

    // Preserva linhas de seção ou acordes integralmente
    if (isSectionLine(line) || parseSectionWithChordsLine(line) || isChordLine(line)) {
      seenMusicalContent = true;
      inHeaderZone = false;
      cleaned.push(line);
      continue;
    }

    // Metadados explícitos (cabeçalho ou rodapé de atribuição)
    const tMatch = /^(?:t[ií]tulo|m[uú]sica|can[cç][aã]o)\s*:\s*(.+)$/i.exec(trimmed);
    const aMatch = /^(?:artista|banda|int[eé]rprete|cantor(?:a)?)\s*:\s*(.+)$/i.exec(trimmed);
    const cMatch = /^(?:composi[cç][aã]o|compositor(?:es|a)?|autor(?:es|a)?|letra\s+e\s+m[uú]sica)\s*:\s*(.+)$/i.exec(trimmed);
    const gMatch = /^(?:g[eê]nero|estilo)\s*:\s*(.+)$/i.exec(trimmed);
    const kMatch = /^(?:tom|tonalidade|key)\s*:\s*([A-G][#b♯♭]?m?)(?:\s*\(.*\))?$/i.exec(trimmed);
    const capoMatch = /^(?:capotraste|capo)\s*(?::|na|no)?\s*(\d{1,2})\s*(?:ª|º|a|o)?\s*(?:casa|fret)?$/i.exec(trimmed);
    const bpmMatch = /^(?:bpm|andamento|tempo)\s*:\s*(\d{2,3})(?:\s*bpm)?$/i.exec(trimmed);
    const tunMatch = /^(?:afina[cç][aã]o|tuning)\s*:\s*(.+)$/i.exec(trimmed);

    if (tMatch && inHeaderZone) {
      if (!title) title = tMatch[1].trim();
      removedNoiseCount++;
      continue;
    }
    if (aMatch && inHeaderZone) {
      if (!artist) artist = aMatch[1].trim();
      removedNoiseCount++;
      continue;
    }
    if (cMatch) {
      if (!composer) composer = cMatch[1].trim();
      // Preserva crédito se estiver no corpo/rodapé, ou armazena no campo compositor
      if (inHeaderZone) {
        removedNoiseCount++;
        continue;
      }
      cleaned.push(line);
      continue;
    }
    if (gMatch && inHeaderZone) {
      if (!genre) genre = gMatch[1].trim();
      removedNoiseCount++;
      continue;
    }
    if (kMatch && inHeaderZone) {
      if (!key) key = normalizeAccidentals(kMatch[1].trim());
      removedNoiseCount++;
      continue;
    }
    if (capoMatch && inHeaderZone) {
      const n = parseInt(capoMatch[1], 10);
      if (n >= 0 && n <= 12) capo = n;
      removedNoiseCount++;
      continue;
    }
    if (bpmMatch && inHeaderZone) {
      const n = parseInt(bpmMatch[1], 10);
      if (n >= 30 && n <= 300) bpm = n;
      removedNoiseCount++;
      continue;
    }
    if (tunMatch && inHeaderZone) {
      const mapped = mapTuningString(tunMatch[1]);
      if (mapped) tuning = mapped;
      removedNoiseCount++;
      continue;
    }

    // Ruído claro de navegação/UI (somente antes do início da música ou no final)
    if (isSafeUiNoiseLine(trimmed)) {
      removedNoiseCount++;
      continue;
    }

    // Detecta cabeçalho implícito "Título - Artista" nas linhas iniciais antes da cifra
    if (inHeaderZone && !seenMusicalContent && trimmed && !title) {
      const dashMatch = /^([^–—-]{2,60})\s+[-–—]\s+([^–—-]{2,50})$/.exec(trimmed);
      if (dashMatch && !/[.,!?]$/.test(trimmed)) {
        title = dashMatch[1].trim();
        artist = dashMatch[2].trim();
        removedNoiseCount++;
        continue;
      }
    }

    // Remove repetição exata de título/artista logo no topo antes do primeiro conteúdo musical
    if (!seenMusicalContent && trimmed) {
      const normLine = normalizeCompareText(trimmed);
      const normTitle = normalizeCompareText(title);
      const normArtist = normalizeCompareText(artist);
      if ((normTitle && normLine === normTitle) || (normArtist && normLine === normArtist)) {
        removedNoiseCount++;
        continue;
      }
    }

    if (trimmed) {
      inHeaderZone = false;
      seenMusicalContent = true;
    }
    cleaned.push(line);
  }

  // Remove linhas vazias excessivas (3+ seguidas -> 2) preservando espaços horizontais das linhas
  const compactLines = [];
  let blankStreak = 0;
  for (const l of cleaned) {
    if (!l.trim()) {
      blankStreak++;
      if (blankStreak <= 1) compactLines.push('');
    } else {
      blankStreak = 0;
      compactLines.push(l);
    }
  }

  while (compactLines.length && !compactLines[0].trim()) compactLines.shift();
  while (compactLines.length && !compactLines[compactLines.length - 1].trim()) compactLines.pop();

  const content = compactLines.join('\n') || raw.trim();

  return {
    title,
    artist,
    composer,
    genre,
    key: key || detectKeyFromContent(content),
    capo,
    bpm,
    tuning: tuning || 'standard',
    content,
    removedNoiseCount,
    format: 'plaintext'
  };
}

/**
 * Ponto único de importação inteligente (ChordPro ou Texto / Web).
 */
export function smartImportCifra(input) {
  const raw = String(input || '');
  if (isChordProFormat(raw)) {
    return parseChordPro(raw);
  }
  return parsePlainTextCifra(raw);
}

/**
 * Detecta músicas potencialmente duplicadas comparando título e artista normalizados
 * (insensível a maiúsculas, minúsculas, acentos e espaços).
 */
export function findDuplicateSongs(songs, title, artist = '', excludeId = null) {
  const normTitle = normalizeCompareText(title);
  const normArtist = normalizeCompareText(artist);
  if (!normTitle) return [];

  return (songs || []).filter((s) => {
    if (!s || (excludeId && s.id === excludeId)) return false;
    const sTitle = normalizeCompareText(s.title);
    const sArtist = normalizeCompareText(s.artist);
    if (sTitle !== normTitle) return false;
    // Se ambos têm artista informado, exige correspondência normalizada;
    // se um deles está vazio/desconhecido, ainda sinaliza duplicidade pelo título
    if (normArtist && sArtist && normArtist !== 'artista desconhecido' && sArtist !== 'artista desconhecido') {
      return sArtist === normArtist;
    }
    return true;
  });
}

/**
 * Exporta uma música para formato ChordPro (útil para compartilhamento/edição).
 */
export function toChordPro(song, { includeNotes = false } = {}) {
  const header = [
    `{title: ${song.title || 'Sem título'}}`,
    song.artist ? `{artist: ${song.artist}}` : '',
    song.composer ? `{composer: ${song.composer}}` : '',
    song.genre ? `{meta: genre ${song.genre}}` : '',
    song.key ? `{key: ${song.key}}` : '',
    song.capo > 0 ? `{capo: ${song.capo}}` : '',
    song.bpm ? `{tempo: ${song.bpm}}` : '',
    ''
  ].filter((l, i, arr) => l !== '' || i === arr.length - 1);

  const lines = String(song.content || '').split(/\r?\n/);
  const body = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const mixed = parseSectionWithChordsLine(line);
    if (mixed) {
      body.push(`{comment: ${mixed.label}}`);
      const converted = mixed.chordsPart.trim().replace(/\S+/g, (tok) => (isChordToken(tok) ? `[${normalizeAccidentals(tok)}]` : tok));
      body.push(converted);
      continue;
    }

    if (isSectionLine(line)) {
      const label = line.trim().replace(/^\[|\]$/g, '').replace(/:$/, '');
      body.push(`{comment: ${label}}`);
      continue;
    }

    if (isChordLine(line) && i + 1 < lines.length && !isChordLine(lines[i + 1]) && !isSectionLine(lines[i + 1]) && !parseSectionWithChordsLine(lines[i + 1]) && !isTabLine(lines[i + 1]) && lines[i + 1].trim() !== '') {
      const chordLine = line;
      const lyricLine = lines[i + 1];
      const chords = [];
      const regex = /\S+/g;
      let m;
      while ((m = regex.exec(chordLine)) !== null) {
        if (isChordToken(m[0])) {
          chords.push({ pos: m.index, chord: normalizeAccidentals(m[0]) });
        }
      }

      let merged = '';
      let cursor = 0;
      for (const c of chords) {
        if (c.pos > lyricLine.length) {
          merged += lyricLine.slice(cursor) + ' '.repeat(c.pos - Math.max(cursor, lyricLine.length)) + `[${c.chord}]`;
          cursor = lyricLine.length;
        } else {
          merged += lyricLine.slice(cursor, c.pos) + `[${c.chord}]`;
          cursor = c.pos;
        }
      }
      merged += lyricLine.slice(cursor);
      body.push(merged);
      i++;
      continue;
    }

    if (isChordLine(line)) {
      const converted = line.replace(/\S+/g, (tok) => (isChordToken(tok) ? `[${normalizeAccidentals(tok)}]` : tok));
      body.push(converted);
      continue;
    }

    body.push(line);
  }

  if (includeNotes && song.notes && song.notes.trim()) {
    body.push('', `{comment: Anotações}`, ...song.notes.trim().split(/\r?\n/));
  }

  return [...header, ...body].join('\n').trim();
}
