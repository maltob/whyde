/**
 * Parses URL hash parameters (e.g. #lang=cpp&blank=true&hideNewProject=true&highlight=off&file=src/main.cpp)
 */
export type ThemeMode = 'dark' | 'light' | 'high-contrast';

export interface UrlHashOptions {
  lang?: 'python' | 'cpp' | 'java' | 'javascript';
  blank?: boolean;
  highlight?: boolean;
  file?: string;
  hideNewProject?: boolean;
  codeSuggest?: boolean;
  theme?: ThemeMode;
}

export function parseHashString(hash: string): UrlHashOptions {
  if (!hash) return {};

  const clean = hash.replace(/^#\/?/, '');
  const params = new URLSearchParams(clean);
  const result: UrlHashOptions = {};

  const lang = params.get('lang') || params.get('project');
  if (lang === 'python' || lang === 'py') {
    result.lang = 'python';
  } else if (lang === 'cpp' || lang === 'c++') {
    result.lang = 'cpp';
  } else if (lang === 'java') {
    result.lang = 'java';
  } else if (lang === 'javascript' || lang === 'js') {
    result.lang = 'javascript';
  }

  const blank = params.get('blank') || params.get('empty');
  if (blank !== null) {
    result.blank = blank !== 'false' && blank !== '0' && blank !== 'no';
  }

  const hideNew = params.get('hideNewProject') || params.get('hideNew') || params.get('locked');
  if (hideNew !== null) {
    result.hideNewProject = hideNew !== 'false' && hideNew !== '0' && hideNew !== 'no';
  }

  const highlight = params.get('highlight') || params.get('color');
  if (highlight !== null) {
    result.highlight = highlight !== 'off' && highlight !== 'false' && highlight !== '0';
  }

  const codeSuggest = params.get('codeSuggest') || params.get('suggest');
  if (codeSuggest !== null) {
    result.codeSuggest = codeSuggest !== '0' && codeSuggest !== 'false' && codeSuggest !== 'off';
  }

  const file = params.get('file');
  if (file) {
    result.file = file;
  }

  const theme = params.get('theme');
  if (theme === 'dark' || theme === 'light' || theme === 'high-contrast' || theme === 'hc') {
    result.theme = theme === 'hc' ? 'high-contrast' : theme;
  }

  return result;
}

export function parseUrlHash(): UrlHashOptions {
  if (typeof window === 'undefined' || !window.location.hash) {
    return {};
  }
  return parseHashString(window.location.hash);
}

/**
 * Updates URL hash with given options without triggering page reload
 */
export function setUrlHash(options: UrlHashOptions): void {
  if (typeof window === 'undefined') return;

  const params = new URLSearchParams();
  if (options.lang) params.set('lang', options.lang);
  if (options.blank) params.set('blank', 'true');
  if (options.hideNewProject) params.set('hideNewProject', 'true');
  if (options.highlight !== undefined) params.set('highlight', options.highlight ? 'on' : 'off');
  if (options.codeSuggest !== undefined) params.set('codeSuggest', options.codeSuggest ? '1' : '0');
  if (options.file) params.set('file', options.file);
  if (options.theme && options.theme !== 'dark') params.set('theme', options.theme);

  const hash = params.toString();
  window.history.replaceState(null, '', hash ? `#${hash}` : window.location.pathname);
}
