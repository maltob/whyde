import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Square,
  Save,
  HardDrive,
  Loader2,
  Share2,
  ChevronDown,
  Download,
  Upload,
  Edit2,
  Trash2,
  BookOpen,
  PanelLeft,
  RotateCcw,
  Archive,
  Keyboard,
  Columns2,
  Rows2,
  Search,
  Command,
  Sun,
  Moon,
  Contrast,
} from 'lucide-react';
import { Project } from '@ide/project-model';
import { ThemeMode } from './hashParams.js';

export interface SavedProjectItem {
  id: string;
  name: string;
  language: string;
  updatedAt: string;
}

interface HeaderProps {
  project: Project;
  savedProjects?: SavedProjectItem[];
  saveStatus: 'saved' | 'saving' | 'error';
  isRunning: boolean;
  executionPhase?: 'idle' | 'compiling' | 'running';
  hideNewProject?: boolean;
  onRun: () => void;
  onStop: () => void;
  onNewProject: (lang: 'python' | 'java' | 'cpp' | 'javascript', blank?: boolean) => void;
  onSelectSavedProject?: (id: string) => void;
  onRenameProject?: (newName: string) => void;
  onDeleteSavedProject?: (id: string) => void;
  onDownloadActiveFile?: () => void;
  onDownloadZip?: () => void;
  onExportProjectJson?: () => void;
  onImportProjectJson?: (jsonText: string) => void;
  onResetToStarter?: () => void;
  onShare?: () => void;
  showAssignments?: boolean;
  onToggleAssignments?: () => void;
  explorerOpen?: boolean;
  onToggleExplorer?: () => void;
  layoutMode?: 'bottom' | 'side';
  onToggleLayout?: () => void;
  theme?: ThemeMode;
  onCycleTheme?: () => void;
  onOpenGlobalSearch?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcuts?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  project,
  savedProjects = [],
  saveStatus,
  isRunning,
  executionPhase = isRunning ? 'running' : 'idle',
  hideNewProject = false,
  onRun,
  onStop,
  onNewProject,
  onSelectSavedProject,
  onRenameProject,
  onDeleteSavedProject,
  onDownloadActiveFile,
  onDownloadZip,
  onExportProjectJson,
  onImportProjectJson,
  onResetToStarter,
  onShare,
  showAssignments = false,
  onToggleAssignments,
  explorerOpen = true,
  onToggleExplorer,
  layoutMode = 'bottom',
  onToggleLayout,
  theme = 'dark',
  onCycleTheme,
  onOpenGlobalSearch,
  onOpenCommandPalette,
  onOpenShortcuts,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRenamingProject, setIsRenamingProject] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [projectNameInput, setProjectNameInput] = useState(project.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProjectNameInput(project.name);
  }, [project.name]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setIsRenamingProject(false);
        setConfirmingReset(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <header
      role="banner"
      style={{
        height: '48px',
        backgroundColor: '#0f172a',
        borderBottom: '1px solid #334155',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        color: '#f8fafc',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {onToggleExplorer && (
          <button
            type="button"
            aria-label="Toggle File Explorer"
            title={explorerOpen ? 'Hide File Explorer' : 'Show File Explorer'}
            onClick={onToggleExplorer}
            style={{
              background: explorerOpen ? '#1e293b' : 'transparent',
              border: '1px solid #334155',
              color: explorerOpen ? '#38bdf8' : '#94a3b8',
              borderRadius: '4px',
              padding: '4px 6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <PanelLeft size={14} />
          </button>
        )}
        <span style={{ fontWeight: 700, fontSize: '1rem', color: '#38bdf8' }}>
          Browser IDE
        </span>
        <div ref={menuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            aria-label="Project Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            style={{
              fontSize: '0.9rem',
              fontWeight: 500,
              padding: '3px 8px',
              backgroundColor: '#1e293b',
              color: '#f8fafc',
              borderRadius: '4px',
              border: '1px solid #334155',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>{project.name}</span>
            <ChevronDown size={13} color="#94a3b8" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                marginTop: '6px',
                minWidth: '250px',
                backgroundColor: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '6px',
                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.6)',
                zIndex: 9999,
                padding: '6px 0',
                fontSize: '0.8rem',
              }}
            >
              {onRenameProject && (
                <div style={{ padding: '6px 12px', borderBottom: '1px solid #1e293b' }}>
                  {isRenamingProject ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = projectNameInput.trim();
                        if (trimmed) onRenameProject(trimmed);
                        setIsRenamingProject(false);
                      }}
                      style={{ display: 'flex', gap: '6px' }}
                    >
                      <input
                        autoFocus
                        value={projectNameInput}
                        onChange={(e) => setProjectNameInput(e.target.value)}
                        style={{
                          flex: 1,
                          backgroundColor: '#1e293b',
                          border: '1px solid #38bdf8',
                          borderRadius: '4px',
                          color: '#f8fafc',
                          padding: '3px 6px',
                          fontSize: '0.78rem',
                          outline: 'none',
                        }}
                      />
                      <button
                        type="submit"
                        style={{
                          backgroundColor: '#0284c7',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '4px',
                          padding: '3px 8px',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                        }}
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsRenamingProject(true)}
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '4px 0',
                        fontSize: '0.8rem',
                      }}
                    >
                      <Edit2 size={13} color="#38bdf8" />
                      <span>Rename Project</span>
                    </button>
                  )}
                </div>
              )}

              {(onDownloadActiveFile || onDownloadZip || onExportProjectJson || onImportProjectJson || onResetToStarter) && (
                <div style={{ padding: '4px 0', borderBottom: '1px solid #1e293b' }}>
                  {onDownloadZip && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDownloadZip();
                      }}
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 12px',
                        textAlign: 'left',
                        fontSize: '0.8rem',
                      }}
                    >
                      <Archive size={13} color="#a78bfa" />
                      <span>Download Project (.zip)</span>
                    </button>
                  )}
                  {onDownloadActiveFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDownloadActiveFile();
                      }}
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 12px',
                        textAlign: 'left',
                        fontSize: '0.8rem',
                      }}
                    >
                      <Download size={13} color="#4ade80" />
                      <span>Download Active File</span>
                    </button>
                  )}
                  {onExportProjectJson && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onExportProjectJson();
                      }}
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 12px',
                        textAlign: 'left',
                        fontSize: '0.8rem',
                      }}
                    >
                      <Download size={13} color="#38bdf8" />
                      <span>Export Project (.json)</span>
                    </button>
                  )}
                  {onImportProjectJson && !hideNewProject && (
                    <>
                      <input
                        ref={importInputRef}
                        type="file"
                        accept=".json,application/json"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          file.text().then((text) => {
                            onImportProjectJson(text);
                            setMenuOpen(false);
                          });
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        style={{
                          width: '100%',
                          background: 'none',
                          border: 'none',
                          color: '#e2e8f0',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 12px',
                          textAlign: 'left',
                          fontSize: '0.8rem',
                        }}
                      >
                        <Upload size={13} color="#fbbf24" />
                        <span>Import Project (.json)</span>
                      </button>
                    </>
                  )}
                  {onResetToStarter && (
                    confirmingReset ? (
                      <div
                        style={{
                          padding: '6px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                          backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        }}
                      >
                        <span style={{ fontSize: '0.75rem', color: '#fca5a5' }}>Reset files?</span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmingReset(false);
                              setMenuOpen(false);
                              onResetToStarter();
                            }}
                            style={{
                              backgroundColor: '#dc2626',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '3px',
                              padding: '2px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingReset(false)}
                            style={{
                              backgroundColor: '#1e293b',
                              color: '#cbd5e1',
                              border: '1px solid #475569',
                              borderRadius: '3px',
                              padding: '2px 6px',
                              fontSize: '0.72rem',
                              cursor: 'pointer',
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingReset(true)}
                        style={{
                          width: '100%',
                          background: 'none',
                          border: 'none',
                          color: '#fca5a5',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 12px',
                          textAlign: 'left',
                          fontSize: '0.8rem',
                        }}
                      >
                        <RotateCcw size={13} color="#f87171" />
                        <span>Reset to Starter Code</span>
                      </button>
                    )
                  )}
                </div>
              )}

              {!hideNewProject && savedProjects.length > 0 && onSelectSavedProject && (
                <div style={{ padding: '4px 0', maxHeight: '220px', overflowY: 'auto' }}>
                  <div style={{ padding: '4px 12px', fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>
                    SAVED PROJECTS ({savedProjects.length})
                  </div>
                  {savedProjects.map((sp) => {
                    const isCurrent = sp.id === project.id;
                    return (
                      <div
                        key={sp.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '5px 12px',
                          backgroundColor: isCurrent ? '#1e293b' : 'transparent',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            if (!isCurrent) onSelectSavedProject(sp.id);
                          }}
                          style={{
                            flex: 1,
                            background: 'none',
                            border: 'none',
                            color: isCurrent ? '#38bdf8' : '#cbd5e1',
                            cursor: isCurrent ? 'default' : 'pointer',
                            textAlign: 'left',
                            fontSize: '0.78rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            overflow: 'hidden',
                          }}
                        >
                          <span style={{ textTransform: 'uppercase', fontSize: '0.65rem', color: '#94a3b8' }}>
                            {sp.language}
                          </span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sp.name}
                          </span>
                        </button>
                        {!isCurrent && onDeleteSavedProject && (
                          <button
                            type="button"
                            aria-label={`Delete saved project ${sp.name}`}
                            onClick={() => onDeleteSavedProject(sp.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              cursor: 'pointer',
                              padding: '2px',
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <span
          style={{
            fontSize: '0.75rem',
            padding: '2px 6px',
            borderRadius: '3px',
            backgroundColor: '#0369a1',
            color: '#e0f2fe',
            textTransform: 'uppercase',
            fontWeight: 600,
          }}
        >
          {project.language}
        </span>
        {/* Local-only badge per spec */}
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.75rem',
            padding: '2px 6px',
            borderRadius: '3px',
            backgroundColor: '#14532d',
            color: '#bbf7d0',
            fontWeight: 600,
          }}
        >
          <HardDrive size={12} />
          Local Only
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Save Status indicator */}
        <span
          style={{
            fontSize: '0.8rem',
            color: saveStatus === 'saved' ? '#4ade80' : saveStatus === 'saving' ? '#fbbf24' : '#f87171',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <Save size={14} />
          {saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving...' : 'Save Error'}
        </span>

        {/* Language template switcher */}
        {!hideNewProject && (
          <select
            aria-label="New Project"
            onChange={(e) => {
              if (e.target.value) {
                const val = e.target.value;
                if (val.endsWith('-blank')) {
                  const lang = val.replace('-blank', '') as 'python' | 'java' | 'cpp' | 'javascript';
                  onNewProject(lang, true);
                } else {
                  onNewProject(val as 'python' | 'java' | 'cpp' | 'javascript', false);
                }
                e.target.value = '';
              }
            }}
            defaultValue=""
            style={{
              backgroundColor: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #475569',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <option value="" disabled>
              + New Project...
            </option>
            <optgroup label="Starter Demos">
              <option value="python">Python 3.14 (Starter)</option>
              <option value="javascript">JavaScript (Starter)</option>
              <option value="java">Java 11+ (Starter)</option>
              <option value="cpp">C++17+ (Starter)</option>
            </optgroup>
            <optgroup label="Blank / Student Templates">
              <option value="python-blank">Python (Blank)</option>
              <option value="javascript-blank">JavaScript (Blank)</option>
              <option value="java-blank">Java (Blank)</option>
              <option value="cpp-blank">C++ (Blank)</option>
            </optgroup>
          </select>
        )}

        {/* Global Multi-File Search Button */}
        {onOpenGlobalSearch && (
          <button
            type="button"
            aria-label="Search Across Files"
            title="Search Across Project Files (Ctrl+Shift+F)"
            onClick={onOpenGlobalSearch}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              padding: '5px 8px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <Search size={14} />
          </button>
        )}

        {/* Command Palette Button */}
        {onOpenCommandPalette && (
          <button
            type="button"
            aria-label="Command Palette"
            title="Open Command Palette (Ctrl+Shift+P)"
            onClick={onOpenCommandPalette}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              padding: '5px 8px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <Command size={14} />
          </button>
        )}

        {/* Theme Switcher (Dark -> Light -> High Contrast) */}
        {onCycleTheme && (
          <button
            type="button"
            aria-label={`Switch Theme (Current: ${theme})`}
            title={`Theme: ${theme === 'high-contrast' ? 'High Contrast' : theme === 'light' ? 'Light' : 'Dark'} (click to switch)`}
            onClick={onCycleTheme}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              padding: '5px 8px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            {theme === 'light' ? <Sun size={14} /> : theme === 'high-contrast' ? <Contrast size={14} /> : <Moon size={14} />}
          </button>
        )}

        {/* Layout Toggle (Bottom vs Side-by-Side) */}
        {onToggleLayout && (
          <button
            type="button"
            aria-label={layoutMode === 'side' ? 'Switch to Stacked Layout' : 'Switch to Side-by-Side Layout'}
            title={layoutMode === 'side' ? 'Switch to Bottom Terminal Layout' : 'Switch to Side-by-Side Layout'}
            onClick={onToggleLayout}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              padding: '5px 8px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            {layoutMode === 'side' ? <Rows2 size={14} /> : <Columns2 size={14} />}
          </button>
        )}

        {/* Keyboard Shortcuts Button */}
        {onOpenShortcuts && (
          <button
            type="button"
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts (F1)"
            onClick={onOpenShortcuts}
            style={{
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              border: '1px solid #475569',
              padding: '5px 8px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <Keyboard size={14} />
          </button>
        )}

        {/* Lab / Tests Toggle */}
        {onToggleAssignments && (
          <button
            type="button"
            aria-label="Toggle Lab & Tests"
            title="Open Lab & Test Runner"
            onClick={onToggleAssignments}
            style={{
              backgroundColor: showAssignments ? '#0284c7' : '#1e293b',
              color: showAssignments ? '#ffffff' : '#cbd5e1',
              border: `1px solid ${showAssignments ? '#38bdf8' : '#475569'}`,
              padding: '5px 10px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
            }}
          >
            <BookOpen size={14} />
            <span>Tests</span>
          </button>
        )}

        {/* Share Button */}
        {onShare && (
          <button
            aria-label="Share Project"
            title="Share Snapshot URL"
            onClick={onShare}
            style={{
              backgroundColor: '#1e293b',
              color: '#38bdf8',
              border: '1px solid #38bdf8',
              padding: '5px 12px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(56, 189, 248, 0.15)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = '#1e293b';
            }}
          >
            <Share2 size={14} />
            Share
          </button>
        )}

        {/* Run / Compiling / Stop buttons */}
        {executionPhase === 'compiling' ? (
          <button
            aria-label="Compiling Code"
            onClick={onStop}
            style={{
              backgroundColor: '#0284c7',
              color: 'white',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 0 12px rgba(2, 132, 199, 0.4)',
            }}
          >
            <Loader2 size={14} className="animate-spin" />
            Compiling...
          </button>
        ) : !isRunning ? (
          <button
            aria-label="Run Code"
            title="Run Code (Ctrl+Enter)"
            onClick={onRun}
            style={{
              backgroundColor: '#16a34a',
              color: 'white',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Play size={14} />
            Run
          </button>
        ) : (
          <button
            aria-label="Stop Execution"
            onClick={onStop}
            style={{
              backgroundColor: '#dc2626',
              color: 'white',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <Square size={14} />
            Stop
          </button>
        )}
      </div>
    </header>
  );
};
