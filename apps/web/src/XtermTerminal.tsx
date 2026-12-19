import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { Terminal as TerminalIcon, Trash2, Maximize2, Minimize2, Image as ImageIcon, Columns2, Rows2, Download, Copy, Check } from 'lucide-react';
import { ThemeMode } from './hashParams.js';

const XTERM_THEMES: Record<ThemeMode, Record<string, string>> = {
  dark: {
    background: '#090d16',
    foreground: '#e2e8f0',
    cursor: '#38bdf8',
    selectionBackground: '#1e3a8a',
    black: '#0f172a',
    red: '#f87171',
    green: '#4ade80',
    yellow: '#fbbf24',
    blue: '#60a5fa',
    magenta: '#c084fc',
    cyan: '#38bdf8',
    white: '#f8fafc',
  },
  light: {
    background: '#ffffff',
    foreground: '#0f172a',
    cursor: '#0284c7',
    selectionBackground: '#bae6fd',
    black: '#0f172a',
    red: '#dc2626',
    green: '#15803d',
    yellow: '#b45309',
    blue: '#2563eb',
    magenta: '#7c3aed',
    cyan: '#0369a1',
    white: '#f8fafc',
  },
  'high-contrast': {
    background: '#000000',
    foreground: '#ffffff',
    cursor: '#fde047',
    selectionBackground: '#1d4ed8',
    black: '#000000',
    red: '#ff6b6b',
    green: '#4ade80',
    yellow: '#fde047',
    blue: '#60a5fa',
    magenta: '#f472b6',
    cyan: '#38bdf8',
    white: '#ffffff',
  },
};

export interface TerminalProps {
  logs: { type: 'stdout' | 'stderr' | 'info'; text: string }[];
  pendingStdin: { requestId: string; prompt?: string } | null;
  plots?: string[];
  onSupplyStdin: (requestId: string, input: string) => void;
  onData?: (data: string) => void;
  onClear: () => void;
  rawMode?: boolean; // When true, passes every character directly without local line editing
  height?: number | string;
  width?: number | string;
  fontSize?: number;
  theme?: ThemeMode;
  layoutMode?: 'bottom' | 'side';
  onToggleLayout?: () => void;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
}

export const XtermTerminal: React.FC<TerminalProps> = ({
  logs,
  pendingStdin,
  plots = [],
  onSupplyStdin,
  onData,
  onClear,
  rawMode = false,
  height = 240,
  width,
  fontSize = 13,
  theme = 'dark',
  layoutMode = 'bottom',
  onToggleLayout,
  isMaximized = false,
  onToggleMaximize,
}) => {
  const [activeBottomTab, setActiveBottomTab] = useState<'terminal' | 'plots'>('terminal');
  const [copiedOutput, setCopiedOutput] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const lineBufferRef = useRef<string>('');
  const lastRenderedLogIndexRef = useRef<number>(0);

  // Switch to plots tab automatically when a new plot arrives
  useEffect(() => {
    if (plots.length > 0) {
      setActiveBottomTab('plots');
    }
  }, [plots.length]);

  // Keep latest callbacks/props in refs so listeners don't have stale closures
  const pendingStdinRef = useRef(pendingStdin);
  pendingStdinRef.current = pendingStdin;

  const onSupplyStdinRef = useRef(onSupplyStdin);
  onSupplyStdinRef.current = onSupplyStdin;

  const onDataRef = useRef(onData);
  onDataRef.current = onData;

  const rawModeRef = useRef(rawMode);
  rawModeRef.current = rawMode;

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.4,
      theme: {
        background: '#090d16',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
        selectionBackground: '#1e3a8a',
        black: '#0f172a',
        red: '#f87171',
        green: '#4ade80',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#38bdf8',
        white: '#f8fafc',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(containerRef.current);
    try {
      fitAddon.fit();
    } catch {}

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    // Handle character input from terminal emulator
    term.onData((data) => {
      // If consumer provided a raw streaming character handler, pipe directly
      if (onDataRef.current) {
        onDataRef.current(data);
      }

      if (rawModeRef.current) {
        // Raw mode: do not locally line-edit or buffer, data stream already sent
        return;
      }

      // Canonical TTY emulation (line buffering with immediate key echoes)
      if (data === '\r' || data === '\n') {
        // Enter pressed: newline + flush line buffer
        term.write('\r\n');
        const submitted = lineBufferRef.current;
        lineBufferRef.current = '';
        if (pendingStdinRef.current) {
          const reqId = pendingStdinRef.current.requestId;
          pendingStdinRef.current = null;
          onSupplyStdinRef.current(reqId, submitted);
        }
      } else if (data === '\u007f' || data === '\b') {
        // Backspace: handle erase
        if (lineBufferRef.current.length > 0) {
          lineBufferRef.current = lineBufferRef.current.slice(0, -1);
          term.write('\b \b');
        }
      } else if (data >= ' ' || data === '\t') {
        // Printable characters
        lineBufferRef.current += data;
        term.write(data);
      }
    });

    const handleResize = () => {
      try {
        fitAddon.fit();
      } catch {}
    };
    window.addEventListener('resize', handleResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(handleResize);
      ro.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
      term.dispose();
      termRef.current = null;
    };
  }, []);

  // Update terminal whenever new logs arrive
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;

    if (logs.length === 0) {
      term.clear();
      lastRenderedLogIndexRef.current = 0;
      lineBufferRef.current = '';
      return;
    }

    // Write new logs that haven't been rendered yet
    for (let i = lastRenderedLogIndexRef.current; i < logs.length; i++) {
      const log = logs[i];
      // Convert standalone LF to CRLF for VT100 compliance
      const formatted = log.text.replace(/\r?\n/g, '\r\n');

      if (log.type === 'stderr') {
        term.write(`\x1b[31m${formatted}\x1b[0m`);
      } else if (log.type === 'info') {
        term.write(`\x1b[36m${formatted}\x1b[0m`);
      } else {
        term.write(formatted);
      }
    }
    lastRenderedLogIndexRef.current = logs.length;
  }, [logs]);

  // When pendingStdin requestId changes, focus terminal and reset line buffer
  const pendingStdinRequestId = pendingStdin?.requestId;
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;

    if (pendingStdinRequestId) {
      term.focus();
      lineBufferRef.current = '';
    }
  }, [pendingStdinRequestId]);

  const handleClear = () => {
    const term = termRef.current;
    if (term) {
      term.clear();
      lineBufferRef.current = '';
      lastRenderedLogIndexRef.current = 0;
    }
    onClear();
  };

  // Refit whenever height, width, layoutMode, or isMaximized changes
  useEffect(() => {
    try {
      fitAddonRef.current?.fit();
    } catch {}
  }, [height, width, layoutMode, isMaximized]);

  // Update terminal font size dynamically
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontSize = Math.max(10, fontSize - 1);
    try {
      fitAddonRef.current?.fit();
    } catch {}
  }, [fontSize]);

  // Update terminal color theme dynamically
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = XTERM_THEMES[theme] || XTERM_THEMES.dark;
  }, [theme]);

  const handleCopyOutput = () => {
    const plain = logs.map((l) => l.text).join('');
    if (!plain) return;
    navigator.clipboard?.writeText(plain).then(() => {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1800);
    }).catch(() => {});
  };

  return (
    <section
      aria-label="Interactive Terminal Emulator and Output"
      style={{
        height: isMaximized || layoutMode === 'side' ? '100%' : typeof height === 'number' ? `${height}px` : height,
        width: layoutMode === 'side' && !isMaximized && width !== undefined ? (typeof width === 'number' ? `${width}px` : width) : '100%',
        flex: isMaximized ? 1 : undefined,
        backgroundColor: '#090d16',
        color: '#f8fafc',
        borderTop: isMaximized || layoutMode === 'side' ? 'none' : '1px solid #334155',
        borderLeft: !isMaximized && layoutMode === 'side' ? '1px solid #334155' : 'none',
        display: 'flex',
        flexDirection: 'column',
        minHeight: '80px',
      }}
    >
      <div
        style={{
          padding: '4px 16px',
          backgroundColor: '#0f172a',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.8rem',
          color: '#94a3b8',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={() => setActiveBottomTab('terminal')}
            style={{
              background: activeBottomTab === 'terminal' ? '#1e293b' : 'none',
              border: 'none',
              borderRadius: '4px',
              padding: '3px 8px',
              color: activeBottomTab === 'terminal' ? '#38bdf8' : '#94a3b8',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.78rem',
              fontWeight: 500,
            }}
          >
            <TerminalIcon size={13} />
            <span>TERMINAL</span>
          </button>

          <button
            onClick={() => setActiveBottomTab('plots')}
            style={{
              background: activeBottomTab === 'plots' ? '#1e293b' : 'none',
              border: 'none',
              borderRadius: '4px',
              padding: '3px 8px',
              color: activeBottomTab === 'plots' ? '#38bdf8' : '#94a3b8',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.78rem',
              fontWeight: 500,
            }}
          >
            <ImageIcon size={13} />
            <span>PLOTS {plots.length > 0 ? `(${plots.length})` : ''}</span>
          </button>

          {pendingStdin && (
            <span
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(251, 191, 36, 0.15)',
                border: '1px solid rgba(251, 191, 36, 0.45)',
                color: '#fbbf24',
                fontWeight: 600,
              }}
            >
              Waiting for input...
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            aria-label="Copy Terminal Output"
            title="Copy all terminal output"
            disabled={logs.length === 0}
            onClick={handleCopyOutput}
            style={{
              background: 'none',
              border: 'none',
              color: copiedOutput ? '#4ade80' : '#94a3b8',
              cursor: logs.length > 0 ? 'pointer' : 'not-allowed',
              opacity: logs.length > 0 ? 1 : 0.45,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.75rem',
            }}
          >
            {copiedOutput ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedOutput ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            aria-label="Clear Console"
            onClick={handleClear}
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.75rem',
            }}
          >
            <Trash2 size={12} />
            Clear
          </button>
          {onToggleLayout && !isMaximized && (
            <button
              aria-label={layoutMode === 'side' ? 'Move Terminal to Bottom' : 'Move Terminal Side-by-Side'}
              title={layoutMode === 'side' ? 'Dock Terminal to Bottom' : 'Dock Terminal Side-by-Side'}
              onClick={onToggleLayout}
              style={{
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 4px',
                fontSize: '0.73rem',
              }}
            >
              {layoutMode === 'side' ? <Rows2 size={13} /> : <Columns2 size={13} />}
              <span>{layoutMode === 'side' ? 'Bottom' : 'Side'}</span>
            </button>
          )}
          {onToggleMaximize && (
            <button
              aria-label={isMaximized ? 'Restore Terminal' : 'Maximize Terminal'}
              title={isMaximized ? 'Restore' : 'Maximize'}
              onClick={onToggleMaximize}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '2px',
              }}
            >
              {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        style={{
          flex: 1,
          padding: '8px 12px',
          overflow: 'hidden',
          display: activeBottomTab === 'terminal' ? 'block' : 'none',
        }}
      />

      {activeBottomTab === 'plots' && (
        <div
          style={{
            flex: 1,
            padding: '16px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
            backgroundColor: '#070b14',
          }}
        >
          {plots.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '30px', textAlign: 'center' }}>
              No visual plots generated yet. Run a script with Matplotlib / Seaborn <code>plt.show()</code>, Python <code>turtle</code>, or Java <code>StdDraw</code> to view graphics here.
            </div>
          ) : (
            plots.map((plotUrl, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '6px',
                  padding: '8px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.5)',
                  maxWidth: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 2px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#334155' }}>Figure {idx + 1}</span>
                  <a
                    href={plotUrl}
                    download={`whyde-plot-${idx + 1}.png`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      color: '#0284c7',
                      textDecoration: 'none',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: '#f0f9ff',
                      border: '1px solid #bae6fd',
                    }}
                  >
                    <Download size={12} />
                    <span>Save PNG</span>
                  </a>
                </div>
                <img
                  src={plotUrl}
                  alt={`Plot ${idx + 1}`}
                  style={{ maxWidth: '100%', height: 'auto', display: 'block', borderRadius: '4px' }}
                />
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
