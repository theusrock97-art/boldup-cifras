/**
 * BoldUp Cifras V0.1.0 — Motor Musical, Transposição e Parser ChordPro
 * Preserva posicionamento horizontal dos acordes sobre a letra.
 */

export const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const ALL_KEYS = [
  'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'
];

export const KEY_PICKER_MAJOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEY_PICKER_MINOR = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

const NOTE_TO_INDEX = {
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
 * Grupo 1: Nota raiz (ex: C, F#, Bb)
 * Grupo 2: Qualidade e tensões (ex: m7, maj7, 7M(9), sus4, add9, °)
 * Grupo 3: Baixo opcional (ex: /F#, /G)
 */
const CHORD_REGEX = /^([A-G](?:#|b|♯|♭)?)((?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-)?(?:[0-9]{1,2}(?:\/[0-9]{1,2})?)?(?:M|maj|min|dim|aug|sus[24]?|add[0-9]{1,2}|[#b+-][0-9]{1,2}|°|º|ø|\+)*?(?:\([#b0-9mM+,/ -]+\))*?)(\/[A-G](?:#|b|♯|♭)?)?$/;

const SECTION_REGEX = /^\s*(\[[^\]]+\]|(?:Intro|Introdução|Verso|Estrofe|Pré-Refrão|Pre-Refrão|Refrão|Coro|Ponte|Bridge|Solo|Interlúdio|Final|Outro|Coda|Primeira Parte|Segunda Parte)(?:\s*\d*)?:?)\s*$/i;

const BAR_NOISE_REGEX = /^(\||\|\||:|\/|%|x\d+|\d+x|-|–|—|\(|\)|\.|,|\*)+$/i;

/**
 * Normaliza símbolos unicode ♯ e ♭ para # e b.
 */
export function normalizeAccidentals(text) {
  return String(text || '').replace(/♯/g, '#').replace(/♭/g, 'b');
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
  // Remove parênteses externos apenas se envolverem o acorde inteiro: "(G)" ou "(Dm7(9))"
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

  // Evitar falso positivo com números estranhos no meio sem qualidade válida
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
 * Determina se uma linha de texto é um cabeçalho de seção (ex: [Refrão], Intro:).
 */
export function isSectionLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  // Não confundir linha com acordes inline ChordPro como "[G]Quando o sol"
  if (/\[[A-G][^\]]*\][^\s]/.test(trimmed)) return false;
  return SECTION_REGEX.test(trimmed);
}

/**
 * Determina se uma linha é composta por acordes (cifra acima da letra).
 */
export function isChordLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  if (isSectionLine(trimmed)) return false;
  // Rejeita se parecer frase com pontuação final de letra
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
    // Escolha natural de tonalidade mais comum na música popular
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
 * Transpõe uma linha de acordes preservando o alinhamento horizontal
 * de cada acorde em relação às sílabas da letra abaixo.
 */
export function transposeChordLine(line, semitones, preferFlat = false) {
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return line;

  // Divide preservando espaços exatos
  const parts = line.split(/(\s+)/);
  let carryDelta = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    if (/^\s+$/.test(part)) {
      // Ajusta este espaçamento para compensar mudança de largura do acorde anterior
      if (carryDelta !== 0 && i > 0) {
        const currentLen = part.length;
        if (carryDelta > 0) {
          // Acorde cresceu -> encurta espaço mantendo ao menos 1 espaço entre acordes
          const shrink = Math.min(carryDelta, Math.max(0, currentLen - 1));
          parts[i] = ' '.repeat(currentLen - shrink);
          carryDelta -= shrink;
        } else {
          // Acorde encolheu -> acrescenta espaços para manter coluna seguinte intacta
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
 * Transpõe todo o texto da cifra preservando letra, seções e alinhamento.
 */
export function transposeContent(content, semitones, targetKey = '', accidentalMode = 'auto') {
  const steps = ((semitones % 12) + 12) % 12;
  if (steps === 0) return content || '';

  const preferFlat = shouldPreferFlat(targetKey, accidentalMode);
  const lines = String(content || '').split(/\r?\n/);

  return lines
    .map((line) => {
      if (isChordLine(line)) {
        return transposeChordLine(line, steps, preferFlat);
      }
      return line;
    })
    .join('\n');
}

/**
 * Extrai todos os acordes únicos presentes na cifra, na ordem de aparição.
 */
export function extractUniqueChords(content) {
  const seen = new Set();
  const result = [];
  const lines = String(content || '').split(/\r?\n/);

  for (const line of lines) {
    if (!isChordLine(line)) continue;
    const tokens = line.trim().split(/\s+/);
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
 * Detecta se o texto está em formato ChordPro (contém diretivas {title:...} ou acordes [Am] inline).
 */
export function isChordProFormat(text) {
  if (!text) return false;
  if (/^\s*\{(title|t|subtitle|st|artist|key|comment|c|soc|start_of_chorus|sov|start_of_verse)\b/im.test(text)) {
    return true;
  }
  // Verifica presença de acordes entre colchetes misturados com texto na mesma linha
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

/**
 * Converte texto em formato ChordPro para objeto estruturado { title, artist, genre, key, content }
 * convertendo acordes inline [G]Letra em formato cifra-sobre-letra perfeitamente alinhado.
 */
export function parseChordPro(input) {
  const lines = String(input || '').split(/\r?\n/);
  let title = '';
  let artist = '';
  let genre = '';
  let key = '';
  const outputLines = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // Diretivas ChordPro {chave: valor}
    const dirMatch = /^\{([a-zA-Z_]+)(?::\s*(.*?))?\}$/.exec(trimmed);
    if (dirMatch) {
      const directive = dirMatch[1].toLowerCase();
      const value = (dirMatch[2] || '').trim();

      if (directive === 'title' || directive === 't') {
        title = value;
      } else if (directive === 'subtitle' || directive === 'st' || directive === 'artist' || directive === 'a') {
        artist = value;
      } else if (directive === 'key') {
        key = normalizeAccidentals(value);
      } else if (directive === 'genre') {
        genre = value;
      } else if (directive === 'meta') {
        const metaMatch = /^(\w+)\s+(.+)$/.exec(value);
        if (metaMatch) {
          const mk = metaMatch[1].toLowerCase();
          if (mk === 'artist') artist = metaMatch[2].trim();
          if (mk === 'genre') genre = metaMatch[2].trim();
          if (mk === 'key') key = normalizeAccidentals(metaMatch[2].trim());
        }
      } else if (directive === 'comment' || directive === 'c') {
        if (value) outputLines.push(`[${value}]`);
      } else if (directive === 'start_of_chorus' || directive === 'soc') {
        outputLines.push(value ? `[${value}]` : '[Refrão]');
      } else if (directive === 'start_of_verse' || directive === 'sov') {
        outputLines.push(value ? `[${value}]` : '[Verso]');
      } else if (directive === 'start_of_bridge' || directive === 'sob') {
        outputLines.push(value ? `[${value}]` : '[Ponte]');
      } else if (directive === 'end_of_chorus' || directive === 'eoc' || directive === 'end_of_verse' || directive === 'eov' || directive === 'end_of_bridge' || directive === 'eob') {
        outputLines.push('');
      }
      continue;
    }

    // Linha contendo acordes inline [G]Texto [D/F#]Mais texto
    if (/\[[^\]]+\]/.test(rawLine) && !isSectionLine(rawLine)) {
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
          // Não era acorde, mantém colchetes literais
          lyricLine += match[0];
        }
        lastIndex = tokenRegex.lastIndex;
      }
      lyricLine += rawLine.slice(lastIndex);

      if (foundValidChord) {
        let chordLine = '';
        for (const item of chordPlacements) {
          let targetPos = item.pos;
          if (chordLine.length > targetPos) {
            targetPos = chordLine.length + 1;
          } else if (chordLine.length > 0 && chordLine.length === targetPos) {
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
    genre,
    key: detectedKey,
    content
  };
}

/**
 * Converte texto simples de cifra, extraindo título/artista opcionais do cabeçalho se presentes.
 */
export function parsePlainTextCifra(input) {
  const raw = String(input || '').trim();
  const lines = raw.split(/\r?\n/);
  let title = '';
  let artist = '';
  let key = '';
  let startIdx = 0;

  // Detecta cabeçalhos opcionais "Título: ..." ou "Artista: ..." ou "Tom: ..."
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const l = lines[i].trim();
    const tMatch = /^(?:t[ií]tulo|m[uú]sica)\s*:\s*(.+)$/i.exec(l);
    const aMatch = /^(?:artista|banda|autor)\s*:\s*(.+)$/i.exec(l);
    const kMatch = /^(?:tom|tonalidade|key)\s*:\s*([A-G][#b♯♭]?m?)$/i.exec(l);
    if (tMatch) {
      title = tMatch[1].trim();
      startIdx = i + 1;
    } else if (aMatch) {
      artist = aMatch[1].trim();
      startIdx = i + 1;
    } else if (kMatch) {
      key = normalizeAccidentals(kMatch[1].trim());
      startIdx = i + 1;
    } else if (!l && startIdx === i) {
      startIdx = i + 1;
    } else {
      break;
    }
  }

  const content = lines.slice(startIdx).join('\n').trim() || raw;
  return {
    title,
    artist,
    genre: '',
    key: key || detectKeyFromContent(content),
    content
  };
}

/**
 * Exporta uma música para formato ChordPro (útil para compartilhamento/edição).
 */
export function toChordPro(song) {
  const header = [
    `{title: ${song.title || 'Sem título'}}`,
    song.artist ? `{artist: ${song.artist}}` : '',
    song.genre ? `{meta: genre ${song.genre}}` : '',
    song.key ? `{key: ${song.key}}` : '',
    ''
  ].filter((l, i, arr) => l !== '' || i === arr.length - 1);

  const lines = String(song.content || '').split(/\r?\n/);
  const body = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isSectionLine(line)) {
      const label = line.trim().replace(/^\[|\]$/g, '').replace(/:$/, '');
      body.push(`{comment: ${label}}`);
      continue;
    }

    if (isChordLine(line) && i + 1 < lines.length && !isChordLine(lines[i + 1]) && !isSectionLine(lines[i + 1]) && lines[i + 1].trim() !== '') {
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

  return [...header, ...body].join('\n').trim();
}
