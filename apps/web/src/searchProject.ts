export interface FileSearchMatch {
  filePath: string;
  line: number; // 1-based
  column: number; // 1-based
  lineText: string;
  matchStart: number; // 0-based index within lineText
  matchLength: number;
}

export interface FileSearchGroup {
  filePath: string;
  matches: FileSearchMatch[];
}

export interface ProjectSearchOptions {
  caseSensitive?: boolean;
  useRegex?: boolean;
  maxMatches?: number;
}

/**
 * Searches across all files in a WhyDE project (VS Code / StackBlitz Ctrl+Shift+F style).
 * Returns grouped matches by file path with 1-based line & column numbers.
 */
export function searchProjectFiles(
  files: { path: string; content: string }[],
  query: string,
  options: ProjectSearchOptions = {}
): { groups: FileSearchGroup[]; totalMatches: number; error?: string } {
  const trimmed = query;
  if (!trimmed) {
    return { groups: [], totalMatches: 0 };
  }

  const { caseSensitive = false, useRegex = false, maxMatches = 250 } = options;
  let regex: RegExp;

  try {
    const pattern = useRegex ? trimmed : trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    regex = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
  } catch (err: any) {
    return { groups: [], totalMatches: 0, error: err?.message || 'Invalid regular expression' };
  }

  const groups: FileSearchGroup[] = [];
  let totalMatches = 0;

  for (const file of files) {
    if (totalMatches >= maxMatches) break;
    const lines = file.content.split(/\r?\n/);
    const fileMatches: FileSearchMatch[] = [];

    for (let i = 0; i < lines.length; i++) {
      if (totalMatches >= maxMatches) break;
      const lineText = lines[i];
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = regex.exec(lineText)) !== null) {
        if (match[0].length === 0) {
          regex.lastIndex++;
          if (regex.lastIndex > lineText.length) break;
          continue;
        }
        fileMatches.push({
          filePath: file.path,
          line: i + 1,
          column: match.index + 1,
          lineText,
          matchStart: match.index,
          matchLength: match[0].length,
        });
        totalMatches++;
        if (totalMatches >= maxMatches) break;
      }
    }

    if (fileMatches.length > 0) {
      groups.push({ filePath: file.path, matches: fileMatches });
    }
  }

  return { groups, totalMatches };
}
