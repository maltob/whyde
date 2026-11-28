import beautify from 'js-beautify';

/**
 * Universal code formatter supporting C++, Java, and Python.
 */
export function formatCode(code: string, filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();

  if (ext === 'py') {
    return formatPython(code);
  } else if (ext === 'js' || ext === 'mjs' || ext === 'cjs' || ext === 'cpp' || ext === 'hpp' || ext === 'h' || ext === 'cc' || ext === 'java' || ext === 'json') {
    const fn = (beautify as any).js || beautify;
    return fn(code, {
      indent_size: 4,
      indent_char: ' ',
      brace_style: 'collapse',
      preserve_newlines: true,
      max_preserve_newlines: 2,
    });
  }

  return code;
}

/**
 * Counts net open bracket delta (() [] {}) on a Python line, ignoring strings and # comments.
 */
function countBracketDelta(line: string): number {
  let delta = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') break;
    if (ch === '(' || ch === '[' || ch === '{') delta++;
    else if (ch === ')' || ch === ']' || ch === '}') delta--;
  }
  return delta;
}

function stripTrailingComment(line: string): string {
  let quote: string | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

/**
 * Structure-aware Python formatter.
 * Preserves top-level statements, class methods, nested functions, and multi-line bracketed expressions,
 * standardizing indentation to 4 spaces.
 */
function formatPython(code: string): string {
  const lines = code.split('\n');
  const result: string[] = [];

  // Step 1: Detect base indentation unit (typically 2 or 4 spaces)
  let detectedUnit = 4;
  for (const line of lines) {
    const match = line.match(/^([ \t]+)/);
    if (match) {
      const len = match[1].replace(/\t/g, '    ').length;
      if (len > 0 && len < detectedUnit) {
        detectedUnit = len;
      }
    }
  }

  // Step 2: Re-align indentation cleanly based on structural scope & bracket depth
  let activeBlockIndent = 0;
  let bracketDepth = 0;
  let bracketBaseIndent = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      result.push('');
      continue;
    }

    const leadMatch = raw.match(/^([ \t]*)/);
    const rawIndentSpaces = leadMatch ? leadMatch[1].replace(/\t/g, '    ').length : 0;

    // Inside a multi-line bracketed expression (e.g. list/dict/call args)
    if (bracketDepth > 0) {
      const startsWithClose = /^[)\]}]/.test(trimmed);
      const level = startsWithClose ? bracketBaseIndent : bracketBaseIndent + 1;
      result.push('    '.repeat(Math.max(0, level)) + trimmed);
      bracketDepth = Math.max(0, bracketDepth + countBracketDelta(trimmed));
      if (bracketDepth === 0 && stripTrailingComment(trimmed).endsWith(':')) {
        activeBlockIndent = bracketBaseIndent + 1;
      }
      continue;
    }

    // Top-level definition anchors only when at column 0
    if (rawIndentSpaces === 0) {
      activeBlockIndent = 0;
      result.push(trimmed);
      const delta = countBracketDelta(trimmed);
      if (delta > 0) {
        bracketBaseIndent = 0;
        bracketDepth = delta;
      } else if (stripTrailingComment(trimmed).endsWith(':')) {
        activeBlockIndent = 1;
      }
      continue;
    }

    let normalizedLevel = Math.round(rawIndentSpaces / (detectedUnit || 4));
    if (normalizedLevel < 1 && activeBlockIndent > 0) {
      normalizedLevel = activeBlockIndent;
    }

    // De-dent continuation keywords (elif, else, except, finally) when aligned at block level
    if (
      /^(elif\b|else:|except\b|finally:)/.test(trimmed) &&
      normalizedLevel > 0 &&
      normalizedLevel === activeBlockIndent
    ) {
      normalizedLevel = Math.max(0, normalizedLevel - 1);
    }

    result.push('    '.repeat(normalizedLevel) + trimmed);

    const delta = countBracketDelta(trimmed);
    if (delta > 0) {
      bracketBaseIndent = normalizedLevel;
      bracketDepth = delta;
    } else if (stripTrailingComment(trimmed).endsWith(':')) {
      activeBlockIndent = normalizedLevel + 1;
    }
  }

  return result.join('\n');
}
