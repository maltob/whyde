import { describe, it, expect } from 'vitest';
import { parseDiagnosticsFromStderr, getStudentFriendlyHint } from './errorParser.js';

describe('errorParser', () => {
  it('parses Python tracebacks with file, line number, and beginner-friendly hint', () => {
    const stderr = `Traceback (most recent call last):
  File "/src/main.py", line 7, in main
    print(total_score)
NameError: name 'total_score' is not defined
`;
    const diags = parseDiagnosticsFromStderr(stderr, 'python', ['src/main.py']);
    expect(diags).toHaveLength(1);
    expect(diags[0].file).toBe('src/main.py');
    expect(diags[0].line).toBe(7);
    expect(diags[0].message).toContain("name 'total_score' is not defined");
    expect(diags[0].hint).toContain('"total_score" has not been defined yet');
  });

  it('parses Clang C++ compiler errors with file, line, and column', () => {
    const stderr = `src/main.cpp:14:22: error: expected ';' after expression
    std::cout << "hi"
                     ^
`;
    const diags = parseDiagnosticsFromStderr(stderr, 'cpp', ['src/main.cpp', 'src/helper.hpp']);
    expect(diags).toHaveLength(1);
    expect(diags[0].file).toBe('src/main.cpp');
    expect(diags[0].line).toBe(14);
    expect(diags[0].column).toBe(22);
    expect(diags[0].hint).toContain('semicolon');
  });

  it('parses Java syntax errors with file and line number', () => {
    const stderr = `Java Syntax Error in src/demo/Main.java: Redundant input at line 5, column 12\n`;
    const diags = parseDiagnosticsFromStderr(stderr, 'java', ['src/demo/Main.java']);
    expect(diags).toHaveLength(1);
    expect(diags[0].file).toBe('src/demo/Main.java');
    expect(diags[0].line).toBe(5);
    expect(diags[0].column).toBe(12);
  });

  it('parses JavaScript runtime errors with line suffix and helpful hint', () => {
    const stderr = `ReferenceError: count is not defined (line 4, col 13)\n`;
    const diags = parseDiagnosticsFromStderr(stderr, 'javascript', ['src/main.js']);
    expect(diags).toHaveLength(1);
    expect(diags[0].line).toBe(4);
    expect(diags[0].hint).toContain('"count" is not defined');
  });

  it('provides friendly hints for Python IndentationError and ZeroDivisionError', () => {
    expect(getStudentFriendlyHint('IndentationError: unexpected indent', 'python')).toContain('4 spaces');
    expect(getStudentFriendlyHint('ZeroDivisionError: division by zero', 'python')).toContain('divide by zero');
  });
});
