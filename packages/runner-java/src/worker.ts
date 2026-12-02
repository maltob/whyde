import { compileAndRunJava } from './compiler.js';

self.onmessage = async (event: MessageEvent<any>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'run-java') return;

  try {
    const res = await compileAndRunJava(msg.project, {
      stdin: msg.stdin,
      onStdout: (text) => (self as any).postMessage({ type: 'stdout', text }),
      onStderr: (text) => (self as any).postMessage({ type: 'stderr', text }),
      onPlot: (dataUrl) => (self as any).postMessage({ type: 'plot', dataUrl }),
      onEvent: (ev) => {
        if (ev.type === 'stdin-request' || ev.type === 'diagnostic') {
          (self as any).postMessage(ev);
        }
      },
    });
    (self as any).postMessage({ type: 'result', res });
  } catch (err: any) {
    (self as any).postMessage({
      type: 'stderr',
      text: `[Java Worker Error] ${err?.message || err}\n`,
    });
    (self as any).postMessage({
      type: 'result',
      res: {
        stdout: '',
        stderr: String(err?.message || err),
        exitCode: 1,
        durationMs: 0,
      },
    });
  }
};
