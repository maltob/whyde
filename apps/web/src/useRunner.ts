import { useState, useRef } from 'react';
import { Project, ProjectFile } from '@ide/project-model';
import { executeClientSideCode, executeJavaScriptInWorker, terminateJsWorker } from './clientExecutor.js';
import { executePythonInWorker, terminatePythonWorker, PythonWorkerRunHandle } from '@ide/runner-python';
import { compileAndRunCppInWorker, terminateCppWorker } from '@ide/runner-cpp';
import { compileAndRunJavaInWorker, terminateJavaWorker } from '@ide/runner-java';
import { yieldToMainThread } from './yieldHelper.js';

export type LogEntry = { type: 'stdout' | 'stderr' | 'info'; text: string };

export function useRunner(project: Project, activeFile: ProjectFile) {
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [executionPhase, setExecutionPhase] = useState<'idle' | 'compiling' | 'running'>('idle');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [plots, setPlots] = useState<string[]>([]);
  const [pendingStdin, setPendingStdin] = useState<{ requestId: string; prompt?: string } | null>(null);
  const [, setSuppliedInputs] = useState<string[]>([]);
  const suppliedInputsRef = useRef<string[]>([]);

  const lastOutputLengthRef = useRef<number>(0);
  const compiledWasmRef = useRef<Uint8Array | null>(null);
  const activeRunIdRef = useRef<number>(0);
  const runStartTimeRef = useRef<number>(0);
  const pythonRunHandleRef = useRef<PythonWorkerRunHandle | null>(null);

  const appendLog = (entry: LogEntry) => {
    setLogs((prev) => [...prev, entry]);
  };

  const formatDuration = (ms: number): string => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const finishRun = (exitCode: number) => {
    const elapsed = runStartTimeRef.current > 0 ? Date.now() - runStartTimeRef.current : 0;
    const timingSuffix = elapsed > 0 ? ` in ${formatDuration(elapsed)}` : '';
    appendLog({ type: 'info', text: `[Browser IDE] Program completed with exit code ${exitCode}${timingSuffix}.\n` });
    setPendingStdin(null);
    setExecutionPhase('idle');
    setIsRunning(false);
  };

  const failRun = (err: unknown) => {
    appendLog({ type: 'stderr', text: `[Browser IDE Error] ${(err as any)?.message || err}\n` });
    setPendingStdin(null);
    setExecutionPhase('idle');
    setIsRunning(false);
  };

  const clearOutput = () => {
    setLogs([]);
    setPlots([]);
  };

  const resetForProjectSwitch = () => {
    activeRunIdRef.current++;
    if (pythonRunHandleRef.current) {
      pythonRunHandleRef.current.stop();
      pythonRunHandleRef.current = null;
    }
    terminatePythonWorker();
    terminateCppWorker();
    terminateJsWorker();
    terminateJavaWorker();
    setLogs([]);
    setPlots([]);
    setPendingStdin(null);
    suppliedInputsRef.current = [];
    setSuppliedInputs([]);
    setIsRunning(false);
    setExecutionPhase('idle');
  };

  const handleRun = async () => {
    if (isRunning) return;
    const runId = ++activeRunIdRef.current;
    runStartTimeRef.current = Date.now();
    const entryFile = project.files.find((f) => f.path === project.entrypoint) || activeFile;

    setIsRunning(true);
    setExecutionPhase(project.language === 'cpp' ? 'compiling' : 'running');
    setPendingStdin(null);
    suppliedInputsRef.current = [];
    setSuppliedInputs([]);
    lastOutputLengthRef.current = 0;
    appendLog({ type: 'info', text: `[Browser IDE] Compiling and running ${project.language} (${entryFile.path})...\n` });

    await yieldToMainThread();
    if (activeRunIdRef.current !== runId) return;

    if (project.language === 'python') {
      const localPyodideUrl =
        typeof window !== 'undefined'
          ? window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '/') + 'pyodide/'
          : undefined;
      const handle = executePythonInWorker(project, {
        indexURL: localPyodideUrl,
        stdin: undefined,
        onStdout: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stdout', text });
        },
        onStderr: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stderr', text });
        },
        onPlot: (dataUrl) => {
          if (activeRunIdRef.current === runId) setPlots((prev) => [...prev, dataUrl]);
        },
        onStdinRequest: (reqId, prompt) => {
          if (activeRunIdRef.current === runId) {
            setPendingStdin({ requestId: reqId, prompt: prompt || 'Enter input: ' });
          }
        },
      });
      pythonRunHandleRef.current = handle;
      handle.promise.then(
        (res) => {
          if (activeRunIdRef.current !== runId) return;
          pythonRunHandleRef.current = null;
          finishRun(res.exitCode);
        },
        (err) => {
          if (activeRunIdRef.current !== runId) return;
          pythonRunHandleRef.current = null;
          failRun(err);
        }
      );
      return;
    }

    if (project.language === 'cpp') {
      compiledWasmRef.current = null;
      const filesMap: Record<string, string> = {};
      for (const f of project.files) {
        filesMap[f.path] = f.content;
      }

      compileAndRunCppInWorker({
        files: filesMap,
        standard: 'c++17',
        stdin: undefined,
        onInfo: (text) => {
          if (activeRunIdRef.current !== runId) return;
          if (text.includes('Executing WASI binary') || text.includes('Using cached')) {
            setExecutionPhase('running');
          }
          appendLog({ type: 'info', text });
        },
        onStdout: (text) => {
          if (activeRunIdRef.current !== runId) return;
          lastOutputLengthRef.current += text.length;
          appendLog({ type: 'stdout', text });
        },
        onStderr: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stderr', text });
        },
        onEvent: (event) => {
          if (activeRunIdRef.current === runId && event.type === 'stdin-request') {
            setPendingStdin({ requestId: event.requestId, prompt: event.prompt || 'Enter input: ' });
          }
        },
      }).then(
        (res) => {
          if (activeRunIdRef.current !== runId) return;
          if (res.compiledWasm) compiledWasmRef.current = res.compiledWasm;
          if (res.requiresStdin) {
            setPendingStdin({
              requestId: res.requiresStdin.requestId,
              prompt: res.requiresStdin.prompt || 'Enter input: ',
            });
          } else {
            finishRun(res.exitCode);
          }
        },
        (err) => {
          if (activeRunIdRef.current === runId) failRun(err);
        }
      );
      return;
    }

    if (project.language === 'java') {
      compileAndRunJavaInWorker(project, {
        stdin: undefined,
        onStdout: (text) => {
          if (activeRunIdRef.current !== runId) return;
          lastOutputLengthRef.current += text.length;
          appendLog({ type: 'stdout', text });
        },
        onStderr: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stderr', text });
        },
        onPlot: (dataUrl) => {
          if (activeRunIdRef.current === runId) setPlots((prev) => [...prev, dataUrl]);
        },
        onEvent: (event) => {
          if (activeRunIdRef.current === runId && event.type === 'stdin-request') {
            setPendingStdin({ requestId: event.requestId, prompt: event.prompt || 'Enter input: ' });
          }
        },
      }).then(
        (res) => {
          if (activeRunIdRef.current !== runId) return;
          if (res.requiresStdin) {
            setPendingStdin({
              requestId: res.requiresStdin.requestId,
              prompt: res.requiresStdin.prompt || 'Enter input: ',
            });
          } else {
            finishRun(res.exitCode);
          }
        },
        (err) => {
          if (activeRunIdRef.current === runId) failRun(err);
        }
      );
      return;
    }

    if (project.language === 'javascript') {
      executeJavaScriptInWorker(entryFile.content, undefined, project.files).then(
        (result) => {
          if (activeRunIdRef.current !== runId) return;
          if (result.stderr) appendLog({ type: 'stderr', text: result.stderr });
          if (result.stdout) {
            const newSegment = result.stdout.slice(lastOutputLengthRef.current);
            lastOutputLengthRef.current = result.stdout.length;
            if (newSegment) appendLog({ type: 'stdout', text: newSegment });
          }
          if (result.requiresStdin) {
            setPendingStdin({ requestId: result.requiresStdin.requestId, prompt: result.requiresStdin.prompt });
          } else {
            finishRun(result.exitCode);
          }
        },
        (err) => {
          if (activeRunIdRef.current === runId) failRun(err);
        }
      );
      return;
    }

    setTimeout(() => {
      if (activeRunIdRef.current !== runId) return;
      const result = executeClientSideCode(project.language, entryFile.content, undefined, project.files);
      if (result.stderr) {
        appendLog({ type: 'stderr', text: result.stderr });
        setExecutionPhase('idle');
        setIsRunning(false);
        return;
      }
      if (result.stdout) {
        const newSegment = result.stdout.slice(lastOutputLengthRef.current);
        lastOutputLengthRef.current = result.stdout.length;
        if (newSegment) appendLog({ type: 'stdout', text: newSegment });
      }
      if (result.requiresStdin) {
        setPendingStdin({ requestId: result.requiresStdin.requestId, prompt: result.requiresStdin.prompt });
      } else {
        finishRun(result.exitCode);
      }
    }, 200);
  };

  const handleSupplyStdin = (requestId: string, input: string) => {
    const runId = activeRunIdRef.current;
    const nextInputs = [...suppliedInputsRef.current, input];
    suppliedInputsRef.current = nextInputs;
    setSuppliedInputs(nextInputs);
    setPendingStdin(null);

    if (project.language === 'python' && pythonRunHandleRef.current) {
      appendLog({ type: 'stdout', text: input + '\n' });
      pythonRunHandleRef.current.supplyInput(requestId, input);
      return;
    }

    if (project.language === 'cpp') {
      const filesMap: Record<string, string> = {};
      for (const f of project.files) {
        filesMap[f.path] = f.content;
      }

      let runOutput = '';
      compileAndRunCppInWorker({
        files: filesMap,
        standard: 'c++17',
        stdin: nextInputs.join('\n'),
        compiledWasm: compiledWasmRef.current || undefined,
        onStdout: (text) => {
          runOutput += text;
        },
        onStderr: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stderr', text });
        },
        onEvent: (event) => {
          if (activeRunIdRef.current === runId && event.type === 'stdin-request') {
            setPendingStdin({ requestId: event.requestId, prompt: event.prompt || 'Enter input: ' });
          }
        },
      }).then(
        (res) => {
          if (activeRunIdRef.current !== runId) return;
          if (res.compiledWasm) compiledWasmRef.current = res.compiledWasm;
          const newSegment = runOutput.slice(lastOutputLengthRef.current);
          lastOutputLengthRef.current = runOutput.length;
          if (newSegment) appendLog({ type: 'stdout', text: newSegment });
          if (res.requiresStdin) {
            setPendingStdin({
              requestId: res.requiresStdin.requestId,
              prompt: res.requiresStdin.prompt || 'Enter input: ',
            });
          } else {
            finishRun(res.exitCode);
          }
        },
        (err) => {
          if (activeRunIdRef.current === runId) failRun(err);
        }
      );
      return;
    }

    if (project.language === 'java') {
      let runOutput = '';
      compileAndRunJavaInWorker(project, {
        stdin: nextInputs.join('\n'),
        onStdout: (text) => {
          runOutput += text;
        },
        onStderr: (text) => {
          if (activeRunIdRef.current === runId) appendLog({ type: 'stderr', text });
        },
        onPlot: (dataUrl) => {
          if (activeRunIdRef.current === runId) setPlots((prev) => [...prev, dataUrl]);
        },
        onEvent: (event) => {
          if (activeRunIdRef.current === runId && event.type === 'stdin-request') {
            setPendingStdin({ requestId: event.requestId, prompt: event.prompt || 'Enter input: ' });
          }
        },
      }).then(
        (res) => {
          if (activeRunIdRef.current !== runId) return;
          const newSegment = runOutput.slice(lastOutputLengthRef.current);
          lastOutputLengthRef.current = runOutput.length;
          if (newSegment) appendLog({ type: 'stdout', text: newSegment });
          if (res.requiresStdin) {
            setPendingStdin({
              requestId: res.requiresStdin.requestId,
              prompt: res.requiresStdin.prompt || 'Enter input: ',
            });
          } else {
            finishRun(res.exitCode);
          }
        },
        (err) => {
          if (activeRunIdRef.current === runId) failRun(err);
        }
      );
      return;
    }

    const entryFile = project.files.find((f) => f.path === project.entrypoint) || activeFile;
    if (project.language === 'javascript') {
      executeJavaScriptInWorker(entryFile.content, nextInputs, project.files).then((result) => {
        if (activeRunIdRef.current !== runId) return;
        if (result.stdout) {
          const newSegment = result.stdout.slice(lastOutputLengthRef.current);
          lastOutputLengthRef.current = result.stdout.length;
          if (newSegment) appendLog({ type: 'stdout', text: newSegment });
        }
        if (result.stderr) appendLog({ type: 'stderr', text: result.stderr });
        if (result.requiresStdin) {
          setPendingStdin({ requestId: result.requiresStdin.requestId, prompt: result.requiresStdin.prompt });
        } else {
          finishRun(result.exitCode);
        }
      });
      return;
    }

    const result = executeClientSideCode(project.language, entryFile.content, nextInputs, project.files);
    if (result.stdout) {
      const newSegment = result.stdout.slice(lastOutputLengthRef.current);
      lastOutputLengthRef.current = result.stdout.length;
      if (newSegment) appendLog({ type: 'stdout', text: newSegment });
    }
    if (result.stderr) appendLog({ type: 'stderr', text: result.stderr });
    if (result.requiresStdin) {
      setPendingStdin({ requestId: result.requiresStdin.requestId, prompt: result.requiresStdin.prompt });
    } else {
      finishRun(result.exitCode);
    }
  };

  const handleStop = () => {
    activeRunIdRef.current++;
    if (pythonRunHandleRef.current) {
      pythonRunHandleRef.current.stop();
      pythonRunHandleRef.current = null;
    }
    terminatePythonWorker();
    terminateCppWorker();
    terminateJsWorker();
    terminateJavaWorker();
    setIsRunning(false);
    setExecutionPhase('idle');
    setPendingStdin(null);
    appendLog({ type: 'stderr', text: '[Browser IDE] Execution cancelled by user.\n' });
  };

  return {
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
  };
}
