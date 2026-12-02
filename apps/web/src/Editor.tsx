import React, { useState, useRef, useEffect } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-c.js';
import 'prismjs/components/prism-cpp.js';
import 'prismjs/components/prism-java.js';
import 'prismjs/components/prism-python.js';
import 'prismjs/components/prism-javascript.js';
import 'prismjs/components/prism-json.js';
import 'prismjs/themes/prism-tomorrow.css';
import { AlignLeft, Check, Palette, Sparkles, Search, X } from 'lucide-react';
import { formatCode } from './formatter.js';
import { getSuggestions, SuggestionItem } from './codeSuggest.js';

interface EditorProps {
  filePath: string;
  content: string;
  syntaxColoring?: boolean;
  onToggleSyntaxColoring?: (enabled: boolean) => void;
  showColoringButton?: boolean;
  codeSuggest?: boolean;
  onToggleCodeSuggest?: (enabled: boolean) => void;
  showSuggestButton?: boolean;
  allFilePaths?: string[];
  allFiles?: { path: string; content: string }[];
  onRun?: () => void;
  onChange: (newContent: string) => void;
}

function getLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'py':
      return 'python';
    case 'cpp':
    case 'hpp':
    case 'cc':
    case 'h':
      return 'cpp';
    case 'java':
      return 'java';
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'javascript':
      return 'javascript';
    case 'json':
      return 'json';
    default:
      return 'plaintext';
  }
}

export const Editor: React.FC<EditorProps> = ({
  filePath,
  content,
  syntaxColoring = true,
  onToggleSyntaxColoring,
  showColoringButton = true,
  codeSuggest = true,
  onToggleCodeSuggest,
  showSuggestButton = true,
  allFilePaths = [],
  allFiles = [],
  onRun,
  onChange,
}) => {
  const [internalSyntaxColoring, setInternalSyntaxColoring] = useState<boolean>(syntaxColoring);
  const [internalCodeSuggest, setInternalCodeSuggest] = useState<boolean>(codeSuggest);
  const [formattedFeedback, setFormattedFeedback] = useState<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  // Suggestions state
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [suggestionRange, setSuggestionRange] = useState<{ start: number; end: number } | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number } | null>(null);

  // Active-line highlight & Find/Replace state
  const [activeLine, setActiveLine] = useState<number>(0);
  const [scrollTop, setScrollTop] = useState<number>(0);
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const findInputRef = useRef<HTMLInputElement>(null);

  const updateActiveLineFromCursor = (text: string, cursor: number) => {
    const lineIdx = text.slice(0, cursor).split('\n').length - 1;
    setActiveLine(lineIdx);
  };

  useEffect(() => {
    setInternalSyntaxColoring(syntaxColoring);
  }, [syntaxColoring]);

  useEffect(() => {
    setInternalCodeSuggest(codeSuggest);
  }, [codeSuggest]);

  const activeColoring = onToggleSyntaxColoring ? syntaxColoring : internalSyntaxColoring;
  const activeSuggest = onToggleCodeSuggest ? codeSuggest : internalCodeSuggest;

  const toggleColoring = () => {
    const next = !activeColoring;
    setInternalSyntaxColoring(next);
    onToggleSyntaxColoring?.(next);
  };

  const toggleSuggest = () => {
    const next = !activeSuggest;
    setInternalCodeSuggest(next);
    onToggleCodeSuggest?.(next);
    if (!next) {
      setSuggestions([]);
    }
  };

  const updateSuggestions = (text: string, cursor: number) => {
    if (!activeSuggest) {
      setSuggestions([]);
      return;
    }
    const res = getSuggestions(text, cursor, filePath, allFilePaths, allFiles);
    if (res.items.length > 0 && res.prefix.length >= 1) {
      setSuggestions(res.items);
      setSelectedIndex(0);
      setSuggestionRange({ start: res.replaceStart, end: cursor });

      // Compute viewport-relative coordinates accounting for scroll offset and gutter width
      const textBefore = text.slice(0, cursor);
      const lines = textBefore.split('\n');
      const curLineIdx = lines.length - 1;
      const colIdx = lines[curLineIdx].length;

      const lineHeight = 22.4; // 14px * 1.6
      const charWidth = 8.4; // monospace approx
      const scrollTop = textareaRef.current?.scrollTop ?? 0;
      const scrollLeft = textareaRef.current?.scrollLeft ?? 0;
      const maxTop = Math.max(24, (textareaRef.current?.clientHeight ?? 400) - 40);
      const maxLeft = Math.max(48, (textareaRef.current?.clientWidth ?? 540) - 240);
      const top = Math.max(8, Math.min((curLineIdx + 1) * lineHeight + 18 - scrollTop, maxTop));
      const left = Math.max(48, Math.min(48 + colIdx * charWidth + 18 - scrollLeft, maxLeft));
      setDropdownPos({ top, left });
    } else {
      setSuggestions([]);
      setSuggestionRange(null);
    }
  };

  const applySuggestion = (item: SuggestionItem) => {
    if (!suggestionRange || !textareaRef.current) return;
    const cleanInsert = item.insertText.replace(/\$\{\d+:([^}]+)\}/g, '$1').replace(/\$\d+/g, '');
    const before = content.slice(0, suggestionRange.start);
    const after = content.slice(suggestionRange.end);
    const newContent = before + cleanInsert + after;
    onChange(newContent);
    const newCursor = before.length + cleanInsert.length;
    setSuggestions([]);
    setSuggestionRange(null);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.selectionStart = textareaRef.current.selectionEnd = newCursor;
      }
    });
  };

  const lang = getLanguage(filePath);

  const handleScroll = () => {
    if (textareaRef.current) {
      setScrollTop(textareaRef.current.scrollTop);
    }
    if (textareaRef.current && preRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleFormat = () => {
    const formatted = formatCode(content, filePath);
    onChange(formatted);
    setFormattedFeedback(true);
    setTimeout(() => setFormattedFeedback(false), 1500);
  };

  const findNext = (backward = false) => {
    if (!findQuery || !textareaRef.current) return;
    const ta = textareaRef.current;
    const lowerContent = content.toLowerCase();
    const lowerQuery = findQuery.toLowerCase();
    let idx = -1;
    if (backward) {
      const searchFrom = Math.max(0, ta.selectionStart - 1);
      idx = lowerContent.lastIndexOf(lowerQuery, searchFrom);
      if (idx === -1) idx = lowerContent.lastIndexOf(lowerQuery);
    } else {
      idx = lowerContent.indexOf(lowerQuery, ta.selectionEnd);
      if (idx === -1) idx = lowerContent.indexOf(lowerQuery, 0);
    }
    if (idx !== -1) {
      ta.focus();
      ta.setSelectionRange(idx, idx + findQuery.length);
      updateActiveLineFromCursor(content, idx);
    }
  };

  const replaceCurrent = () => {
    if (!findQuery || !textareaRef.current) return;
    const ta = textareaRef.current;
    const selected = content.slice(ta.selectionStart, ta.selectionEnd);
    if (selected.toLowerCase() === findQuery.toLowerCase()) {
      const start = ta.selectionStart;
      const updated = content.slice(0, start) + replaceQuery + content.slice(ta.selectionEnd);
      onChange(updated);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start, start + replaceQuery.length);
      });
    } else {
      findNext(false);
    }
  };

  const replaceAll = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = content.replace(new RegExp(escaped, 'gi'), replaceQuery);
    onChange(updated);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Find & Replace shortcut: Ctrl+F / Cmd+F
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen(true);
      requestAnimationFrame(() => findInputRef.current?.focus());
      return;
    }

    // Run shortcut: Ctrl+Enter / Cmd+Enter
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      setSuggestions([]);
      onRun?.();
      return;
    }

    // Toggle line comment shortcut: Ctrl+/ / Cmd+/
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const prefix = lang === 'python' ? '#' : '//';
      const lineStart = content.lastIndexOf('\n', start - 1) + 1;
      let lineEnd = content.indexOf('\n', end);
      if (lineEnd === -1) lineEnd = content.length;

      const selectedLines = content.substring(lineStart, lineEnd).split('\n');
      const allCommented = selectedLines.every((l) => l.trim() === '' || l.trimStart().startsWith(prefix));
      const toggled = selectedLines.map((l) => {
        if (l.trim() === '') return l;
        if (allCommented) {
          return l.replace(new RegExp(`^(\\s*)${prefix === '#' ? '#' : '\\/\\/'} ?`), '$1');
        }
        return l.replace(/^(\s*)/, `$1${prefix} `);
      });
      const updated = content.substring(0, lineStart) + toggled.join('\n') + content.substring(lineEnd);
      onChange(updated);
      requestAnimationFrame(() => {
        target.selectionStart = lineStart;
        target.selectionEnd = lineStart + toggled.join('\n').length;
      });
      return;
    }

    // Autocomplete popup keyboard navigation
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySuggestion(suggestions[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestions([]);
        return;
      }
    }

    // Tab key: indent or outdent (Shift+Tab) supporting single and multi-line selections
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;

      // Check if multi-line selection or single cursor on a line with selection
      const isMultiLine = content.slice(start, end).includes('\n');

      if (!isMultiLine && !e.shiftKey) {
        // Single cursor or inline selection: insert 4 spaces
        const updated = content.substring(0, start) + '    ' + content.substring(end);
        onChange(updated);
        requestAnimationFrame(() => {
          target.selectionStart = target.selectionEnd = start + 4;
        });
        return;
      }

      // Multi-line selection or Shift+Tab outdent on current line
      // Find the start of the first line
      const lineStart = content.lastIndexOf('\n', start - 1) + 1;
      // Find the end of the last line
      let lineEnd = content.indexOf('\n', end);
      if (lineEnd === -1) {
        lineEnd = content.length;
      }

      const selectedLinesText = content.substring(lineStart, lineEnd);
      const lines = selectedLinesText.split('\n');

      let newStart = start;
      let newEnd = end;

      if (!e.shiftKey) {
        // Indent: add 4 spaces to each selected line
        const indentedLines = lines.map((line, idx) => {
          if (idx === 0) newStart += 4;
          newEnd += 4;
          return '    ' + line;
        });
        const updated =
          content.substring(0, lineStart) + indentedLines.join('\n') + content.substring(lineEnd);
        onChange(updated);
        requestAnimationFrame(() => {
          target.selectionStart = newStart;
          target.selectionEnd = newEnd;
        });
      } else {
        // Outdent (Shift+Tab): remove up to 4 leading spaces (or 1 tab) from each line
        const outdentedLines = lines.map((line, idx) => {
          const match = line.match(/^( {1,4}|\t)/);
          if (match) {
            const removed = match[0].length;
            if (idx === 0) {
              newStart = Math.max(lineStart, newStart - removed);
            }
            newEnd = Math.max(lineStart, newEnd - removed);
            return line.substring(removed);
          }
          return line;
        });
        const updated =
          content.substring(0, lineStart) + outdentedLines.join('\n') + content.substring(lineEnd);
        onChange(updated);
        requestAnimationFrame(() => {
          target.selectionStart = newStart;
          target.selectionEnd = newEnd;
        });
      }
      return;
    }

    // Auto-close brackets and quotes: (, [, {, ", '
    const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
    const closingChars = new Set([')', ']', '}', '"', "'"]);
    const ta = e.currentTarget;
    const selStart = ta.selectionStart;
    const selEnd = ta.selectionEnd;

    if (e.key === 'Backspace' && selStart === selEnd && selStart > 0) {
      const prevChar = content[selStart - 1];
      const nextChar = content[selStart];
      if (pairs[prevChar] && pairs[prevChar] === nextChar) {
        e.preventDefault();
        const updated = content.slice(0, selStart - 1) + content.slice(selStart + 1);
        onChange(updated);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = selStart - 1;
        });
        return;
      }
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (closingChars.has(e.key) && selStart === selEnd && content[selStart] === e.key) {
        e.preventDefault();
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = selStart + 1;
        });
        return;
      }
      if (pairs[e.key]) {
        e.preventDefault();
        const close = pairs[e.key];
        const selectedText = content.slice(selStart, selEnd);
        const updated = content.slice(0, selStart) + e.key + selectedText + close + content.slice(selEnd);
        onChange(updated);
        requestAnimationFrame(() => {
          if (selectedText.length > 0) {
            ta.selectionStart = selStart + 1;
            ta.selectionEnd = selEnd + 1;
          } else {
            ta.selectionStart = ta.selectionEnd = selStart + 1;
          }
        });
        return;
      }
    }
  };

  const highlightedHtml = React.useMemo(() => {
    if (!activeColoring || lang === 'plaintext') {
      return '';
    }
    const grammar = Prism.languages[lang];
    if (!grammar) return '';
    try {
      return Prism.highlight(content + '\n', grammar, lang);
    } catch {
      return '';
    }
  }, [content, lang, activeColoring]);

  return (
    <main
      role="region"
      aria-label={`Code Editor: ${filePath}`}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#090d16',
        overflow: 'hidden',
      }}
    >
      {/* Editor Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#090d16',
          borderBottom: '1px solid #1e293b',
          padding: '5px 12px',
        }}
      >
        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
          Ctrl+Enter to Run · Ctrl+/ to Comment
        </span>

        {/* Toolbar: Suggestion Toggle, Color Coding Toggle & Code Formatter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {showSuggestButton && (
            <button
              title="Toggle Code Suggestions"
              onClick={toggleSuggest}
              style={{
                background: activeSuggest ? '#1e293b' : 'transparent',
                border: '1px solid #334155',
                color: activeSuggest ? '#38bdf8' : '#64748b',
                cursor: 'pointer',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Sparkles size={13} />
              <span>Suggest: {activeSuggest ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {showColoringButton && (
            <button
              title="Toggle Syntax Highlighting"
              onClick={toggleColoring}
              style={{
                background: activeColoring ? '#1e293b' : 'transparent',
                border: '1px solid #334155',
                color: activeColoring ? '#38bdf8' : '#64748b',
                cursor: 'pointer',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Palette size={13} />
              <span>Highlighting: {activeColoring ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            title="Find & Replace (Ctrl+F)"
            onClick={() => {
              setFindOpen((p) => !p);
              requestAnimationFrame(() => findInputRef.current?.focus());
            }}
            style={{
              background: findOpen ? '#1e293b' : 'transparent',
              border: '1px solid #334155',
              color: findOpen ? '#38bdf8' : '#94a3b8',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Search size={13} />
            <span>Find</span>
          </button>

          <button
            title="Format Code"
            onClick={handleFormat}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: formattedFeedback ? '#4ade80' : '#e2e8f0',
              cursor: 'pointer',
              padding: '4px 10px',
              borderRadius: '4px',
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            {formattedFeedback ? <Check size={13} /> : <AlignLeft size={13} />}
            <span>{formattedFeedback ? 'Formatted!' : 'Format Code'}</span>
          </button>
        </div>
      </div>

      {/* Find & Replace Bar */}
      {findOpen && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            backgroundColor: '#0f172a',
            borderBottom: '1px solid #334155',
            fontSize: '0.78rem',
            flexWrap: 'wrap',
          }}
        >
          <input
            ref={findInputRef}
            type="text"
            placeholder="Find..."
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                findNext(e.shiftKey);
              } else if (e.key === 'Escape') {
                setFindOpen(false);
                textareaRef.current?.focus();
              }
            }}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '4px',
              color: '#f8fafc',
              padding: '3px 8px',
              fontSize: '0.78rem',
              outline: 'none',
              width: '160px',
            }}
          />
          <input
            type="text"
            placeholder="Replace..."
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setFindOpen(false);
                textareaRef.current?.focus();
              }
            }}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '4px',
              color: '#f8fafc',
              padding: '3px 8px',
              fontSize: '0.78rem',
              outline: 'none',
              width: '160px',
            }}
          />
          <button
            type="button"
            onClick={() => findNext(true)}
            style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#cbd5e1', borderRadius: '4px', padding: '3px 8px', cursor: 'pointer', fontSize: '0.75rem' }}
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => findNext(false)}
            style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#cbd5e1', borderRadius: '4px', padding: '3px 8px', cursor: 'pointer', fontSize: '0.75rem' }}
          >
            Next
          </button>
          <button
            type="button"
            onClick={replaceCurrent}
            style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#cbd5e1', borderRadius: '4px', padding: '3px 8px', cursor: 'pointer', fontSize: '0.75rem' }}
          >
            Replace
          </button>
          <button
            type="button"
            onClick={replaceAll}
            style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#cbd5e1', borderRadius: '4px', padding: '3px 8px', cursor: 'pointer', fontSize: '0.75rem' }}
          >
            All
          </button>
          <button
            type="button"
            aria-label="Close Find"
            onClick={() => {
              setFindOpen(false);
              textareaRef.current?.focus();
            }}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px', marginLeft: 'auto' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Editor Container with Line Numbers & Overlay Highlighting */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          overflow: 'hidden',
          backgroundColor: '#090d16',
          display: 'flex',
        }}
      >
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          style={{
            width: '48px',
            flexShrink: 0,
            padding: '16px 8px 16px 0',
            backgroundColor: '#090d16',
            borderRight: '1px solid #1e293b',
            color: '#475569',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '14px',
            lineHeight: '1.6',
            textAlign: 'right',
            userSelect: 'none',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {content.split('\n').map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        {/* Code Area */}
        <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
          {/* Active Line Highlight */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: `${16 + activeLine * 22.4 - scrollTop}px`,
              left: 0,
              right: 0,
              height: '22.4px',
              backgroundColor: 'rgba(56, 189, 248, 0.06)',
              pointerEvents: 'none',
            }}
          />

          {/* Syntax Highlighting Underlay */}
          {activeColoring && lang !== 'plaintext' && (
            <pre
              ref={preRef}
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                margin: 0,
                padding: '16px',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '14px',
                lineHeight: '1.6',
                whiteSpace: 'pre',
                overflow: 'hidden',
                pointerEvents: 'none',
                backgroundColor: 'transparent',
                boxSizing: 'border-box',
              }}
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
          )}

          {/* Input Textarea Overlay */}
          <textarea
            ref={textareaRef}
            aria-label="Source Code"
            aria-autocomplete={activeSuggest ? 'list' : 'none'}
            aria-expanded={suggestions.length > 0}
            value={content}
            onChange={(e) => {
              onChange(e.target.value);
              const cursor = e.target.selectionStart;
              updateActiveLineFromCursor(e.target.value, cursor);
              updateSuggestions(e.target.value, cursor);
            }}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => {
              const cursor = (e.target as HTMLTextAreaElement).selectionStart;
              updateActiveLineFromCursor(content, cursor);
            }}
            onClick={(e) => {
              const cursor = (e.target as HTMLTextAreaElement).selectionStart;
              updateActiveLineFromCursor(content, cursor);
              updateSuggestions(content, cursor);
            }}
            onScroll={handleScroll}
            spellCheck={false}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              backgroundColor: activeColoring && lang !== 'plaintext' ? 'transparent' : '#090d16',
              color: activeColoring && lang !== 'plaintext' ? 'transparent' : '#f8fafc',
              caretColor: '#38bdf8',
              border: 'none',
              padding: '16px',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '14px',
              lineHeight: '1.6',
              outline: 'none',
              resize: 'none',
              whiteSpace: 'pre',
              overflowWrap: 'normal',
              overflow: 'auto',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Code Suggestions Popup */}
        {suggestions.length > 0 && dropdownPos && (
          <div
            role="listbox"
            aria-label="Code Suggestions"
            style={{
              position: 'absolute',
              top: `${dropdownPos.top}px`,
              left: `${dropdownPos.left}px`,
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              borderRadius: '6px',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
              zIndex: 50,
              maxWidth: '380px',
              minWidth: '220px',
              maxHeight: '260px',
              overflowY: 'auto',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '12px',
            }}
          >
            {suggestions.map((item, idx) => (
              <div
                key={item.label + idx}
                role="option"
                aria-selected={idx === selectedIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applySuggestion(item);
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                style={{
                  padding: '6px 10px',
                  cursor: 'pointer',
                  backgroundColor: idx === selectedIndex ? '#0284c7' : 'transparent',
                  color: idx === selectedIndex ? '#ffffff' : '#e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid #3341551a',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      padding: '1px 4px',
                      borderRadius: '3px',
                      backgroundColor: idx === selectedIndex ? '#0369a1' : '#0f172a',
                      color:
                        item.kind === 'file'
                          ? '#f59e0b'
                          : item.kind === 'function'
                          ? '#38bdf8'
                          : item.kind === 'class'
                          ? '#a855f7'
                          : item.kind === 'module'
                          ? '#ec4899'
                          : '#10b981',
                      fontWeight: 600,
                    }}
                  >
                    {item.kind.slice(0, 3).toUpperCase()}
                  </span>
                  <span style={{ fontWeight: 500 }}>{item.label}</span>
                </div>
                {item.detail && (
                  <span
                    style={{
                      fontSize: '11px',
                      opacity: idx === selectedIndex ? 0.9 : 0.6,
                      marginLeft: '12px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.detail}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};
