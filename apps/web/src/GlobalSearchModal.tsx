import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X, FileCode } from 'lucide-react';
import { searchProjectFiles } from './searchProject.js';

interface GlobalSearchModalProps {
  isOpen: boolean;
  files: { path: string; content: string }[];
  onSelectMatch: (filePath: string, line: number) => void;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  files,
  onSelectMatch,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const results = useMemo(
    () => searchProjectFiles(files, query, { caseSensitive, useRegex }),
    [files, query, caseSensitive, useRegex]
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '10vh',
        zIndex: 99999,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-surface, #0f172a)',
          border: '1px solid var(--border-strong, #334155)',
          borderRadius: '8px',
          maxWidth: '640px',
          width: '92%',
          maxHeight: '72vh',
          display: 'flex',
          flexDirection: 'column',
          color: 'var(--text-primary, #f8fafc)',
          boxShadow: '0 20px 35px -5px rgba(0, 0, 0, 0.55)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle, #1e293b)',
          }}
        >
          <Search size={16} color="var(--accent, #38bdf8)" />
          <h2 id="global-search-title" className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
            Search Across Project Files
          </h2>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all project files..."
            aria-label="Search across all project files"
            style={{
              flex: 1,
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--text-primary, #f8fafc)',
              fontSize: '0.9rem',
              outline: 'none',
            }}
          />
          <button
            type="button"
            title="Match Case"
            aria-pressed={caseSensitive}
            onClick={() => setCaseSensitive((v) => !v)}
            style={{
              backgroundColor: caseSensitive ? 'var(--accent-bg, #0284c7)' : 'var(--bg-elevated, #1e293b)',
              color: caseSensitive ? '#ffffff' : 'var(--text-muted, #94a3b8)',
              border: '1px solid var(--border-strong, #334155)',
              borderRadius: '4px',
              padding: '2px 7px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Aa
          </button>
          <button
            type="button"
            title="Use Regular Expression"
            aria-pressed={useRegex}
            onClick={() => setUseRegex((v) => !v)}
            style={{
              backgroundColor: useRegex ? 'var(--accent-bg, #0284c7)' : 'var(--bg-elevated, #1e293b)',
              color: useRegex ? '#ffffff' : 'var(--text-muted, #94a3b8)',
              border: '1px solid var(--border-strong, #334155)',
              borderRadius: '4px',
              padding: '2px 7px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'monospace',
            }}
          >
            .*
          </button>
          <button
            type="button"
            aria-label="Close global search"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted, #94a3b8)', cursor: 'pointer', padding: '2px' }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            padding: '5px 14px',
            fontSize: '0.73rem',
            color: 'var(--text-muted, #94a3b8)',
            borderBottom: '1px solid var(--border-subtle, #1e293b)',
            backgroundColor: 'var(--bg-editor, #090d16)',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>
            {results.error
              ? `Regex error: ${results.error}`
              : query
                ? `${results.totalMatches} ${results.totalMatches === 1 ? 'result' : 'results'} in ${results.groups.length} ${results.groups.length === 1 ? 'file' : 'files'}`
                : `Searching across ${files.length} workspace ${files.length === 1 ? 'file' : 'files'}`}
          </span>
          <span>Click any match to jump</span>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {query && results.groups.length === 0 && !results.error && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: '0.84rem' }}>
              No matches found for &ldquo;{query}&rdquo;.
            </div>
          )}

          {results.groups.map((group) => (
            <div key={group.filePath} style={{ marginBottom: '8px' }}>
              <div
                style={{
                  padding: '4px 14px',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  color: 'var(--accent, #38bdf8)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: 'var(--bg-editor, #090d16)',
                }}
              >
                <FileCode size={13} />
                <span>{group.filePath}</span>
                <span style={{ color: 'var(--text-muted, #64748b)', fontWeight: 400 }}>
                  ({group.matches.length})
                </span>
              </div>
              {group.matches.map((m, idx) => {
                const before = m.lineText.slice(0, m.matchStart);
                const matched = m.lineText.slice(m.matchStart, m.matchStart + m.matchLength);
                const after = m.lineText.slice(m.matchStart + m.matchLength);
                return (
                  <button
                    key={`${group.filePath}:${m.line}:${m.column}:${idx}`}
                    type="button"
                    onClick={() => {
                      onSelectMatch(group.filePath, m.line);
                      onClose();
                    }}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      padding: '5px 14px 5px 28px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '10px',
                      fontSize: '0.79rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      color: 'var(--text-secondary, #cbd5e1)',
                    }}
                  >
                    <span style={{ color: 'var(--text-muted, #64748b)', minWidth: '34px', textAlign: 'right', flexShrink: 0 }}>
                      :{m.line}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {before.trimStart()}
                      <mark
                        style={{
                          backgroundColor: 'rgba(250, 204, 21, 0.35)',
                          color: 'var(--text-primary, #ffffff)',
                          borderRadius: '2px',
                          padding: '0 1px',
                        }}
                      >
                        {matched}
                      </mark>
                      {after}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
