import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: { keys: string[]; description: string; category: string }[] = [
  { category: 'Workspace', keys: ['Ctrl / Cmd', 'Shift', 'P'], description: 'Open Command Palette (run any action or open file)' },
  { category: 'Workspace', keys: ['Ctrl / Cmd', 'Shift', 'F'], description: 'Search across all project files' },
  { category: 'Execution', keys: ['Ctrl / Cmd', 'Enter'], description: 'Run the active project' },
  { category: 'Editor', keys: ['Ctrl / Cmd', 'F'], description: 'Find & Replace in current file' },
  { category: 'Editor', keys: ['Ctrl / Cmd', 'G'], description: 'Go to specific line number' },
  { category: 'Editor', keys: ['Ctrl / Cmd', 'Z / Y'], description: 'Undo / Redo edits (per-file history)' },
  { category: 'Editor', keys: ['Ctrl / Cmd', '/'], description: 'Toggle line comment on selection' },
  { category: 'Editor', keys: ['Tab / Shift+Tab'], description: 'Indent or outdent current line or selection' },
  { category: 'Editor', keys: ['Ctrl / Cmd', '+ / -'], description: 'Increase or decrease editor & terminal font size' },
  { category: 'Autocomplete', keys: ['↑ / ↓ / Enter'], description: 'Navigate and accept code suggestions' },
  { category: 'Workspace', keys: ['F1'], description: 'Toggle this Keyboard Shortcuts reference' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-dialog-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99999,
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '8px',
          maxWidth: '520px',
          width: '100%',
          padding: '20px',
          color: '#f8fafc',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2
            id="shortcuts-dialog-title"
            style={{
              fontSize: '1.05rem',
              fontWeight: 600,
              color: '#38bdf8',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Keyboard size={18} />
            Keyboard Shortcuts & Quick Tips
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            maxHeight: '60vh',
            overflowY: 'auto',
          }}
        >
          {SHORTCUTS.map((item, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '7px 10px',
                backgroundColor: idx % 2 === 0 ? '#090d16' : 'transparent',
                borderRadius: '5px',
                fontSize: '0.82rem',
                gap: '12px',
              }}
            >
              <span style={{ color: '#cbd5e1' }}>{item.description}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                {item.keys.map((k, kIdx) => (
                  <React.Fragment key={kIdx}>
                    {kIdx > 0 && <span style={{ color: '#64748b', fontSize: '0.7rem' }}>+</span>}
                    <kbd
                      style={{
                        backgroundColor: '#1e293b',
                        border: '1px solid #475569',
                        borderRadius: '4px',
                        padding: '2px 6px',
                        fontSize: '0.73rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        color: '#e2e8f0',
                      }}
                    >
                      {k}
                    </kbd>
                  </React.Fragment>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: '14px',
            paddingTop: '12px',
            borderTop: '1px solid #1e293b',
            fontSize: '0.76rem',
            color: '#94a3b8',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>Tip: Drag & drop files directly into the File Explorer to import them.</span>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #475569',
              color: '#f8fafc',
              borderRadius: '4px',
              padding: '5px 12px',
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
