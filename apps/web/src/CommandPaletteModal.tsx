import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Command, X } from 'lucide-react';

export interface PaletteCommand {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  commands,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    const tokens = q.split(/\s+/).filter(Boolean);
    return commands.filter((cmd) => {
      const hay = `${cmd.category} ${cmd.label} ${cmd.keywords || ''}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const executeCommand = (cmd: PaletteCommand) => {
    onClose();
    cmd.action();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="command-palette-title"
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
          maxWidth: '560px',
          width: '92%',
          maxHeight: '68vh',
          display: 'flex',
          flexDirection: 'column',
          color: 'var(--text-primary, #f8fafc)',
          boxShadow: '0 20px 35px -5px rgba(0, 0, 0, 0.6)',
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
          <Command size={16} color="var(--accent, #38bdf8)" />
          <h2 id="command-palette-title" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
            Command Palette
          </h2>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                executeCommand(filtered[selectedIndex]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Type a command or filename..."
            aria-label="Type a command or filename"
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
            aria-label="Close command palette"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted, #94a3b8)', cursor: 'pointer', padding: '2px' }}
          >
            <X size={16} />
          </button>
        </div>

        <div role="listbox" aria-label="Available commands" style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: '0.84rem' }}>
              No matching commands found.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeCommand(cmd)}
                  style={{
                    width: '100%',
                    border: 'none',
                    backgroundColor: active ? 'var(--accent-bg, #0284c7)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-primary, #e2e8f0)',
                    padding: '8px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    fontSize: '0.83rem',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        padding: '1px 6px',
                        borderRadius: '3px',
                        backgroundColor: active ? 'rgba(255,255,255,0.2)' : 'var(--bg-elevated, #1e293b)',
                        color: active ? '#ffffff' : 'var(--text-muted, #94a3b8)',
                        flexShrink: 0,
                      }}
                    >
                      {cmd.category}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {cmd.label}
                    </span>
                  </div>
                  {cmd.shortcut && (
                    <kbd
                      style={{
                        fontSize: '0.7rem',
                        padding: '1px 6px',
                        borderRadius: '3px',
                        border: active ? '1px solid rgba(255,255,255,0.35)' : '1px solid var(--border-strong, #475569)',
                        backgroundColor: active ? 'rgba(0,0,0,0.2)' : 'var(--bg-editor, #090d16)',
                        color: active ? '#ffffff' : 'var(--text-muted, #94a3b8)',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        flexShrink: 0,
                      }}
                    >
                      {cmd.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
