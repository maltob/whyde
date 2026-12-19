import { describe, it, expect } from 'vitest';
import { FileUndoStack } from './editorHistory.js';

describe('FileUndoStack', () => {
  it('supports multi-step undo and redo preserving cursor positions', () => {
    const stack = new FileUndoStack('v0');
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);

    stack.push('v1', 2);
    stack.push('v2', 4);
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);

    const u1 = stack.undo();
    expect(u1).toEqual({ content: 'v1', cursor: 2 });
    expect(stack.canRedo()).toBe(true);

    const u2 = stack.undo();
    expect(u2).toEqual({ content: 'v0', cursor: 0 });
    expect(stack.canUndo()).toBe(false);

    const r1 = stack.redo();
    expect(r1).toEqual({ content: 'v1', cursor: 2 });

    // New edit clears redo branch
    stack.push('v1-branch', 9);
    expect(stack.canRedo()).toBe(false);
    expect(stack.getCurrent()).toEqual({ content: 'v1-branch', cursor: 9 });
  });
});
