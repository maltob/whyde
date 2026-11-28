import { compileAndRunCpp } from './compiler.js';

self.onmessage = async (event: MessageEvent<any>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'compile-and-run-direct') {
    try {
      const res = await compileAndRunCpp({
        files: msg.files,
        standard: msg.standard || 'c++17',
        stdin: msg.stdin,
        compiledWasm: msg.compiledWasm,
        onInfo: (text) => (self as any).postMessage({ type: 'info', text }),
        onStdout: (text) => (self as any).postMessage({ type: 'stdout', text }),
        onStderr: (text) => (self as any).postMessage({ type: 'stderr', text }),
        onEvent: (ev) => {
          if (ev.type === 'stdin-request') {
            (self as any).postMessage(ev);
          }
        },
      });
      (self as any).postMessage({ type: 'result', res });
    } catch (err: any) {
      (self as any).postMessage({
        type: 'stderr',
        text: `[C++ Worker Error] ${err?.message || err}\n`,
      });
      (self as any).postMessage({
        type: 'result',
        res: { exitCode: 1 },
      });
    }
    return;
  }

  if (msg.type === 'compile-and-run' && msg.request) {
    const startTime = Date.now();
    const files: Record<string, string> = {};
    for (const f of msg.request.project.files) {
      files[f.path] = f.content;
    }
    try {
      const res = await compileAndRunCpp({
        files,
        standard: 'c++17',
        stdin: msg.request.stdin,
        onInfo: (text) => (self as any).postMessage({ type: 'stdout', text }),
        onStdout: (text) => (self as any).postMessage({ type: 'stdout', text }),
        onStderr: (text) => (self as any).postMessage({ type: 'stderr', text }),
        onEvent: (ev) => {
          if (ev.type === 'stdin-request') {
            (self as any).postMessage(ev);
          }
        },
      });
      if (!res.requiresStdin) {
        (self as any).postMessage({
          type: 'complete',
          exitCode: res.exitCode,
          durationMs: Date.now() - startTime,
          reason: res.exitCode === 0 ? 'success' : 'exception',
        });
      }
    } catch (err: any) {
      (self as any).postMessage({ type: 'stderr', text: `${err?.message || err}\n` });
      (self as any).postMessage({
        type: 'complete',
        exitCode: 1,
        durationMs: Date.now() - startTime,
        reason: 'exception',
      });
    }
  }
};
