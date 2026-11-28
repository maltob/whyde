import { executeClientSideCode } from './clientExecutor.js';

self.onmessage = (event: MessageEvent<any>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'run-js') return;

  try {
    const filesCopy = Array.isArray(msg.files)
      ? msg.files.map((f: { path: string; content: string }) => ({ path: f.path, content: f.content }))
      : [];
    const result = executeClientSideCode('javascript', msg.code, msg.stdin, filesCopy);
    (self as any).postMessage({
      type: 'result',
      result,
    });
  } catch (err: any) {
    (self as any).postMessage({
      type: 'result',
      result: {
        stdout: '',
        stderr: `Runtime Error: ${err?.message || err}\n`,
        exitCode: 1,
      },
    });
  }
};
