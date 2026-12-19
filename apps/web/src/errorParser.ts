import { LanguageId } from '@ide/project-model';

export interface EditorDiagnostic {
  file?: string;
  line: number; // 1-based line number
  column?: number;
  message: string;
  hint?: string;
  severity: 'error' | 'warning';
}

/**
 * Generates a plain-language, student-friendly hint for common compiler/runtime errors
 * across Python, C++, Java, and JavaScript (inspired by CodeHS / EdStem / Replit UX).
 */
export function getStudentFriendlyHint(message: string, language: LanguageId): string | undefined {
  const lower = message.toLowerCase();

  if (language === 'python') {
    if (lower.includes('syntaxerror') && lower.includes('expected \':\'')) {
      return 'Python blocks (if, for, while, def, class) must end with a colon (:).';
    }
    if (lower.includes('indentationerror') || lower.includes('unexpected indent')) {
      return 'Check your leading spaces. Every line in the same block must use consistent indentation (4 spaces).';
    }
    if (lower.includes('nameerror')) {
      const m = message.match(/name '([^']+)' is not defined/i);
      return m
        ? `"${m[1]}" has not been defined yet. Check for typos or make sure it is assigned before use.`
        : 'A variable or function name is used before it was defined. Check spelling and capitalization.';
    }
    if (lower.includes('zerodivisionerror')) {
      return 'Your program tried to divide by zero. Check the denominator before dividing.';
    }
    if (lower.includes('indexerror')) {
      return 'You tried to access a list index that is past the end (remember Python lists start at index 0).';
    }
    if (lower.includes('typeerror') && lower.includes('concatenate str')) {
      return 'You cannot add a number directly to a string. Wrap numbers in str(...) or use an f-string.';
    }
    if (lower.includes('keyerror')) {
      return 'That key does not exist in the dictionary. Consider using dict.get(key, default).';
    }
    if (lower.includes('modulenotfounderror')) {
      return 'The imported library is not available in this browser environment, or the module name has a typo.';
    }
  }

  if (language === 'cpp') {
    if (lower.includes("expected ';'") || lower.includes('expected `;`')) {
      return 'A semicolon (;) is missing at the end of this statement or the line right above it.';
    }
    if (lower.includes('use of undeclared identifier')) {
      const m = message.match(/undeclared identifier '([^']+)'/i);
      return m
        ? `"${m[1]}" is not declared. Check spelling, declare its type, or add the missing #include header.`
        : 'An identifier is used without being declared. Check variable spelling and #include headers.';
    }
    if (lower.includes('no matching function') || lower.includes('no viable conversion')) {
      return 'The argument types passed to this function do not match what it expects.';
    }
    if (lower.includes("expected '}'")) {
      return 'A closing curly brace (}) appears to be missing.';
    }
  }

  if (language === 'java') {
    if (lower.includes('syntax error') || lower.includes("';' expected") || lower.includes('semicolon')) {
      return 'Check for a missing semicolon (;), mismatched parentheses, or unclosed curly braces ({}).';
    }
    if (lower.includes('nullpointerexception')) {
      return 'You tried to call a method or access a field on an object that is null.';
    }
    if (lower.includes('arrayindexoutofbounds') || lower.includes('index out of bounds')) {
      return 'Array indices go from 0 to array.length - 1. Check your loop bounds.';
    }
    if (lower.includes('arithmeticexception') || lower.includes('/ by zero')) {
      return 'Integer division by zero occurred. Verify the divisor is not 0.';
    }
  }

  if (language === 'javascript') {
    if (lower.includes('referenceerror')) {
      const m = message.match(/(\w+) is not defined/i);
      return m
        ? `"${m[1]}" is not defined. Declare it with let or const, or check for typos.`
        : 'A variable or function was referenced before being declared.';
    }
    if (lower.includes('syntaxerror')) {
      return 'Check for missing brackets (), {}, quotes, or commas near this line.';
    }
    if (lower.includes('typeerror') && lower.includes('not a function')) {
      return 'You tried to call something as a function that is not callable. Check the method name and object type.';
    }
    if (lower.includes('cannot read properties of undefined') || lower.includes('cannot read properties of null')) {
      return 'You tried to access a property on an undefined or null value. Check that the object exists first.';
    }
  }

  return undefined;
}

/**
 * Parses stderr output from Python, C++, Java, or JavaScript runs into structured
 * editor diagnostics (file, 1-based line number, error message, and optional student hint).
 */
export function parseDiagnosticsFromStderr(
  stderrText: string,
  language: LanguageId,
  projectFiles: string[]
): EditorDiagnostic[] {
  if (!stderrText || !stderrText.trim()) return [];
  const diagnostics: EditorDiagnostic[] = [];
  const seen = new Set<string>();

  const normalizeFile = (rawFile?: string): string | undefined => {
    if (!rawFile) return undefined;
    const cleaned = rawFile.replace(/^\/+/, '').replace(/^\.\//, '');
    const exact = projectFiles.find((p) => p === cleaned);
    if (exact) return exact;
    const suffix = projectFiles.find((p) => p.endsWith('/' + cleaned) || cleaned.endsWith('/' + p));
    if (suffix) return suffix;
    const base = cleaned.split('/').pop();
    if (base) {
      const byBase = projectFiles.find((p) => p.split('/').pop() === base);
      if (byBase) return byBase;
    }
    return undefined;
  };

  const pushDiag = (file: string | undefined, line: number, message: string, column?: number) => {
    if (!Number.isFinite(line) || line < 1) return;
    const key = `${file || ''}:${line}:${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    diagnostics.push({
      file,
      line,
      column,
      message: message.trim(),
      hint: getStudentFriendlyHint(message, language),
      severity: 'error',
    });
  };

  const lines = stderrText.split(/\r?\n/);

  if (language === 'python') {
    // Python tracebacks:
    //   File "/src/main.py", line 12, in main
    //     ...
    // NameError: name 'x' is not defined
    let lastFile: string | undefined;
    let lastLine: number | undefined;
    const errorLineRe = /^\s*File\s+"([^"]+)",\s+line\s+(\d+)/;
    const excRe = /^([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception|Warning)):\s*(.+)$/;

    for (const l of lines) {
      const fileMatch = l.match(errorLineRe);
      if (fileMatch) {
        const matchedFile = normalizeFile(fileMatch[1]);
        // Prefer user project files over internal <exec> or stdlib frames
        if (matchedFile || fileMatch[1] === '<exec>' || fileMatch[1] === '<string>') {
          lastFile = matchedFile;
          lastLine = parseInt(fileMatch[2], 10);
        }
        continue;
      }
      const excMatch = l.match(excRe);
      if (excMatch && lastLine !== undefined) {
        pushDiag(lastFile, lastLine, `${excMatch[1]}: ${excMatch[2]}`);
      }
    }
    // Fallback if traceback had File/line but non-standard final message
    if (diagnostics.length === 0 && lastLine !== undefined) {
      const nonEmpty = lines.map((x) => x.trim()).filter(Boolean);
      const summary = nonEmpty[nonEmpty.length - 1] || 'Python runtime error';
      pushDiag(lastFile, lastLine, summary);
    }
  } else if (language === 'cpp') {
    // Clang format: src/main.cpp:14:9: error: expected ';' after expression
    const clangRe = /^([^:\s]+):(\d+):(\d+):\s*(?:fatal\s+)?(error|warning):\s*(.+)$/;
    for (const l of lines) {
      const m = l.match(clangRe);
      if (m && m[4] === 'error') {
        pushDiag(normalizeFile(m[1]), parseInt(m[2], 10), m[5], parseInt(m[3], 10));
      }
    }
  } else if (language === 'java') {
    // Format 1: Java Syntax Error in src/demo/Main.java: ... line 5, column 12 ...
    // Format 2: src/demo/Main.java:5: error: ...
    // Format 3: at Main.main(Main.java:12)
    for (const l of lines) {
      const syntaxMatch = l.match(/Java Syntax Error in ([^:]+):\s*(.+)/i);
      if (syntaxMatch) {
        const file = normalizeFile(syntaxMatch[1].trim());
        const msg = syntaxMatch[2].trim();
        const lineMatch = msg.match(/line\s+(\d+)/i);
        const colMatch = msg.match(/col(?:umn)?\s+(\d+)/i);
        if (lineMatch) {
          pushDiag(file, parseInt(lineMatch[1], 10), msg, colMatch ? parseInt(colMatch[1], 10) : undefined);
          continue;
        }
      }
      const javacMatch = l.match(/^([^:\s]+\.java):(\d+):(?:\d+:)?\s*(?:error:\s*)?(.+)$/i);
      if (javacMatch) {
        pushDiag(normalizeFile(javacMatch[1]), parseInt(javacMatch[2], 10), javacMatch[3]);
        continue;
      }
      const stackMatch = l.match(/\(([^():]+\.java):(\d+)\)/);
      if (stackMatch) {
        const summary = lines.find((x) => /Exception|Error/.test(x))?.trim() || 'Java Runtime Error';
        pushDiag(normalizeFile(stackMatch[1]), parseInt(stackMatch[2], 10), summary);
      }
    }
  } else if (language === 'javascript') {
    // Format: Error: ... or ReferenceError: x is not defined
    // Stack lines like `<anonymous>:5:10` (note: Function constructor adds 2 wrapper lines in V8)
    const firstErr =
      lines.find((l) => /^(?:Error|TypeError|ReferenceError|SyntaxError|RangeError|AssertionError)/.test(l.trim())) ||
      lines.find((l) => l.trim().length > 0);
    for (const l of lines) {
      const anonMatch = l.match(/<anonymous>:(\d+):(\d+)/);
      if (anonMatch && firstErr) {
        const rawLine = parseInt(anonMatch[1], 10);
        // V8 `new Function(...)` wraps code with 2 leading lines
        const adjusted = Math.max(1, rawLine - 2);
        pushDiag(undefined, adjusted, firstErr.trim(), parseInt(anonMatch[2], 10));
        break;
      }
      const explicitLine = l.match(/line\s+(\d+)/i);
      if (explicitLine && firstErr) {
        pushDiag(undefined, parseInt(explicitLine[1], 10), firstErr.trim());
        break;
      }
    }
  }

  return diagnostics;
}
