import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Project, validateProject } from '@ide/project-model';
import { IndexedDbProjectRepository } from '@ide/storage-browser';
import { AutoSaveManager } from '@ide/storage-browser/autosave';
import { Header, SavedProjectItem } from './Header.js';
import { FileTree } from './FileTree.js';
import { Editor } from './Editor.js';
import { XtermTerminal } from './XtermTerminal.js';
import { ShareModal } from './ShareModal.js';
import { ShortcutsModal } from './ShortcutsModal.js';
import { GlobalSearchModal } from './GlobalSearchModal.js';
import { CommandPaletteModal, PaletteCommand } from './CommandPaletteModal.js';
import { AssignmentPanel } from './AssignmentPanel.js';
import { useRunner } from './useRunner.js';
import { STARTER_PROJECTS, BLANK_PROJECTS } from './templates.js';
import { parseUrlHash, setUrlHash, ThemeMode } from './hashParams.js';
import { exportProjectToUrlHash, importProjectFromUrlHash } from '@ide/sharing';
import { parseDiagnosticsFromStderr, EditorDiagnostic } from './errorParser.js';
import { createZipBlob } from './zipExport.js';

const repo = new IndexedDbProjectRepository();

export const App: React.FC = () => {
  const initialHash = useRef(parseUrlHash()).current;
  const [project, setProject] = useState<Project>(() => {
    if (initialHash.lang) {
      if (initialHash.blank && BLANK_PROJECTS[initialHash.lang]) {
        return BLANK_PROJECTS[initialHash.lang]();
      }
      if (STARTER_PROJECTS[initialHash.lang]) {
        return STARTER_PROJECTS[initialHash.lang]();
      }
    }
    return initialHash.blank ? BLANK_PROJECTS.python() : STARTER_PROJECTS.python();
  });

  const [activeFilePath, setActiveFilePath] = useState<string>(() => {
    return initialHash.file || (initialHash.lang ? STARTER_PROJECTS[initialHash.lang]().entrypoint : 'src/main.py');
  });
  const [openTabs, setOpenTabs] = useState<string[]>(() => [
    initialHash.file || (initialHash.lang ? STARTER_PROJECTS[initialHash.lang]().entrypoint : 'src/main.py'),
  ]);
  const [savedProjects, setSavedProjects] = useState<SavedProjectItem[]>([]);
  const [syntaxColoring, setSyntaxColoring] = useState<boolean>(() => {
    return initialHash.highlight !== undefined ? initialHash.highlight : true;
  });
  const [codeSuggest, setCodeSuggest] = useState<boolean>(() => {
    return initialHash.codeSuggest !== undefined ? initialHash.codeSuggest : true;
  });
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [terminalHeight, setTerminalHeight] = useState<number>(240);
  const [terminalWidth, setTerminalWidth] = useState<number>(420);
  const [layoutMode, setLayoutMode] = useState<'bottom' | 'side'>(() => {
    try {
      const saved = localStorage.getItem('whyde:layoutMode');
      return saved === 'side' ? 'side' : 'bottom';
    } catch {
      return 'bottom';
    }
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('whyde:fontSize') || '', 10);
      return Number.isFinite(saved) && saved >= 11 && saved <= 24 ? saved : 14;
    } catch {
      return 14;
    }
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (initialHash.theme) return initialHash.theme;
    try {
      const saved = localStorage.getItem('whyde:theme');
      if (saved === 'light' || saved === 'dark' || saved === 'high-contrast') return saved;
    } catch {}
    return 'dark';
  });
  const [isTerminalMaximized, setIsTerminalMaximized] = useState<boolean>(false);
  const [activeCenterTab, setActiveCenterTab] = useState<'editor' | 'terminal'>('editor');
  const [notice, setNotice] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [jumpTarget, setJumpTarget] = useState<{ line: number; seq: number } | null>(null);
  const [shareRawSnapshotHash, setShareRawSnapshotHash] = useState<string>('');
  const [showAssignments, setShowAssignments] = useState<boolean>(false);
  const [explorerOpen, setExplorerOpen] = useState<boolean>(true);
  const [diagnosticsDismissed, setDiagnosticsDismissed] = useState<boolean>(false);

  const isDraggingSplitterRef = useRef<boolean>(false);
  const autoSaveRef = useRef<AutoSaveManager | null>(null);
  const starterSnapshotRef = useRef<Project | null>(null);

  const activeFile = project.files.find((f) => f.path === activeFilePath) || project.files[0];

  const {
    isRunning,
    executionPhase,
    logs,
    plots,
    pendingStdin,
    handleRun,
    handleSupplyStdin,
    handleStop,
    clearOutput,
    resetForProjectSwitch,
  } = useRunner(project, activeFile);

  // Reset dismissed state whenever a new run begins
  useEffect(() => {
    if (isRunning) {
      setDiagnosticsDismissed(false);
    }
  }, [isRunning]);

  // Sync theme to <html data-theme="...">
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  // Global shortcuts: Ctrl+Shift+P (Command Palette), Ctrl+Shift+F (Global Search), F1 (Shortcuts)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Derive inline editor diagnostics from the most recent run's stderr logs
  const diagnostics: EditorDiagnostic[] = useMemo(() => {
    if (diagnosticsDismissed || logs.length === 0) return [];
    let lastRunStart = 0;
    for (let i = logs.length - 1; i >= 0; i--) {
      if (logs[i].type === 'info' && logs[i].text.includes('Compiling and running')) {
        lastRunStart = i;
        break;
      }
    }
    const latestStderr = logs
      .slice(lastRunStart)
      .filter((l) => l.type === 'stderr')
      .map((l) => l.text)
      .join('');
    if (!latestStderr.trim()) return [];
    return parseDiagnosticsFromStderr(
      latestStderr,
      project.language,
      project.files.map((f) => f.path)
    );
  }, [logs, project.language, project.files, diagnosticsDismissed]);

  const handleToggleLayout = () => {
    setLayoutMode((prev) => {
      const next = prev === 'bottom' ? 'side' : 'bottom';
      try {
        localStorage.setItem('whyde:layoutMode', next);
      } catch {}
      return next;
    });
  };

  const handleFontSizeChange = (nextSize: number) => {
    const clamped = Math.max(11, Math.min(24, nextSize));
    setFontSize(clamped);
    try {
      localStorage.setItem('whyde:fontSize', String(clamped));
    } catch {}
  };

  const applyTheme = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    try {
      localStorage.setItem('whyde:theme', nextTheme);
    } catch {}
    showNotice(`Switched theme to ${nextTheme === 'high-contrast' ? 'High Contrast' : nextTheme === 'light' ? 'Light' : 'Dark'}.`);
  };

  const handleCycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'high-contrast'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    applyTheme(next);
  };

  const handleJumpToFileLine = (targetFile: string, line: number) => {
    handleSelectFile(targetFile);
    setActiveCenterTab('editor');
    setIsTerminalMaximized(false);
    setJumpTarget({ line, seq: Date.now() + Math.random() });
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const refreshSavedProjects = async () => {
    try {
      const list = await repo.list();
      setSavedProjects(list);
    } catch {}
  };

  const syncUrlHash = (overrides: {
    lang?: 'python' | 'java' | 'cpp' | 'javascript';
    blank?: boolean;
    file?: string;
    highlight?: boolean;
    codeSuggest?: boolean;
    hideNewProject?: boolean;
  } = {}) => {
    setUrlHash({
      lang: overrides.lang ?? project.language,
      blank: overrides.blank,
      file: overrides.file ?? activeFilePath,
      highlight: overrides.highlight ?? syntaxColoring,
      codeSuggest: overrides.codeSuggest ?? codeSuggest,
      hideNewProject: overrides.hideNewProject ?? initialHash.hideNewProject,
    });
  };

  const handleSplitterMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingSplitterRef.current = true;
    const startY = e.clientY;
    const startHeight = terminalHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingSplitterRef.current) return;
      const deltaY = moveEvent.clientY - startY;
      const newHeight = Math.max(80, Math.min(window.innerHeight - 150, startHeight - deltaY));
      setTerminalHeight(newHeight);
    };

    const handleMouseUp = () => {
      isDraggingSplitterRef.current = false;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleSideSplitterMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDraggingSplitterRef.current = true;
    const startX = e.clientX;
    const startWidth = terminalWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingSplitterRef.current) return;
      const deltaX = moveEvent.clientX - startX;
      const newWidth = Math.max(240, Math.min(window.innerWidth - 320, startWidth - deltaX));
      setTerminalWidth(newWidth);
    };

    const handleMouseUp = () => {
      isDraggingSplitterRef.current = false;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Initialize storage repository & load last project or fallback to starter
  useEffect(() => {
    const autoSave = new AutoSaveManager(repo, {
      debounceMs: 500,
      onStatusChange: (status: 'saved' | 'saving' | 'error') => {
        setSaveStatus(status);
        if (status === 'saved') refreshSavedProjects();
      },
    });
    autoSaveRef.current = autoSave;

    repo.list().then(async (list) => {
      setSavedProjects(list);
      if (typeof window !== 'undefined' && window.location.hash.includes('#p=v1.')) {
        const importRes = importProjectFromUrlHash(window.location.hash);
        if (importRes.success && importRes.project) {
          starterSnapshotRef.current = {
            ...importRes.project,
            files: importRes.project.files.map((f) => ({ ...f })),
          };
          setProject(importRes.project);
          setActiveFilePath(importRes.project.entrypoint);
          setOpenTabs([importRes.project.entrypoint]);
          const rev = await repo.save(importRes.project);
          autoSave.setInitialRevision(rev);
          refreshSavedProjects();
          return;
        }
      }

      if (initialHash.lang || initialHash.blank) {
        const lang = initialHash.lang || 'python';
        if (!initialHash.blank) {
          const existingForLang = list.find((item) => item.language === lang);
          if (existingForLang) {
            const existing = await repo.get(existingForLang.id);
            if (existing) {
              const targetFile =
                initialHash.file && existing.files.some((f) => f.path === initialHash.file)
                  ? initialHash.file
                  : existing.entrypoint;
              setProject(existing);
              setActiveFilePath(targetFile);
              setOpenTabs([targetFile]);
              const rev = await repo.getRevision(existing.id);
              if (rev) autoSave.setInitialRevision(rev);
              return;
            }
          }
        }
        const hashProj = initialHash.blank ? BLANK_PROJECTS[lang]() : STARTER_PROJECTS[lang]();
        const initialFile = initialHash.file || hashProj.entrypoint;
        setProject(hashProj);
        setActiveFilePath(initialFile);
        setOpenTabs([initialFile]);
        const rev = await repo.save(hashProj);
        autoSave.setInitialRevision(rev);
        refreshSavedProjects();
        return;
      }

      if (list.length > 0) {
        const existing = await repo.get(list[0].id);
        if (existing) {
          setProject(existing);
          setActiveFilePath(existing.entrypoint);
          setOpenTabs([existing.entrypoint]);
          const rev = await repo.getRevision(existing.id);
          if (rev) autoSave.setInitialRevision(rev);
          return;
        }
      }

      const initial = STARTER_PROJECTS.python();
      setProject(initial);
      setActiveFilePath(initial.entrypoint);
      setOpenTabs([initial.entrypoint]);
      const rev = await repo.save(initial);
      autoSave.setInitialRevision(rev);
      refreshSavedProjects();
    });

    return () => {
      autoSave.dispose();
    };
  }, []);

  const handleContentChange = (newContent: string) => {
    const updatedFiles = project.files.map((f) =>
      f.path === activeFile.path ? { ...f, content: newContent } : f
    );
    const updatedProj: Project = {
      ...project,
      files: updatedFiles,
      updatedAt: new Date().toISOString(),
    };
    setProject(updatedProj);
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleAddFile = (path: string) => {
    if (project.files.some((f) => f.path === path)) return;
    const updatedFiles = [...project.files, { path, encoding: 'utf-8' as const, content: '' }];
    const updatedProj = { ...project, files: updatedFiles, updatedAt: new Date().toISOString() };
    setProject(updatedProj);
    setActiveFilePath(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleDeleteFile = (path: string) => {
    const cleanPath = path.replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    const isFolder = !project.files.some((f) => f.path === cleanPath);
    const updatedFiles = isFolder
      ? project.files.filter((f) => !f.path.startsWith(cleanPath + '/'))
      : project.files.filter((f) => f.path !== cleanPath);
    if (updatedFiles.length === 0) return;

    const nextEntrypoint = updatedFiles.some((f) => f.path === project.entrypoint)
      ? project.entrypoint
      : updatedFiles[0].path;
    const updatedProj = {
      ...project,
      entrypoint: nextEntrypoint,
      files: updatedFiles,
      updatedAt: new Date().toISOString(),
    };
    setProject(updatedProj);
    setOpenTabs((prev) => {
      const remaining = prev.filter((p) => updatedFiles.some((f) => f.path === p));
      return remaining.length > 0 ? remaining : [updatedFiles[0].path];
    });
    if (!updatedFiles.some((f) => f.path === activeFilePath)) {
      setActiveFilePath(updatedFiles[0].path);
    }
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleRenameFile = (oldPath: string, newPath: string) => {
    const cleanOld = oldPath.replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    const cleanNew = newPath.replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    if (!cleanNew || cleanOld === cleanNew) return;

    if (project.files.some((f) => f.path === cleanNew)) {
      showNotice(`A file with name "${cleanNew}" already exists.`);
      return;
    }

    let activePathUpdated = activeFilePath;
    let nextEntrypoint = project.entrypoint;
    if (project.entrypoint === cleanOld) {
      nextEntrypoint = cleanNew;
    } else if (project.entrypoint.startsWith(cleanOld + '/')) {
      nextEntrypoint = cleanNew + project.entrypoint.slice(cleanOld.length);
    }

    const updatedFiles = project.files.map((f) => {
      if (f.path === cleanOld) {
        if (activeFilePath === cleanOld) activePathUpdated = cleanNew;
        return { ...f, path: cleanNew };
      }
      if (f.path.startsWith(cleanOld + '/')) {
        const renamedSubPath = cleanNew + f.path.slice(cleanOld.length);
        if (activeFilePath === f.path) activePathUpdated = renamedSubPath;
        return { ...f, path: renamedSubPath };
      }
      return f;
    });

    const updatedProj = {
      ...project,
      entrypoint: nextEntrypoint,
      files: updatedFiles,
      updatedAt: new Date().toISOString(),
    };
    setProject(updatedProj);
    setOpenTabs((prev) =>
      prev.map((p) => {
        if (p === cleanOld) return cleanNew;
        if (p.startsWith(cleanOld + '/')) return cleanNew + p.slice(cleanOld.length);
        return p;
      })
    );
    if (activePathUpdated !== activeFilePath) {
      setActiveFilePath(activePathUpdated);
      syncUrlHash({ file: activePathUpdated });
    }
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleMoveFile = (sourcePath: string, targetDirPath: string) => {
    const cleanSource = sourcePath.replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    const cleanTargetDir = targetDirPath.replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    if (cleanTargetDir === cleanSource || cleanTargetDir.startsWith(cleanSource + '/')) return;

    const fileName = cleanSource.split(/[/\\]+/).pop() || cleanSource;
    const finalNewPath = cleanTargetDir ? `${cleanTargetDir}/${fileName}` : fileName;
    if (finalNewPath === cleanSource) return;
    handleRenameFile(cleanSource, finalNewPath);
  };

  const handleDuplicateFile = (path: string) => {
    const file = project.files.find((f) => f.path === path);
    if (!file) return;

    const extMatch = path.match(/\.([^.]+)$/);
    const ext = extMatch ? `.${extMatch[1]}` : '';
    const base = extMatch ? path.slice(0, -ext.length) : path;

    let copyPath = `${base}_copy${ext}`;
    let counter = 1;
    while (project.files.some((f) => f.path === copyPath)) {
      counter++;
      copyPath = `${base}_copy${counter}${ext}`;
    }

    const updatedFiles = [...project.files, { path: copyPath, encoding: 'utf-8' as const, content: file.content }];
    const updatedProj = { ...project, files: updatedFiles, updatedAt: new Date().toISOString() };
    setProject(updatedProj);
    setActiveFilePath(copyPath);
    setOpenTabs((prev) => (prev.includes(copyPath) ? prev : [...prev, copyPath]));
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleUploadFiles = (uploaded: { path: string; content: string }[]) => {
    if (uploaded.length === 0) return;
    const newFiles = [...project.files];
    let lastPath = activeFilePath;

    for (const item of uploaded) {
      const existingIdx = newFiles.findIndex((f) => f.path === item.path);
      if (existingIdx >= 0) {
        newFiles[existingIdx] = { path: item.path, encoding: 'utf-8', content: item.content };
      } else {
        newFiles.push({ path: item.path, encoding: 'utf-8', content: item.content });
      }
      lastPath = item.path;
    }

    const updatedProj: Project = { ...project, files: newFiles, updatedAt: new Date().toISOString() };
    setProject(updatedProj);
    setActiveFilePath(lastPath);
    setOpenTabs((prev) => (prev.includes(lastPath) ? prev : [...prev, lastPath]));
    autoSaveRef.current?.scheduleSave(updatedProj);
  };

  const handleShareClick = () => {
    const origin = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    const { url } = exportProjectToUrlHash(project, origin);
    const match = url.match(/#p=v1\.([A-Za-z0-9_-]+)/);
    setShareRawSnapshotHash(match ? match[1] : '');
    setShareModalOpen(true);
  };

  const handleNewProject = async (lang: 'python' | 'java' | 'cpp' | 'javascript', blank: boolean = false) => {
    resetForProjectSwitch();
    const newProj = blank ? BLANK_PROJECTS[lang]() : STARTER_PROJECTS[lang]();
    setProject(newProj);
    setActiveFilePath(newProj.entrypoint);
    setOpenTabs([newProj.entrypoint]);
    syncUrlHash({ lang, blank: blank ? true : undefined, file: newProj.entrypoint });
    const rev = await repo.save(newProj);
    autoSaveRef.current?.setInitialRevision(rev);
    refreshSavedProjects();
  };

  const handleSelectSavedProject = async (id: string) => {
    const existing = await repo.get(id);
    if (!existing) return;
    resetForProjectSwitch();
    setProject(existing);
    setActiveFilePath(existing.entrypoint);
    setOpenTabs([existing.entrypoint]);
    const rev = await repo.getRevision(existing.id);
    if (rev) autoSaveRef.current?.setInitialRevision(rev);
    syncUrlHash({ lang: existing.language, file: existing.entrypoint });
  };

  const handleRenameProject = async (newName: string) => {
    const updated = { ...project, name: newName, updatedAt: new Date().toISOString() };
    setProject(updated);
    const rev = await repo.save(updated);
    autoSaveRef.current?.setInitialRevision(rev);
    refreshSavedProjects();
  };

  const handleDeleteSavedProject = async (id: string) => {
    await repo.delete(id);
    refreshSavedProjects();
  };

  const triggerDownload = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadActiveFile = () => {
    const name = activeFile.path.split('/').pop() || 'file.txt';
    triggerDownload(name, activeFile.content);
  };

  const handleExportProjectJson = () => {
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`${safeName || 'project'}.json`, JSON.stringify(project, null, 2), 'application/json');
  };

  const handleDownloadZip = () => {
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const blob = createZipBlob(project.files.map((f) => ({ path: f.path, content: f.content })));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName || 'project'}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`Downloaded ${safeName || 'project'}.zip (${project.files.length} files).`);
  };

  const handleImportProjectJson = async (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const validation = validateProject(parsed);
      if (!validation.success) {
        showNotice(`Invalid project JSON: ${validation.errors[0]}`);
        return;
      }
      resetForProjectSwitch();
      const imported: Project = {
        ...validation.project,
        id: `proj-import-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      setProject(imported);
      setActiveFilePath(imported.entrypoint);
      setOpenTabs([imported.entrypoint]);
      syncUrlHash({ lang: imported.language, file: imported.entrypoint });
      const rev = await repo.save(imported);
      autoSaveRef.current?.setInitialRevision(rev);
      refreshSavedProjects();
      showNotice(`Imported "${imported.name}" successfully.`);
    } catch (err: any) {
      showNotice(`Could not import JSON: ${err?.message || err}`);
    }
  };

  const handleResetToStarter = () => {
    resetForProjectSwitch();
    const baseTemplate =
      starterSnapshotRef.current && starterSnapshotRef.current.id === project.id
        ? starterSnapshotRef.current
        : initialHash.blank
          ? BLANK_PROJECTS[project.language]()
          : STARTER_PROJECTS[project.language]();

    const resetProj: Project = {
      ...project,
      entrypoint: baseTemplate.entrypoint,
      files: baseTemplate.files.map((f) => ({ ...f })),
      updatedAt: new Date().toISOString(),
    };
    setProject(resetProj);
    setActiveFilePath(resetProj.entrypoint);
    setOpenTabs([resetProj.entrypoint]);
    setDiagnosticsDismissed(true);
    autoSaveRef.current?.scheduleSave(resetProj);
    showNotice('Workspace reset to starter code.');
  };

  const handleToggleSyntaxColoring = (enabled: boolean) => {
    setSyntaxColoring(enabled);
    syncUrlHash({ highlight: enabled });
  };

  const handleSelectFile = (path: string) => {
    setActiveFilePath(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    syncUrlHash({ file: path });
  };

  const handleCloseTab = (path: string) => {
    setOpenTabs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p !== path);
      if (activeFilePath === path && next.length > 0) {
        const fallback = next[next.length - 1];
        setActiveFilePath(fallback);
        syncUrlHash({ file: fallback });
      }
      return next;
    });
  };

  const isTerminalActive = activeCenterTab === 'terminal' || isTerminalMaximized;

  const paletteCommands: PaletteCommand[] = useMemo(() => {
    const cmds: PaletteCommand[] = [
      {
        id: 'run',
        category: 'Run',
        label: isRunning ? 'Stop Execution' : 'Run Project',
        shortcut: 'Ctrl+Enter',
        keywords: 'execute start compile',
        action: () => (isRunning ? handleStop() : handleRun()),
      },
      {
        id: 'clear-terminal',
        category: 'Terminal',
        label: 'Clear Terminal Output & Plots',
        keywords: 'reset console',
        action: clearOutput,
      },
      {
        id: 'global-search',
        category: 'Search',
        label: 'Search Across All Project Files',
        shortcut: 'Ctrl+Shift+F',
        keywords: 'find grep workspace',
        action: () => setGlobalSearchOpen(true),
      },
      {
        id: 'toggle-layout',
        category: 'View',
        label: layoutMode === 'side' ? 'Switch to Stacked (Bottom Terminal) Layout' : 'Switch to Side-by-Side Layout',
        keywords: 'split pane',
        action: handleToggleLayout,
      },
      {
        id: 'toggle-explorer',
        category: 'View',
        label: explorerOpen ? 'Hide File Explorer' : 'Show File Explorer',
        keywords: 'sidebar files',
        action: () => setExplorerOpen((p) => !p),
      },
      {
        id: 'toggle-tests',
        category: 'View',
        label: showAssignments ? 'Close Lab & Test Runner' : 'Open Lab & Test Runner',
        keywords: 'assignments grade autograder',
        action: () => setShowAssignments((p) => !p),
      },
      {
        id: 'theme-dark',
        category: 'Theme',
        label: 'Switch Theme: Dark',
        keywords: 'color night',
        action: () => applyTheme('dark'),
      },
      {
        id: 'theme-light',
        category: 'Theme',
        label: 'Switch Theme: Light (Classroom / Projector)',
        keywords: 'color day bright',
        action: () => applyTheme('light'),
      },
      {
        id: 'theme-hc',
        category: 'Theme',
        label: 'Switch Theme: High Contrast (WCAG AAA)',
        keywords: 'accessibility a11y',
        action: () => applyTheme('high-contrast'),
      },
      {
        id: 'font-inc',
        category: 'Editor',
        label: `Increase Font Size (${fontSize}px -> ${Math.min(24, fontSize + 1)}px)`,
        shortcut: 'Ctrl+=',
        action: () => handleFontSizeChange(fontSize + 1),
      },
      {
        id: 'font-dec',
        category: 'Editor',
        label: `Decrease Font Size (${fontSize}px -> ${Math.max(11, fontSize - 1)}px)`,
        shortcut: 'Ctrl+-',
        action: () => handleFontSizeChange(fontSize - 1),
      },
      {
        id: 'share',
        category: 'Project',
        label: 'Share Snapshot Link / Copy LMS Embed <iframe>',
        keywords: 'export url canvas',
        action: handleShareClick,
      },
      {
        id: 'download-zip',
        category: 'Project',
        label: 'Download Entire Project as .zip',
        keywords: 'export archive homework',
        action: handleDownloadZip,
      },
      {
        id: 'reset-starter',
        category: 'Project',
        label: 'Reset Workspace to Starter Code',
        keywords: 'revert restore',
        action: handleResetToStarter,
      },
      {
        id: 'shortcuts',
        category: 'Help',
        label: 'Show Keyboard Shortcuts Reference',
        shortcut: 'F1',
        keywords: 'keys help',
        action: () => setShortcutsOpen(true),
      },
    ];

    for (const f of project.files) {
      cmds.push({
        id: `open-file:${f.path}`,
        category: 'File',
        label: `Open ${f.path}`,
        keywords: f.path,
        action: () => {
          handleSelectFile(f.path);
          setActiveCenterTab('editor');
          setIsTerminalMaximized(false);
        },
      });
    }

    return cmds;
  }, [isRunning, layoutMode, explorerOpen, showAssignments, fontSize, project.files, theme]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
        backgroundColor: '#020617',
      }}
    >
      <Header
        project={project}
        savedProjects={savedProjects}
        saveStatus={saveStatus}
        isRunning={isRunning}
        executionPhase={executionPhase}
        hideNewProject={initialHash.hideNewProject}
        onRun={handleRun}
        onStop={handleStop}
        onNewProject={handleNewProject}
        onSelectSavedProject={handleSelectSavedProject}
        onRenameProject={handleRenameProject}
        onDeleteSavedProject={handleDeleteSavedProject}
        onDownloadActiveFile={handleDownloadActiveFile}
        onDownloadZip={handleDownloadZip}
        onExportProjectJson={handleExportProjectJson}
        onImportProjectJson={handleImportProjectJson}
        onResetToStarter={handleResetToStarter}
        onShare={handleShareClick}
        showAssignments={showAssignments}
        onToggleAssignments={() => setShowAssignments((p) => !p)}
        explorerOpen={explorerOpen}
        onToggleExplorer={() => setExplorerOpen((p) => !p)}
        layoutMode={layoutMode}
        onToggleLayout={handleToggleLayout}
        theme={theme}
        onCycleTheme={handleCycleTheme}
        onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {explorerOpen && (
          <FileTree
            files={project.files}
            activeFile={activeFile.path}
            onSelectFile={(path) => {
              handleSelectFile(path);
              setActiveCenterTab('editor');
              setIsTerminalMaximized(false);
            }}
            onAddFile={handleAddFile}
            onDeleteFile={handleDeleteFile}
            onRenameFile={handleRenameFile}
            onMoveFile={handleMoveFile}
            onDuplicateFile={handleDuplicateFile}
            onUploadFiles={handleUploadFiles}
          />
        )}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          {/* Main Workspace Top Tabs (Open Files / Terminal) */}
          <div
            style={{
              display: 'flex',
              backgroundColor: '#090d16',
              borderBottom: '1px solid #1e293b',
              paddingLeft: '6px',
              overflowX: 'auto',
            }}
          >
            {openTabs
              .filter((tabPath) => project.files.some((f) => f.path === tabPath))
              .map((tabPath) => {
                const isTabActive = !isTerminalActive && tabPath === activeFile.path;
                const tabName = tabPath.split('/').pop() || tabPath;
                return (
                  <div
                    key={tabPath}
                    title={tabPath}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: isTabActive ? '#1e293b' : 'transparent',
                      borderBottom: isTabActive ? '2px solid #38bdf8' : '2px solid transparent',
                    }}
                  >
                    <button
                      onClick={() => {
                        handleSelectFile(tabPath);
                        setActiveCenterTab('editor');
                        setIsTerminalMaximized(false);
                      }}
                      style={{
                        padding: '6px 10px 6px 12px',
                        backgroundColor: 'transparent',
                        color: isTabActive ? '#38bdf8' : '#94a3b8',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tabName}
                    </button>
                    {openTabs.length > 1 && (
                      <button
                        aria-label={`Close ${tabName}`}
                        onClick={() => handleCloseTab(tabPath)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                          padding: '4px 6px 4px 2px',
                          fontSize: '0.75rem',
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            <button
              onClick={() => {
                setActiveCenterTab('terminal');
                setIsTerminalMaximized(true);
              }}
              style={{
                padding: '6px 14px',
                backgroundColor: isTerminalActive ? '#1e293b' : 'transparent',
                color: isTerminalActive ? '#38bdf8' : '#94a3b8',
                border: 'none',
                borderBottom: isTerminalActive ? '2px solid #38bdf8' : '2px solid transparent',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>Terminal Tab</span>
            </button>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: layoutMode === 'side' && !isTerminalActive ? 'row' : 'column',
              overflow: 'hidden',
            }}
          >
            {!isTerminalActive && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
                <Editor
                  filePath={activeFile.path}
                  content={activeFile.content}
                  syntaxColoring={syntaxColoring}
                  onToggleSyntaxColoring={handleToggleSyntaxColoring}
                  showColoringButton={initialHash.highlight !== false}
                  codeSuggest={codeSuggest}
                  onToggleCodeSuggest={(enabled) => {
                    setCodeSuggest(enabled);
                    syncUrlHash({ codeSuggest: enabled });
                  }}
                  showSuggestButton={initialHash.codeSuggest !== false}
                  allFilePaths={project.files.map((f) => f.path)}
                  allFiles={project.files.map((f) => ({ path: f.path, content: f.content }))}
                  diagnostics={diagnostics}
                  onDismissDiagnostics={() => setDiagnosticsDismissed(true)}
                  onJumpToFile={handleJumpToFileLine}
                  jumpTarget={jumpTarget}
                  fontSize={fontSize}
                  onFontSizeChange={handleFontSizeChange}
                  onRun={handleRun}
                  onChange={handleContentChange}
                />
              </div>
            )}

            {!isTerminalActive && layoutMode === 'bottom' && (
              <div
                role="separator"
                aria-orientation="horizontal"
                title="Drag up or down to resize terminal"
                onMouseDown={handleSplitterMouseDown}
                style={{
                  height: '4px',
                  backgroundColor: '#1e293b',
                  cursor: 'row-resize',
                  transition: 'background-color 0.15s ease',
                  userSelect: 'none',
                  zIndex: 10,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#38bdf8')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1e293b')}
              />
            )}

            {!isTerminalActive && layoutMode === 'side' && (
              <div
                role="separator"
                aria-orientation="vertical"
                title="Drag left or right to resize terminal"
                onMouseDown={handleSideSplitterMouseDown}
                style={{
                  width: '4px',
                  backgroundColor: '#1e293b',
                  cursor: 'col-resize',
                  transition: 'background-color 0.15s ease',
                  userSelect: 'none',
                  zIndex: 10,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#38bdf8')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1e293b')}
              />
            )}

            <div
              style={{
                height: isTerminalActive || layoutMode === 'side' ? '100%' : `${terminalHeight}px`,
                width: !isTerminalActive && layoutMode === 'side' ? `${terminalWidth}px` : '100%',
                display: !isTerminalActive && layoutMode === 'bottom' && terminalHeight === 0 ? 'none' : 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                flex: isTerminalActive ? 1 : undefined,
                flexShrink: 0,
              }}
            >
              <XtermTerminal
                logs={logs}
                plots={plots}
                pendingStdin={pendingStdin}
                onSupplyStdin={handleSupplyStdin}
                onClear={clearOutput}
                height="100%"
                width="100%"
                fontSize={fontSize}
                theme={theme}
                layoutMode={layoutMode}
                onToggleLayout={handleToggleLayout}
                isMaximized={isTerminalActive}
                onToggleMaximize={() => {
                  if (isTerminalActive) {
                    setActiveCenterTab('editor');
                    setIsTerminalMaximized(false);
                  } else {
                    setActiveCenterTab('terminal');
                    setIsTerminalMaximized(true);
                  }
                }}
              />
            </div>
          </div>
        </div>
        {showAssignments && (
          <AssignmentPanel project={project} onClose={() => setShowAssignments(false)} />
        )}
      </div>

      {notice && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            backgroundColor: '#1e293b',
            border: '1px solid #f59e0b',
            color: '#fef3c7',
            padding: '10px 16px',
            borderRadius: '6px',
            fontSize: '0.85rem',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.9rem' }}
          >
            ✕
          </button>
        </div>
      )}

      <ShareModal
        isOpen={shareModalOpen}
        project={project}
        snapshotHash={shareRawSnapshotHash}
        initialHighlight={syntaxColoring}
        initialSuggest={codeSuggest}
        initialFile={activeFilePath}
        onClose={() => setShareModalOpen(false)}
      />

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <GlobalSearchModal
        isOpen={globalSearchOpen}
        files={project.files.map((f) => ({ path: f.path, content: f.content }))}
        onSelectMatch={handleJumpToFileLine}
        onClose={() => setGlobalSearchOpen(false)}
      />

      <CommandPaletteModal
        isOpen={commandPaletteOpen}
        commands={paletteCommands}
        onClose={() => setCommandPaletteOpen(false)}
      />
    </div>
  );
};
