import { executePythonInPyodide } from './pyodideRunner.js';
import { MainToWorkerMessage } from './index.js';

const pendingStdinResolvers = new Map<string, (text: string) => void>();

self.onmessage = async (event: MessageEvent<MainToWorkerMessage>) => {
  const msg = event.data;

  if (msg.type === 'stdin-response') {
    const resolver = pendingStdinResolvers.get(msg.requestId);
    if (resolver) {
      pendingStdinResolvers.delete(msg.requestId);
      resolver(msg.text);
    }
    return;
  }

  if (msg.type === 'stop') {
    for (const [, resolver] of pendingStdinResolvers) {
      try {
        resolver('');
      } catch {}
    }
    pendingStdinResolvers.clear();
    return;
  }

  if (msg.type === 'run') {
    const request = msg.request;
    try {
      await executePythonInPyodide(request.project, {
        indexURL: msg.indexURL,
        stdin: request.stdin,
        onStdout: (text) => {
          (self as any).postMessage({ type: 'stdout', text });
        },
        onStderr: (text) => {
          (self as any).postMessage({ type: 'stderr', text });
        },
        onPlot: (dataUrl) => {
          (self as any).postMessage({ type: 'plot', dataUrl });
        },
        requestStdin: (prompt) => {
          return new Promise<string>((resolve) => {
            const requestId = `py-stdin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            pendingStdinResolvers.set(requestId, resolve);
            (self as any).postMessage({
              type: 'stdin-request',
              requestId,
              prompt: prompt || 'Enter input: ',
            });
          });
        },
        onEvent: (ev) => {
          if (ev.type === 'complete' || ev.type === 'diagnostic') {
            (self as any).postMessage(ev);
          }
        },
      });
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      (self as any).postMessage({ type: 'stderr', text: errMsg + '\n' });
      (self as any).postMessage({
        type: 'complete',
        exitCode: 1,
        durationMs: 0,
        reason: 'exception',
      });
    }
  }
};
