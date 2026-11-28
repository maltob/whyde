import { describe, it, expect } from 'vitest';
import { formatCode } from './formatter.js';

describe('formatCode tests', () => {
  it('formats Python without indenting if __name__ into main block', () => {
    const unformatted = `import sys

def main():
    name = input("What is your name? ")
    print(f"Hello {name}")

if __name__ == "__main__":
    main()`;

    const formatted = formatCode(unformatted, 'main.py');
    expect(formatted).toBe(`import sys

def main():
    name = input("What is your name? ")
    print(f"Hello {name}")

if __name__ == "__main__":
    main()`);
  });

  it('correctly handles C++ and Java formatting', () => {
    const rawCpp = `int main(){int x=5;return 0;}`;
    const formatted = formatCode(rawCpp, 'main.cpp');
    expect(formatted).toContain('int main()');
    expect(formatted).toContain('    int x = 5;');
  });

  it('preserves Python class methods and multi-line lists while normalizing 2-space indent to 4', () => {
    const unformatted = `class Greeter:
  def greet(self):
    items = [
      "a",
      "b"
    ]
    return items`;

    const formatted = formatCode(unformatted, 'app.py');
    expect(formatted).toBe(`class Greeter:
    def greet(self):
        items = [
            "a",
            "b"
        ]
        return items`);
  });
});
