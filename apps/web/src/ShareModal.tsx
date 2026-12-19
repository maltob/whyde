import React, { useState, useEffect } from 'react';
import { Project } from '@ide/project-model';

interface ShareModalProps {
  isOpen: boolean;
  project: Project;
  snapshotHash: string;
  initialHighlight: boolean;
  initialSuggest: boolean;
  initialFile: string;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  project,
  snapshotHash,
  initialHighlight,
  initialSuggest,
  initialFile,
  onClose,
}) => {
  const [hideNewProject, setHideNewProject] = useState(false);
  const [highlight, setHighlight] = useState(initialHighlight);
  const [suggest, setSuggest] = useState(initialSuggest);
  const [selectedFile, setSelectedFile] = useState(initialFile);
  const [copied, setCopied] = useState(false);
  const [outputMode, setOutputMode] = useState<'link' | 'embed'>('link');
  const [embedHeight, setEmbedHeight] = useState<string>('650px');

  useEffect(() => {
    if (isOpen) {
      setSelectedFile(initialFile);
      setHighlight(initialHighlight);
      setSuggest(initialSuggest);
      setCopied(false);
    }
  }, [isOpen, initialFile, initialHighlight, initialSuggest]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const params = new URLSearchParams();
  if (snapshotHash) {
    params.set('p', `v1.${snapshotHash}`);
  }
  if (hideNewProject) {
    params.set('hideNewProject', 'true');
  }
  if (!highlight) {
    params.set('highlight', 'off');
  }
  if (!suggest) {
    params.set('codeSuggest', '0');
  }
  if (selectedFile && selectedFile !== project.entrypoint) {
    params.set('file', selectedFile);
  }

  const shareUrl = `${origin}?view=project#${params.toString()}`;
  const embedCode = `<iframe\n  src="${shareUrl}"\n  width="100%"\n  height="${embedHeight}"\n  style="border: 1px solid #334155; border-radius: 8px;"\n  allow="clipboard-read; clipboard-write"\n  title="${project.name.replace(/"/g, '&quot;')}">\n</iframe>`;
  const exceedsLimit = shareUrl.length > 8192;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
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
          maxWidth: '600px',
          width: '100%',
          padding: '20px',
          color: '#f8fafc',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 id="share-dialog-title" style={{ fontSize: '1.1rem', fontWeight: 600, color: '#38bdf8', margin: 0 }}>
            Share Project & Configure Link
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              fontSize: '1.2rem',
              cursor: 'pointer',
              padding: '2px 6px',
            }}
          >
            ✕
          </button>
        </div>

        <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '16px', lineHeight: 1.5 }}>
          Configure environment options for your students or embed, then copy the portable snapshot URL.
        </p>

        {/* URL Options & Toggles */}
        <div
          style={{
            backgroundColor: '#090d16',
            border: '1px solid #1e293b',
            borderRadius: '6px',
            padding: '12px 14px',
            marginBottom: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.05em' }}>
            STUDENT ENVIRONMENT OPTIONS
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hideNewProject}
              onChange={(e) => setHideNewProject(e.target.checked)}
              style={{ accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <span>
              <strong>Lock Project:</strong> Hide "+ New Project" button (keep student focused on this lab)
            </span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!suggest}
              onChange={(e) => setSuggest(!e.target.checked)}
              style={{ accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <span>
              <strong>Exam Mode (Suggestions):</strong> Disable autocomplete & standard library suggestions
            </span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={!highlight}
              onChange={(e) => setHighlight(!e.target.checked)}
              style={{ accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <span>
              <strong>Exam Mode (Coloring):</strong> Disable editor syntax highlighting
            </span>
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
            <label htmlFor="share-initial-file" style={{ fontSize: '0.825rem', color: '#cbd5e1' }}>
              Initial Active File:
            </label>
            <select
              id="share-initial-file"
              value={selectedFile}
              onChange={(e) => setSelectedFile(e.target.value)}
              style={{
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                border: '1px solid #475569',
                borderRadius: '4px',
                padding: '3px 8px',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              {project.files.map((f) => (
                <option key={f.path} value={f.path}>
                  {f.path}
                </option>
              ))}
            </select>
          </div>
        </div>

        {exceedsLimit && (
          <div
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid #ef4444',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '0.8rem',
              color: '#fca5a5',
              marginBottom: '12px',
            }}
          >
            ⚠️ URL length ({shareUrl.length} bytes) exceeds the 8 KiB browser limit.
          </div>
        )}

        {/* Output Mode Switcher: Direct Link vs LMS Embed */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              type="button"
              onClick={() => { setOutputMode('link'); setCopied(false); }}
              style={{
                backgroundColor: outputMode === 'link' ? '#1e293b' : 'transparent',
                color: outputMode === 'link' ? '#38bdf8' : '#94a3b8',
                border: `1px solid ${outputMode === 'link' ? '#38bdf8' : '#334155'}`,
                borderRadius: '4px',
                padding: '4px 10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Share Link
            </button>
            <button
              type="button"
              onClick={() => { setOutputMode('embed'); setCopied(false); }}
              style={{
                backgroundColor: outputMode === 'embed' ? '#1e293b' : 'transparent',
                color: outputMode === 'embed' ? '#38bdf8' : '#94a3b8',
                border: `1px solid ${outputMode === 'embed' ? '#38bdf8' : '#334155'}`,
                borderRadius: '4px',
                padding: '4px 10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Embed &lt;iframe&gt; (Canvas / LMS)
            </button>
          </div>
          {outputMode === 'embed' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: '#94a3b8' }}>
              <label htmlFor="embed-height-select">Height:</label>
              <select
                id="embed-height-select"
                value={embedHeight}
                onChange={(e) => setEmbedHeight(e.target.value)}
                style={{
                  backgroundColor: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #475569',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontSize: '0.75rem',
                }}
              >
                <option value="500px">500px</option>
                <option value="650px">650px</option>
                <option value="800px">800px</option>
              </select>
            </div>
          )}
        </div>

        {outputMode === 'link' ? (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <input
              readOnly
              value={shareUrl}
              style={{
                flex: 1,
                backgroundColor: '#020617',
                border: '1px solid #334155',
                borderRadius: '4px',
                padding: '8px 10px',
                color: '#e2e8f0',
                fontSize: '0.8rem',
                fontFamily: 'monospace',
                outline: 'none',
              }}
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              style={{
                backgroundColor: copied ? '#16a34a' : '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0 16px',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'background-color 0.15s ease',
              }}
            >
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            <textarea
              readOnly
              rows={5}
              value={embedCode}
              onFocus={(e) => e.target.select()}
              style={{
                width: '100%',
                backgroundColor: '#020617',
                border: '1px solid #334155',
                borderRadius: '4px',
                padding: '8px 10px',
                color: '#e2e8f0',
                fontSize: '0.76rem',
                fontFamily: 'monospace',
                outline: 'none',
                resize: 'none',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(embedCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                style={{
                  backgroundColor: copied ? '#16a34a' : '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 16px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {copied ? 'Copied Embed HTML!' : 'Copy Embed HTML'}
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              borderRadius: '4px',
              padding: '6px 16px',
              fontSize: '0.85rem',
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
