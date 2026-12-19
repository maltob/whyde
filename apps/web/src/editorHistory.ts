/**
 * Per-file Undo / Redo snapshot stack for controlled code editors.
 * Ensures programmatic edits (Tab indent, Ctrl+/ comment, Format Code, Replace All,
 * auto-closing brackets, autocomplete) never wipe out the user's undo history.
 */

export interface EditorHistorySnapshot {
  content: string;
  cursor: number;
}

export class FileUndoStack {
  private past: EditorHistorySnapshot[] = [];
  private future: EditorHistorySnapshot[] = [];
  private current: EditorHistorySnapshot;
  private maxEntries: number;

  constructor(initialContent: string, maxEntries = 100) {
    this.current = { content: initialContent, cursor: 0 };
    this.maxEntries = maxEntries;
  }

  getCurrent(): EditorHistorySnapshot {
    return this.current;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  push(content: string, cursor: number): void {
    if (content === this.current.content) {
      this.current = { content, cursor };
      return;
    }
    this.past.push(this.current);
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.current = { content, cursor };
    this.future = [];
  }

  syncExternal(content: string): void {
    if (content !== this.current.content) {
      this.push(content, Math.min(this.current.cursor, content.length));
    }
  }

  undo(): EditorHistorySnapshot | null {
    if (this.past.length === 0) return null;
    this.future.push(this.current);
    this.current = this.past.pop()!;
    return this.current;
  }

  redo(): EditorHistorySnapshot | null {
    if (this.future.length === 0) return null;
    this.past.push(this.current);
    this.current = this.future.pop()!;
    return this.current;
  }
}
