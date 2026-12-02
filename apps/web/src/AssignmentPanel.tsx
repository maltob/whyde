import React, { useState, useMemo, useRef } from 'react';
import {
  AssignmentPackage,
  AssignmentPackageSchema,
  LocalGradingReport,
  runLocalAssignmentEvaluation,
} from '@ide/assignments';
import { Project } from '@ide/project-model';
import { LanguageId, RuntimeEvent, RuntimeProbeResult, RuntimeProvider, RunRequest } from '@ide/execution-contracts';
import { executePythonInWorker } from '@ide/runner-python';
import { compileAndRunCppInWorker } from '@ide/runner-cpp';
import { compileAndRunJavaInWorker } from '@ide/runner-java';
import { executeJavaScriptInWorker } from './clientExecutor.js';
import { CheckCircle2, XCircle, Play, Upload, X, HelpCircle, BookOpen } from 'lucide-react';

const SAMPLE_ASSIGNMENTS: Record<LanguageId, AssignmentPackage> = {
  python: {
    schemaVersion: 1,
    kind: 'browser-ide-assignment',
    id: 'sample-py-greeter',
    version: 1,
    title: 'Lab 1: Interactive Greeter (Python)',
    language: 'python',
    minimumRuntime: '3.14',
    maxPoints: 20,
    instructionsMarkdown:
      'Read a name from standard input using `input()` and print `Welcome, <name>!` to standard output.',
    tests: [
      {
        id: 'test-alice',
        type: 'stdin-stdout',
        stdin: 'Alice',
        expectedStdout: 'Hello from Python 3.14.2!\nWhat is your name? Welcome, Alice!\n',
        points: 10,
        normalization: 'trim-whitespace',
        visibility: 'public',
      },
      {
        id: 'test-hidden-bob',
        type: 'stdin-stdout',
        stdin: 'Bob',
        expectedStdout: 'Hello from Python 3.14.2!\nWhat is your name? Welcome, Bob!\n',
        points: 10,
        normalization: 'trim-whitespace',
        visibility: 'hidden',
      },
    ],
    rubric: [],
    hints: [{ id: 'h1', text: 'Use f"Welcome, {name}!" to match the expected greeting.' }],
    attemptPolicy: { allowResubmission: true },
    feedbackPolicy: { showTests: true, showExpectedOutput: true },
  },
  java: {
    schemaVersion: 1,
    kind: 'browser-ide-assignment',
    id: 'sample-java-greeter',
    version: 1,
    title: 'Lab 1: Scanner Greeter (Java)',
    language: 'java',
    minimumRuntime: '11',
    maxPoints: 20,
    instructionsMarkdown:
      'Use `Scanner(System.in)` to read a line of input and print `Hi <name>!`.',
    tests: [
      {
        id: 'test-ada',
        type: 'stdin-stdout',
        stdin: 'Ada',
        expectedStdout: 'Hello from Java 11+!\nEnter your name: Hi Ada!',
        points: 10,
        normalization: 'trim-whitespace',
        visibility: 'public',
      },
      {
        id: 'test-hidden-alan',
        type: 'stdin-stdout',
        stdin: 'Alan',
        expectedStdout: 'Hello from Java 11+!\nEnter your name: Hi Alan!',
        points: 10,
        normalization: 'trim-whitespace',
        visibility: 'hidden',
      },
    ],
    rubric: [],
    hints: [{ id: 'h1', text: 'Check scanner.hasNextLine() before calling scanner.nextLine().' }],
    attemptPolicy: { allowResubmission: true },
    feedbackPolicy: { showTests: true, showExpectedOutput: true },
  },
  cpp: {
    schemaVersion: 1,
    kind: 'browser-ide-assignment',
    id: 'sample-cpp-greeter',
    version: 1,
    title: 'Lab 1: Standard I/O (C++)',
    language: 'cpp',
    minimumRuntime: 'c++17',
    maxPoints: 20,
    instructionsMarkdown:
      'Read a language token with `std::cin >> lang` and print `Awesome! <lang> is great.`',
    tests: [
      {
        id: 'test-rust',
        type: 'stdin-stdout',
        stdin: 'C++',
        expectedStdout: 'Hello from C++17+!\nEnter your favorite programming language: Awesome! C++ is great.\nGreetings from C++ helper!',
        points: 20,
        normalization: 'trim-whitespace',
        visibility: 'public',
      },
    ],
    rubric: [],
    hints: [{ id: 'h1', text: 'Ensure helper.hpp is included so greet() runs.' }],
    attemptPolicy: { allowResubmission: true },
    feedbackPolicy: { showTests: true, showExpectedOutput: true },
  },
  javascript: {
    schemaVersion: 1,
    kind: 'browser-ide-assignment',
    id: 'sample-js-arrays',
    version: 1,
    title: 'Lab 1: Array Squares (JavaScript)',
    language: 'javascript',
    minimumRuntime: 'ES2024',
    maxPoints: 20,
    instructionsMarkdown:
      'Compute the squared values of `[10, 20, 30, 40, 50]` and log the total sum (`5500`).',
    tests: [
      {
        id: 'test-sum',
        type: 'stdin-stdout',
        stdin: '',
        expectedStdout:
          'Hello from in-browser JavaScript!\nSquared numbers: [100,400,900,1600,2500]\nTotal sum: 5500',
        points: 20,
        normalization: 'trim-whitespace',
        visibility: 'public',
      },
    ],
    rubric: [],
    hints: [{ id: 'h1', text: 'Use .map(x => x * x) and .reduce((acc, curr) => acc + curr, 0).' }],
    attemptPolicy: { allowResubmission: true },
    feedbackPolicy: { showTests: true, showExpectedOutput: true },
  },
};

function createBrowserEvaluationProvider(language: LanguageId): RuntimeProvider {
  return {
    id: `eval-${language}`,
    language,
    async probe(): Promise<RuntimeProbeResult> {
      return { available: true, versions: ['latest'] };
    },
    async prepare() {},
    async supplyInput() {},
    async stop() {},
    async dispose() {},
    async run(request: RunRequest, onEvent: (event: RuntimeEvent) => void): Promise<void> {
      const start = Date.now();
      const projWithKind = { ...request.project, kind: 'browser-ide-project' as const };
      const stdinStr = request.stdin || '';

      if (language === 'python') {
        const localPyodideUrl =
          typeof window !== 'undefined'
            ? window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '/') + 'pyodide/'
            : undefined;
        const handle = executePythonInWorker(projWithKind, {
          indexURL: localPyodideUrl,
          stdin: stdinStr,
          onStdout: (text) => onEvent({ type: 'stdout', text }),
          onStderr: (text) => onEvent({ type: 'stderr', text }),
          onStdinRequest: (requestId) => {
            handle.supplyInput(requestId, stdinStr);
          },
        });
        const res = await handle.promise;
        onEvent({
          type: 'complete',
          exitCode: res.exitCode,
          durationMs: Date.now() - start,
          reason: res.exitCode === 0 ? 'success' : 'exception',
        });
        return;
      }

      if (language === 'cpp') {
        const filesMap: Record<string, string> = {};
        for (const f of projWithKind.files) filesMap[f.path] = f.content;
        const res = await compileAndRunCppInWorker({
          files: filesMap,
          standard: 'c++17',
          stdin: stdinStr,
          onStdout: (text) => onEvent({ type: 'stdout', text }),
          onStderr: (text) => onEvent({ type: 'stderr', text }),
        });
        onEvent({
          type: 'complete',
          exitCode: res.exitCode,
          durationMs: Date.now() - start,
          reason: res.exitCode === 0 ? 'success' : 'exception',
        });
        return;
      }

      if (language === 'java') {
        const res = await compileAndRunJavaInWorker(projWithKind, {
          stdin: stdinStr,
          onStdout: (text) => onEvent({ type: 'stdout', text }),
          onStderr: (text) => onEvent({ type: 'stderr', text }),
        });
        onEvent({
          type: 'complete',
          exitCode: res.exitCode,
          durationMs: Date.now() - start,
          reason: res.exitCode === 0 ? 'success' : 'exception',
        });
        return;
      }

      const entryFile = projWithKind.files.find((f: any) => f.path === projWithKind.entrypoint) || projWithKind.files[0];
      const res = await executeJavaScriptInWorker(entryFile?.content || '', stdinStr, projWithKind.files);
      if (res.stdout) onEvent({ type: 'stdout', text: res.stdout });
      if (res.stderr) onEvent({ type: 'stderr', text: res.stderr });
      onEvent({
        type: 'complete',
        exitCode: res.exitCode,
        durationMs: Date.now() - start,
        reason: res.exitCode === 0 ? 'success' : 'exception',
      });
    },
  };
}

interface AssignmentPanelProps {
  project: Project;
  onClose: () => void;
}

export const AssignmentPanel: React.FC<AssignmentPanelProps> = ({ project, onClose }) => {
  const [customAssignment, setCustomAssignment] = useState<AssignmentPackage | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [report, setReport] = useState<LocalGradingReport | null>(null);
  const [showHints, setShowHints] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const assignment = useMemo(() => {
    if (customAssignment && customAssignment.language === project.language) {
      return customAssignment;
    }
    return SAMPLE_ASSIGNMENTS[project.language as LanguageId] || SAMPLE_ASSIGNMENTS.python;
  }, [customAssignment, project.language]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = AssignmentPackageSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        setImportError('Invalid AssignmentPackage JSON: ' + parsed.error.issues[0]?.message);
        return;
      }
      setCustomAssignment(parsed.data);
      setReport(null);
    } catch (err: any) {
      setImportError(err?.message || 'Failed to parse JSON file');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunTests = async () => {
    if (isGrading) return;
    setIsGrading(true);
    setReport(null);
    try {
      const provider = createBrowserEvaluationProvider(assignment.language);
      const res = await runLocalAssignmentEvaluation(assignment, project, provider);
      setReport(res);
    } finally {
      setIsGrading(false);
    }
  };

  return (
    <aside
      aria-label="Assignment & Tests"
      style={{
        width: '340px',
        flexShrink: 0,
        backgroundColor: '#0f172a',
        borderLeft: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        color: '#e2e8f0',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.88rem', color: '#38bdf8' }}>
          <BookOpen size={15} />
          <span>Lab &amp; Tests</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Load AssignmentPackage JSON"
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              borderRadius: '4px',
              padding: '3px 8px',
              fontSize: '0.72rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Upload size={11} />
            Load JSON
          </button>
          <button
            type="button"
            aria-label="Close Lab Panel"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px' }}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {importError && (
          <div style={{ padding: '8px 10px', backgroundColor: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', borderRadius: '4px', fontSize: '0.75rem', color: '#fca5a5' }}>
            {importError}
          </div>
        )}

        <div>
          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#f8fafc', marginBottom: '6px' }}>
            {assignment.title}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
            {assignment.instructionsMarkdown}
          </div>
        </div>

        {assignment.hints.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowHints((p) => !p)}
              style={{
                background: 'none',
                border: 'none',
                color: '#38bdf8',
                cursor: 'pointer',
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: 0,
              }}
            >
              <HelpCircle size={13} />
              <span>{showHints ? 'Hide Hints' : `Show Hints (${assignment.hints.length})`}</span>
            </button>
            {showHints && (
              <ul style={{ margin: '6px 0 0 16px', padding: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                {assignment.hints.map((h) => (
                  <li key={h.id}>{h.text}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleRunTests}
          disabled={isGrading}
          style={{
            backgroundColor: isGrading ? '#0369a1' : '#16a34a',
            color: '#ffffff',
            border: 'none',
            borderRadius: '5px',
            padding: '8px 12px',
            fontWeight: 600,
            fontSize: '0.82rem',
            cursor: isGrading ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          <Play size={14} />
          <span>{isGrading ? 'Running Tests...' : `Run Tests (${assignment.tests.length})`}</span>
        </button>

        {report && (
          <div
            style={{
              backgroundColor: '#090d16',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Score</span>
              <span
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: report.autoTestScore === report.maxAutoScore ? '#4ade80' : '#fbbf24',
                }}
              >
                {report.autoTestScore} / {report.maxAutoScore} pts
              </span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{report.disclaimer}</div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.05em' }}>
            TEST CASES
          </div>
          {assignment.tests.map((t) => {
            const res = report?.testResults.find((r) => r.testId === t.id);
            return (
              <div
                key={t.id}
                style={{
                  backgroundColor: '#090d16',
                  border: `1px solid ${res ? (res.passed ? '#166534' : '#991b1b') : '#1e293b'}`,
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '0.78rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                    {res ? (
                      res.passed ? (
                        <CheckCircle2 size={14} color="#4ade80" />
                      ) : (
                        <XCircle size={14} color="#f87171" />
                      )
                    ) : null}
                    <span>{t.id}</span>
                    {t.visibility === 'hidden' && (
                      <span style={{ fontSize: '0.65rem', padding: '1px 5px', borderRadius: '3px', backgroundColor: '#1e293b', color: '#94a3b8' }}>
                        hidden
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    {res ? `${res.pointsAwarded}/${t.points} pts` : `${t.points} pts`}
                  </span>
                </div>

                {t.visibility === 'public' && (
                  <div style={{ color: '#94a3b8', fontSize: '0.72rem', marginTop: '4px' }}>
                    {t.stdin && (
                      <div>
                        <strong>stdin:</strong> <code>{JSON.stringify(t.stdin)}</code>
                      </div>
                    )}
                    {res && !res.passed && (
                      <div style={{ marginTop: '4px', color: '#fca5a5', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        <div><strong>Expected:</strong> {t.expectedStdout}</div>
                        <div><strong>Actual:</strong> {res.actualStdout || '(empty)'}</div>
                        {res.error && <div><strong>Error:</strong> {res.error}</div>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
