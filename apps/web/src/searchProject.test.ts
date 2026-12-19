import { describe, it, expect } from 'vitest';
import { searchProjectFiles } from './searchProject.js';

describe('searchProjectFiles', () => {
  const files = [
    { path: 'src/main.py', content: 'def greet(name):\n    print("Hello", name)\ngreet("World")\n' },
    { path: 'src/utils.py', content: 'def helper():\n    return "HELLO"\n' },
  ];

  it('finds case-insensitive matches across multiple files with 1-based line and column', () => {
    const res = searchProjectFiles(files, 'hello');
    expect(res.error).toBeUndefined();
    expect(res.totalMatches).toBe(2);
    expect(res.groups).toHaveLength(2);
    expect(res.groups[0].filePath).toBe('src/main.py');
    expect(res.groups[0].matches[0].line).toBe(2);
    expect(res.groups[1].filePath).toBe('src/utils.py');
    expect(res.groups[1].matches[0].line).toBe(2);
  });

  it('respects caseSensitive option', () => {
    const res = searchProjectFiles(files, 'HELLO', { caseSensitive: true });
    expect(res.totalMatches).toBe(1);
    expect(res.groups[0].filePath).toBe('src/utils.py');
  });

  it('supports regular expressions and gracefully reports invalid regex syntax', () => {
    const regexRes = searchProjectFiles(files, 'def\\s+\\w+\\(', { useRegex: true });
    expect(regexRes.totalMatches).toBe(2);

    const invalidRes = searchProjectFiles(files, '[unclosed', { useRegex: true });
    expect(invalidRes.error).toBeDefined();
    expect(invalidRes.totalMatches).toBe(0);
  });
});
