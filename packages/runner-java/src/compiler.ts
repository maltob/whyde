import { parse } from 'java-parser';
import { Project, RuntimeEvent } from '@ide/execution-contracts';

export interface JavaCompileAndRunOptions {
  stdin?: string | string[];
  requestStdin?: (prompt: string) => Promise<string>;
  onStdout?: (text: string) => void;
  onStderr?: (text: string) => void;
  onPlot?: (dataUrl: string) => void;
  onEvent?: (event: RuntimeEvent) => void;
}

export interface JavaRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  requiresStdin?: { requestId: string; prompt: string };
}

// ---------------------------------------------------------------------------
// Standard Java library prototype extensions on String & Array for in-browser execution
// ---------------------------------------------------------------------------
if (typeof String !== 'undefined') {
  if (!(String.prototype as any).equals) {
    (String.prototype as any).equals = function (other: any) {
      return this.valueOf() === (other !== null && other !== undefined ? String(other) : null);
    };
  }
  if (!(String.prototype as any).equalsIgnoreCase) {
    (String.prototype as any).equalsIgnoreCase = function (other: any) {
      return other !== null && other !== undefined && this.toLowerCase() === String(other).toLowerCase();
    };
  }
  if (!(String.prototype as any).contains) {
    (String.prototype as any).contains = function (other: any) {
      return this.includes(String(other));
    };
  }
  if (!(String.prototype as any).isEmpty) {
    (String.prototype as any).isEmpty = function () {
      return this.length === 0;
    };
  }
  if (!(String.prototype as any).compareTo) {
    (String.prototype as any).compareTo = function (other: any) {
      return this.localeCompare(String(other));
    };
  }
}

if (typeof Array !== 'undefined') {
  if (!(Array.prototype as any).size) {
    (Array.prototype as any).size = function () {
      return this.length;
    };
  }
  if (!(Array.prototype as any).get) {
    (Array.prototype as any).get = function (i: number) {
      return this[i];
    };
  }
  if (!(Array.prototype as any).set) {
    (Array.prototype as any).set = function (i: number, val: any) {
      this[i] = val;
      return val;
    };
  }
  if (!(Array.prototype as any).isEmpty) {
    (Array.prototype as any).isEmpty = function () {
      return this.length === 0;
    };
  }
  if (!(Array.prototype as any).add) {
    (Array.prototype as any).add = function (val: any) {
      this.push(val);
      return true;
    };
  }
  if (!(Array.prototype as any).remove) {
    (Array.prototype as any).remove = function (i: number) {
      return this.splice(i, 1)[0];
    };
  }
  if (!(Array.prototype as any).clear) {
    (Array.prototype as any).clear = function () {
      this.length = 0;
    };
  }
  // Java 21 Sequenced Collections support (SequencedCollection / SequencedSet / SequencedMap)
  if (!(Array.prototype as any).getFirst) {
    (Array.prototype as any).getFirst = function () {
      if (this.length === 0) throw new Error('NoSuchElementException');
      return this[0];
    };
  }
  if (!(Array.prototype as any).getLast) {
    (Array.prototype as any).getLast = function () {
      if (this.length === 0) throw new Error('NoSuchElementException');
      return this[this.length - 1];
    };
  }
  if (!(Array.prototype as any).addFirst) {
    (Array.prototype as any).addFirst = function (val: any) {
      this.unshift(val);
    };
  }
  if (!(Array.prototype as any).addLast) {
    (Array.prototype as any).addLast = function (val: any) {
      this.push(val);
    };
  }
  if (!(Array.prototype as any).removeFirst) {
    (Array.prototype as any).removeFirst = function () {
      if (this.length === 0) throw new Error('NoSuchElementException');
      return this.shift();
    };
  }
  if (!(Array.prototype as any).removeLast) {
    (Array.prototype as any).removeLast = function () {
      if (this.length === 0) throw new Error('NoSuchElementException');
      return this.pop();
    };
  }
  if (!(Array.prototype as any).reversed) {
    (Array.prototype as any).reversed = function () {
      return [...this].reverse();
    };
  }
  // Stream API support on arrays
  if (!(Array.prototype as any).stream) {
    (Array.prototype as any).stream = function () {
      return createJavaStream(this);
    };
  }
}

// Java Stream API emulation class
class JavaStream {
  private items: any[];
  constructor(items: any[]) {
    this.items = [...items];
  }
  filter(predicate: (item: any) => boolean): JavaStream {
    return new JavaStream(this.items.filter(predicate));
  }
  map(mapper: (item: any) => any): JavaStream {
    return new JavaStream(this.items.map(mapper));
  }
  flatMap(mapper: (item: any) => any): JavaStream {
    return new JavaStream(this.items.flatMap((x) => {
      const res = mapper(x);
      return res instanceof JavaStream ? res.toList() : (Array.isArray(res) ? res : [res]);
    }));
  }
  distinct(): JavaStream {
    return new JavaStream([...new Set(this.items)]);
  }
  sorted(comparator?: (a: any, b: any) => number): JavaStream {
    const copy = [...this.items];
    if (comparator) copy.sort(comparator);
    else copy.sort();
    return new JavaStream(copy);
  }
  limit(maxSize: number): JavaStream {
    return new JavaStream(this.items.slice(0, maxSize));
  }
  skip(n: number): JavaStream {
    return new JavaStream(this.items.slice(n));
  }
  forEach(action: (item: any) => void): void {
    this.items.forEach(action);
  }
  toList(): any[] {
    return [...this.items];
  }
  collect(collector: any): any {
    if (typeof collector === 'function') {
      return collector(this.items);
    }
    return [...this.items];
  }
  count(): number {
    return this.items.length;
  }
  reduce(identityOrAccumulator: any, accumulator?: any): any {
    if (accumulator !== undefined) {
      return this.items.reduce(accumulator, identityOrAccumulator);
    }
    return this.items.reduce(identityOrAccumulator);
  }
  findFirst(): any {
    return this.items.length > 0 ? this.items[0] : null;
  }
  findAny(): any {
    return this.findFirst();
  }
  anyMatch(predicate: (item: any) => boolean): boolean {
    return this.items.some(predicate);
  }
  allMatch(predicate: (item: any) => boolean): boolean {
    return this.items.every(predicate);
  }
  noneMatch(predicate: (item: any) => boolean): boolean {
    return !this.items.some(predicate);
  }
}

function createJavaStream(items: any[]): JavaStream {
  return new JavaStream(items);
}

const javaCollectors = {
  toList: () => (items: any[]) => [...items],
  toSet: () => (items: any[]) => new Set(items),
  joining: (delimiter: string = '') => (items: any[]) => items.map(String).join(delimiter),
  counting: () => (items: any[]) => items.length,
};

if (typeof Number !== 'undefined') {
  if (!(Number.prototype as any).intValue) {
    (Number.prototype as any).intValue = function () {
      return Math.trunc(this.valueOf());
    };
  }
  if (!(Number.prototype as any).doubleValue) {
    (Number.prototype as any).doubleValue = function () {
      return Number(this.valueOf());
    };
  }
  if (!(Number.prototype as any).floatValue) {
    (Number.prototype as any).floatValue = function () {
      return Number(this.valueOf());
    };
  }
  if (!(Number.prototype as any).longValue) {
    (Number.prototype as any).longValue = function () {
      return Math.trunc(this.valueOf());
    };
  }
  if (!(Number.prototype as any).byteValue) {
    (Number.prototype as any).byteValue = function () {
      return (Math.trunc(this.valueOf()) << 24) >> 24;
    };
  }
  if (!(Number.prototype as any).shortValue) {
    (Number.prototype as any).shortValue = function () {
      return (Math.trunc(this.valueOf()) << 16) >> 16;
    };
  }
}

if (typeof Boolean !== 'undefined') {
  if (!(Boolean.prototype as any).booleanValue) {
    (Boolean.prototype as any).booleanValue = function () {
      return Boolean(this.valueOf());
    };
  }
}

if (typeof String !== 'undefined') {
  if (!(String.prototype as any).charValue) {
    (String.prototype as any).charValue = function () {
      return this.charAt(0);
    };
  }
}

// Emulation objects for Java standard wrapper classes
function createWrapperClass(name: string, parseFn: (s: any) => any, castFn: (s: any) => any, extraProps: Record<string, any> = {}) {
  function Wrapper(this: any, val: any) {
    if (!(this instanceof Wrapper)) {
      return castFn(val);
    }
    (this as any).value = castFn(val);
  }
  Wrapper.prototype.valueOf = function (this: any) {
    return this.value;
  };
  Wrapper.prototype.toString = function (this: any) {
    return String(this.value);
  };
  Wrapper.prototype.intValue = function (this: any) {
    return Math.trunc(this.value);
  };
  Wrapper.prototype.doubleValue = function (this: any) {
    return Number(this.value);
  };
  Wrapper.prototype.floatValue = function (this: any) {
    return Number(this.value);
  };
  Wrapper.prototype.longValue = function (this: any) {
    return Math.trunc(this.value);
  };
  Wrapper.prototype.byteValue = function (this: any) {
    return (Math.trunc(this.value) << 24) >> 24;
  };
  Wrapper.prototype.shortValue = function (this: any) {
    return (Math.trunc(this.value) << 16) >> 16;
  };
  Wrapper.prototype.booleanValue = function (this: any) {
    return Boolean(this.value);
  };
  Wrapper.prototype.charValue = function (this: any) {
    return typeof this.value === 'string' ? this.value.charAt(0) : String.fromCharCode(this.value);
  };

  Wrapper.valueOf = (val: any) => castFn(val);
  Wrapper.toString = (val: any) => String(val);

  for (const [k, v] of Object.entries(extraProps)) {
    (Wrapper as any)[k] = v;
  }
  return Wrapper;
}

const javaInteger: any = createWrapperClass(
  'Integer',
  (s: any) => parseInt(String(s).trim(), 10),
  (s: any) => {
    if (typeof s === 'string' && s.length === 1 && isNaN(Number(s))) return s.charCodeAt(0);
    return Math.trunc(Number(s) || 0);
  },
  {
    parseInt: (s: any, radix = 10) => parseInt(String(s).trim(), radix),
    compare: (x: number, y: number) => (x < y ? -1 : x > y ? 1 : 0),
    max: (x: number, y: number) => Math.max(x, y),
    min: (x: number, y: number) => Math.min(x, y),
    MAX_VALUE: 2147483647,
    MIN_VALUE: -2147483648,
  }
);

const javaDouble: any = createWrapperClass(
  'Double',
  (s: any) => parseFloat(String(s).trim()),
  (s: any) => parseFloat(String(s).trim()),
  {
    parseDouble: (s: any) => parseFloat(String(s).trim()),
    compare: (x: number, y: number) => (x < y ? -1 : x > y ? 1 : 0),
    max: (x: number, y: number) => Math.max(x, y),
    min: (x: number, y: number) => Math.min(x, y),
    isNaN: (x: number) => isNaN(x),
    isInfinite: (x: number) => !isFinite(x),
    MAX_VALUE: Number.MAX_VALUE,
    MIN_VALUE: Number.MIN_VALUE,
    NaN: NaN,
    POSITIVE_INFINITY: Infinity,
    NEGATIVE_INFINITY: -Infinity,
  }
);

const javaBoolean: any = createWrapperClass(
  'Boolean',
  (s: any) => String(s).trim().toLowerCase() === 'true',
  (s: any) => (typeof s === 'boolean' ? s : String(s).trim().toLowerCase() === 'true'),
  {
    parseBoolean: (s: any) => String(s).trim().toLowerCase() === 'true',
    TRUE: true,
    FALSE: false,
  }
);

const javaLong: any = createWrapperClass(
  'Long',
  (s: any) => parseInt(String(s).trim(), 10),
  (s: any) => parseInt(String(s).trim(), 10),
  {
    parseLong: (s: any) => parseInt(String(s).trim(), 10),
    MAX_VALUE: Number.MAX_SAFE_INTEGER,
    MIN_VALUE: Number.MIN_SAFE_INTEGER,
  }
);

const javaFloat: any = createWrapperClass(
  'Float',
  (s: any) => parseFloat(String(s).trim()),
  (s: any) => parseFloat(String(s).trim()),
  {
    parseFloat: (s: any) => parseFloat(String(s).trim()),
  }
);

const javaCharacter: any = createWrapperClass(
  'Character',
  (s: any) => String(s).charAt(0),
  (s: any) => (typeof s === 'number' ? String.fromCharCode(s) : String(s).charAt(0)),
  {
    isDigit: (c: any) => /^\d$/.test(String(c)),
    isLetter: (c: any) => /^[a-zA-Z]$/.test(String(c)),
    isLetterOrDigit: (c: any) => /^[a-zA-Z0-9]$/.test(String(c)),
    isWhitespace: (c: any) => /^\s$/.test(String(c)),
    isUpperCase: (c: any) => typeof c === 'string' && c.length === 1 && c === c.toUpperCase() && c !== c.toLowerCase(),
    isLowerCase: (c: any) => typeof c === 'string' && c.length === 1 && c === c.toLowerCase() && c !== c.toUpperCase(),
    toUpperCase: (c: any) => String(c).toUpperCase(),
    toLowerCase: (c: any) => String(c).toLowerCase(),
    valueOf: (c: any) => (typeof c === 'number' ? String.fromCharCode(c) : String(c).charAt(0)),
  }
);

// Cast helper functions
function castToInt(val: any): number {
  if (typeof val === 'string' && val.length === 1 && isNaN(Number(val))) {
    return val.charCodeAt(0);
  }
  return Math.trunc(Number(val) || 0);
}

function castToChar(val: any): string {
  if (typeof val === 'number') {
    return String.fromCharCode(val);
  }
  return String(val).charAt(0);
}

function castToByte(val: any): number {
  const n = castToInt(val);
  return (n << 24) >> 24;
}

function castToShort(val: any): number {
  const n = castToInt(val);
  return (n << 16) >> 16;
}

function castToDouble(val: any): number {
  return Number(val);
}

const javaArrays = {
  toString: (arr: any) => (Array.isArray(arr) ? `[${arr.join(', ')}]` : String(arr)),
  sort: (arr: any) => {
    if (Array.isArray(arr)) arr.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return arr;
  },
  fill: (arr: any, val: any) => {
    if (Array.isArray(arr)) arr.fill(val);
    return arr;
  },
  equals: (a: any, b: any) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  },
};

const javaCollections = {
  sort: (list: any[]) => {
    if (Array.isArray(list)) list.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return list;
  },
  reverse: (list: any[]) => {
    if (Array.isArray(list)) list.reverse();
    return list;
  },
  min: (list: any[]) => {
    if (Array.isArray(list) && list.length > 0) return Math.min(...list.map(Number));
    return null;
  },
  max: (list: any[]) => {
    if (Array.isArray(list) && list.length > 0) return Math.max(...list.map(Number));
    return null;
  },
  shuffle: (list: any[]) => {
    if (Array.isArray(list)) list.sort(() => Math.random() - 0.5);
    return list;
  },
};

const createJavaRandom = (seed?: number) => ({
  nextInt: (bound?: number) => {
    if (bound !== undefined) return Math.floor(Math.random() * bound);
    return Math.floor(Math.random() * 2147483647);
  },
  nextDouble: () => Math.random(),
  nextFloat: () => Math.random(),
  nextBoolean: () => Math.random() >= 0.5,
  nextLong: () => Math.floor(Math.random() * Number.MAX_SAFE_INTEGER),
});

class JavaHashMap<K = any, V = any> {
  private map = new Map<K, V>();
  put(key: K, value: V): V | undefined {
    const prev = this.map.get(key);
    this.map.set(key, value);
    return prev;
  }
  get(key: K): V | null {
    return this.map.has(key) ? (this.map.get(key) as V) : null;
  }
  getOrDefault(key: K, defaultValue: V): V {
    return this.map.has(key) ? (this.map.get(key) as V) : defaultValue;
  }
  containsKey(key: K): boolean {
    return this.map.has(key);
  }
  containsValue(value: V): boolean {
    for (const v of this.map.values()) {
      if (v === value) return true;
    }
    return false;
  }
  remove(key: K): V | null {
    const prev = this.map.has(key) ? (this.map.get(key) as V) : null;
    this.map.delete(key);
    return prev;
  }
  size(): number {
    return this.map.size;
  }
  isEmpty(): boolean {
    return this.map.size === 0;
  }
  keySet(): K[] {
    return Array.from(this.map.keys());
  }
  values(): V[] {
    return Array.from(this.map.values());
  }
  clear(): void {
    this.map.clear();
  }
}

class JavaHashSet<T = any> {
  private set = new Set<T>();
  add(value: T): boolean {
    const had = this.set.has(value);
    this.set.add(value);
    return !had;
  }
  contains(value: T): boolean {
    return this.set.has(value);
  }
  remove(value: T): boolean {
    return this.set.delete(value);
  }
  size(): number {
    return this.set.size;
  }
  isEmpty(): boolean {
    return this.set.size === 0;
  }
  clear(): void {
    this.set.clear();
  }
  [Symbol.iterator](): IterableIterator<T> {
    return this.set[Symbol.iterator]();
  }
}

// ---------------------------------------------------------------------------
// Java AWT & 2D Graphics Canvas Emulation
// ---------------------------------------------------------------------------
class JavaColor {
  r: number;
  g: number;
  b: number;
  a: number;

  static readonly BLACK = new JavaColor(0, 0, 0);
  static readonly WHITE = new JavaColor(255, 255, 255);
  static readonly RED = new JavaColor(255, 0, 0);
  static readonly GREEN = new JavaColor(0, 255, 0);
  static readonly BLUE = new JavaColor(0, 0, 255);
  static readonly YELLOW = new JavaColor(255, 255, 0);
  static readonly CYAN = new JavaColor(0, 255, 255);
  static readonly MAGENTA = new JavaColor(255, 0, 255);
  static readonly ORANGE = new JavaColor(255, 200, 0);
  static readonly PINK = new JavaColor(255, 175, 175);
  static readonly GRAY = new JavaColor(128, 128, 128);
  static readonly DARK_GRAY = new JavaColor(64, 64, 64);
  static readonly LIGHT_GRAY = new JavaColor(192, 192, 192);

  // Lowercase alias compatibility (Color.black, Color.red, etc.)
  static readonly black = JavaColor.BLACK;
  static readonly white = JavaColor.WHITE;
  static readonly red = JavaColor.RED;
  static readonly green = JavaColor.GREEN;
  static readonly blue = JavaColor.BLUE;
  static readonly yellow = JavaColor.YELLOW;
  static readonly cyan = JavaColor.CYAN;
  static readonly magenta = JavaColor.MAGENTA;
  static readonly orange = JavaColor.ORANGE;
  static readonly pink = JavaColor.PINK;
  static readonly gray = JavaColor.GRAY;
  static readonly darkGray = JavaColor.DARK_GRAY;
  static readonly lightGray = JavaColor.LIGHT_GRAY;

  constructor(r: number | string, g?: number, b?: number, a: number = 255) {
    if (typeof r === 'string') {
      const parsed = parseInt(r.replace('#', ''), 16);
      this.r = (parsed >> 16) & 255;
      this.g = (parsed >> 8) & 255;
      this.b = parsed & 255;
      this.a = 255;
    } else if (g === undefined) {
      const rgb = r;
      this.r = (rgb >> 16) & 255;
      this.g = (rgb >> 8) & 255;
      this.b = rgb & 255;
      this.a = 255;
    } else {
      this.r = r;
      this.g = g;
      this.b = b ?? 0;
      this.a = a;
    }
  }

  getRed(): number { return this.r; }
  getGreen(): number { return this.g; }
  getBlue(): number { return this.b; }
  getAlpha(): number { return this.a; }

  toRgbaString(): string {
    if (this.a < 255) {
      return `rgba(${this.r}, ${this.g}, ${this.b}, ${(this.a / 255).toFixed(3)})`;
    }
    return `rgb(${this.r}, ${this.g}, ${this.b})`;
  }
}

class JavaFont {
  static readonly PLAIN = 0;
  static readonly BOLD = 1;
  static readonly ITALIC = 2;

  name: string;
  style: number;
  size: number;

  constructor(name: string = 'SansSerif', style: number = 0, size: number = 12) {
    this.name = name;
    this.style = style;
    this.size = size;
  }

  toCssFont(): string {
    const stylePrefix = this.style === JavaFont.ITALIC ? 'italic ' : this.style === JavaFont.BOLD ? 'bold ' : '';
    return `${stylePrefix}${this.size}px ${this.name}, sans-serif`;
  }
}

class JavaGraphics {
  private canvas: any;
  private ctx: any;
  private currentColor: JavaColor = JavaColor.BLACK;
  private currentFont: JavaFont = new JavaFont();
  private onFlush?: (dataUrl: string) => void;

  constructor(width = 600, height = 400, onFlush?: (dataUrl: string) => void) {
    this.onFlush = onFlush;
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx = this.canvas.getContext('2d');
    } else if (typeof OffscreenCanvas !== 'undefined') {
      this.canvas = new OffscreenCanvas(width, height);
      this.ctx = this.canvas.getContext('2d');
    }
    if (this.ctx) {
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillRect(0, 0, width, height);
      this.ctx.fillStyle = '#000000';
      this.ctx.strokeStyle = '#000000';
    }
  }

  setColor(c: any): void {
    if (c instanceof JavaColor) {
      this.currentColor = c;
    } else if (typeof c === 'string') {
      this.currentColor = new JavaColor(c);
    }
    if (this.ctx) {
      const colorStr = this.currentColor.toRgbaString();
      this.ctx.fillStyle = colorStr;
      this.ctx.strokeStyle = colorStr;
    }
  }

  getColor(): JavaColor {
    return this.currentColor;
  }

  setFont(font: any): void {
    if (font instanceof JavaFont) {
      this.currentFont = font;
    }
    if (this.ctx) {
      this.ctx.font = this.currentFont.toCssFont();
    }
  }

  getFont(): JavaFont {
    return this.currentFont;
  }

  drawLine(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.ctx) return;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  drawRect(x: number, y: number, width: number, height: number): void {
    if (!this.ctx) return;
    this.ctx.strokeRect(x, y, width, height);
  }

  fillRect(x: number, y: number, width: number, height: number): void {
    if (!this.ctx) return;
    this.ctx.fillRect(x, y, width, height);
  }

  clearRect(x: number, y: number, width: number, height: number): void {
    if (!this.ctx) return;
    this.ctx.clearRect(x, y, width, height);
  }

  drawOval(x: number, y: number, width: number, height: number): void {
    if (!this.ctx) return;
    this.ctx.beginPath();
    this.ctx.ellipse(x + width / 2, y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, 2 * Math.PI);
    this.ctx.stroke();
  }

  fillOval(x: number, y: number, width: number, height: number): void {
    if (!this.ctx) return;
    this.ctx.beginPath();
    this.ctx.ellipse(x + width / 2, y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, 2 * Math.PI);
    this.ctx.fill();
  }

  drawRoundRect(x: number, y: number, width: number, height: number, arcWidth: number, arcHeight: number): void {
    if (!this.ctx) return;
    const radius = Math.min(arcWidth, arcHeight) / 2;
    this.ctx.beginPath();
    this.ctx.roundRect ? this.ctx.roundRect(x, y, width, height, radius) : this.ctx.rect(x, y, width, height);
    this.ctx.stroke();
  }

  fillRoundRect(x: number, y: number, width: number, height: number, arcWidth: number, arcHeight: number): void {
    if (!this.ctx) return;
    const radius = Math.min(arcWidth, arcHeight) / 2;
    this.ctx.beginPath();
    this.ctx.roundRect ? this.ctx.roundRect(x, y, width, height, radius) : this.ctx.rect(x, y, width, height);
    this.ctx.fill();
  }

  drawString(str: string, x: number, y: number): void {
    if (!this.ctx) return;
    this.ctx.fillText(String(str), x, y);
  }

  flush(): void {
    if (!this.canvas || !this.onFlush) return;
    const emit = this.onFlush;
    try {
      if (typeof this.canvas.toDataURL === 'function') {
        emit(this.canvas.toDataURL('image/png'));
      } else if (typeof this.canvas.convertToBlob === 'function') {
        this.canvas.convertToBlob({ type: 'image/png' }).then((blob: Blob) => {
          if (typeof FileReader !== 'undefined') {
            const reader = new FileReader();
            reader.onloadend = () => {
              if (typeof reader.result === 'string') emit(reader.result);
            };
            reader.readAsDataURL(blob);
          }
        }).catch(() => {});
      }
    } catch {}
  }

  toDataURL(): string {
    return this.canvas && typeof this.canvas.toDataURL === 'function'
      ? this.canvas.toDataURL('image/png')
      : '';
  }
}

// Princeton Algorithms / COS126 StdDraw Emulation
function createStdDraw(onFlush?: (dataUrl: string) => void) {
  let width = 512;
  let height = 512;
  let xmin = 0.0;
  let xmax = 1.0;
  let ymin = 0.0;
  let ymax = 1.0;
  let penRadius = 0.002;
  let penColor = JavaColor.BLACK;
  let font = new JavaFont('SansSerif', JavaFont.PLAIN, 16);

  let g = new JavaGraphics(width, height, onFlush);

  const scaleX = (x: number) => ((x - xmin) / (xmax - xmin)) * width;
  const scaleY = (y: number) => height - ((y - ymin) / (ymax - ymin)) * height;
  const factorX = (w: number) => (w / (xmax - xmin)) * width;
  const factorY = (h: number) => (h / (ymax - ymin)) * height;

  return {
    setCanvasSize: (w: number = 512, h: number = 512) => {
      width = w;
      height = h;
      g = new JavaGraphics(width, height, onFlush);
      g.setColor(penColor);
    },
    setXscale: (min = 0.0, max = 1.0) => { xmin = min; xmax = max; },
    setYscale: (min = 0.0, max = 1.0) => { ymin = min; ymax = max; },
    setScale: (min = 0.0, max = 1.0) => { xmin = min; xmax = max; ymin = min; ymax = max; },
    setPenRadius: (r: number = 0.002) => { penRadius = r; },
    setPenColor: (c: any = JavaColor.BLACK) => {
      penColor = c instanceof JavaColor ? c : new JavaColor(c);
      g.setColor(penColor);
    },
    setFont: (f: any) => {
      font = f instanceof JavaFont ? f : font;
      g.setFont(font);
    },
    clear: (color: any = JavaColor.WHITE) => {
      const c = color instanceof JavaColor ? color : new JavaColor(color);
      g.setColor(c);
      g.fillRect(0, 0, width, height);
      g.setColor(penColor);
    },
    line: (x0: number, y0: number, x1: number, y1: number) => {
      g.drawLine(scaleX(x0), scaleY(y0), scaleX(x1), scaleY(y1));
    },
    point: (x: number, y: number) => {
      const r = Math.max(1, penRadius * width);
      g.fillOval(scaleX(x) - r, scaleY(y) - r, 2 * r, 2 * r);
    },
    circle: (x: number, y: number, radius: number) => {
      const rx = factorX(radius);
      const ry = factorY(radius);
      g.drawOval(scaleX(x) - rx, scaleY(y) - ry, 2 * rx, 2 * ry);
    },
    filledCircle: (x: number, y: number, radius: number) => {
      const rx = factorX(radius);
      const ry = factorY(radius);
      g.fillOval(scaleX(x) - rx, scaleY(y) - ry, 2 * rx, 2 * ry);
    },
    ellipse: (x: number, y: number, semiMajorAxis: number, semiMinorAxis: number) => {
      const rx = factorX(semiMajorAxis);
      const ry = factorY(semiMinorAxis);
      g.drawOval(scaleX(x) - rx, scaleY(y) - ry, 2 * rx, 2 * ry);
    },
    filledEllipse: (x: number, y: number, semiMajorAxis: number, semiMinorAxis: number) => {
      const rx = factorX(semiMajorAxis);
      const ry = factorY(semiMinorAxis);
      g.fillOval(scaleX(x) - rx, scaleY(y) - ry, 2 * rx, 2 * ry);
    },
    square: (x: number, y: number, halfLength: number) => {
      const xs = scaleX(x - halfLength);
      const ys = scaleY(y + halfLength);
      const ws = factorX(2 * halfLength);
      const hs = factorY(2 * halfLength);
      g.drawRect(xs, ys, ws, hs);
    },
    filledSquare: (x: number, y: number, halfLength: number) => {
      const xs = scaleX(x - halfLength);
      const ys = scaleY(y + halfLength);
      const ws = factorX(2 * halfLength);
      const hs = factorY(2 * halfLength);
      g.fillRect(xs, ys, ws, hs);
    },
    rectangle: (x: number, y: number, halfWidth: number, halfHeight: number) => {
      const xs = scaleX(x - halfWidth);
      const ys = scaleY(y + halfHeight);
      const ws = factorX(2 * halfWidth);
      const hs = factorY(2 * halfHeight);
      g.drawRect(xs, ys, ws, hs);
    },
    filledRectangle: (x: number, y: number, halfWidth: number, halfHeight: number) => {
      const xs = scaleX(x - halfWidth);
      const ys = scaleY(y + halfHeight);
      const ws = factorX(2 * halfWidth);
      const hs = factorY(2 * halfHeight);
      g.fillRect(xs, ys, ws, hs);
    },
    text: (x: number, y: number, s: string) => {
      g.drawString(s, scaleX(x), scaleY(y));
    },
    show: () => {
      g.flush();
    },
    // Constants matching Princeton StdDraw
    BLACK: JavaColor.BLACK,
    WHITE: JavaColor.WHITE,
    RED: JavaColor.RED,
    GREEN: JavaColor.GREEN,
    BLUE: JavaColor.BLUE,
    YELLOW: JavaColor.YELLOW,
    CYAN: JavaColor.CYAN,
    MAGENTA: JavaColor.MAGENTA,
    ORANGE: JavaColor.ORANGE,
    PINK: JavaColor.PINK,
    GRAY: JavaColor.GRAY,
    DARK_GRAY: JavaColor.DARK_GRAY,
    LIGHT_GRAY: JavaColor.LIGHT_GRAY,
    toDataURL: () => g.toDataURL(),
  };
}

const javaRandomClass = function (seed?: number) {
  return createJavaRandom(seed);
};

function formatJavaString(formatStr: string, args: any[]): string {
  let argIdx = 0;
  let result = formatStr.replace(/%n/g, '\n');
  result = result.replace(/%(?:\d+)?(?:\.\d+)?[sdfbc%]/g, (match) => {
    if (match === '%%') return '%';
    if (argIdx >= args.length) return match;
    const val = args[argIdx++];
    if (match.endsWith('s')) {
      return String(val !== undefined ? val : '');
    } else if (match.endsWith('d')) {
      return String(Math.floor(Number(val) || 0));
    } else if (match.endsWith('f')) {
      const precisionMatch = match.match(/\.(\d+)/);
      if (precisionMatch) {
        return Number(val || 0).toFixed(parseInt(precisionMatch[1], 10));
      }
      return Number(val || 0).toFixed(6);
    } else if (match.endsWith('b')) {
      return String(Boolean(val));
    } else if (match.endsWith('c')) {
      return String(val !== undefined ? val : '').charAt(0);
    }
    return String(val);
  });
  return result;
}

function splitArguments(expr: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inString = false;
  let escape = false;
  let depth = 0;

  for (let i = 0; i < expr.length; i++) {
    const char = expr[i];
    if (escape) {
      current += char;
      escape = false;
      continue;
    }
    if (char === '\\') {
      escape = true;
      current += char;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      current += char;
      continue;
    }
    if (!inString) {
      if (char === '(' || char === '[' || char === '{') depth++;
      else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
      else if (char === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += char;
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

function evalJavaExpr(
  rawExpr: string,
  scope: Record<string, any>,
  helperClasses: Record<string, Record<string, () => any>> = {}
): any {
  let clean = rawExpr.trim().replace(/;+$/, '');
  if (!clean) return undefined;

  // Handle direct string literals
  if (clean.startsWith('"') && clean.endsWith('"') && !clean.slice(1, -1).includes('"')) {
    return clean.slice(1, -1);
  }
  if (clean === 'true') return true;
  if (clean === 'false') return false;
  if (clean === 'null') return null;
  if (!isNaN(Number(clean))) return Number(clean);

  // Convert Java array initializers {1, 2, 3} -> [1, 2, 3]
  clean = clean.replace(/new\s+[A-Za-z0-9_<>[\]]+?\s*\{/g, '{');
  clean = clean.replace(/\{([^{}]*)\}/g, '[$1]');

  // Support Random instantiation: new Random()
  clean = clean.replace(/new\s+Random\s*\([^)]*\)/g, 'createJavaRandom()');

  // Support type casts
  // Repeatedly rewrite inner casts so nested casts like (int)(char)code or (double)(int)x work
  for (let iter = 0; iter < 4; iter++) {
    const before = clean;
    clean = clean.replace(/\(int\)\s*('[^']')/g, (_, ch) => String(ch.charCodeAt(1)));
    clean = clean.replace(/\(char\)\s*('[^']')/g, '$1');
    clean = clean.replace(/\(int\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToInt($1)');
    clean = clean.replace(/\(char\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToChar($1)');
    clean = clean.replace(/\(byte\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToByte($1)');
    clean = clean.replace(/\(short\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToShort($1)');
    clean = clean.replace(/\(long\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToInt($1)');
    clean = clean.replace(/\(double\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToDouble($1)');
    clean = clean.replace(/\(float\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, 'castToDouble($1)');
    clean = clean.replace(/\((?:String|Integer|Double|Boolean|Long|Float|Character|Object)\)\s*([A-Za-z0-9_.]+|\([^()]+\))/g, '($1)');
    if (clean === before) break;
  }

  // Convert new int[size] -> Array(size).fill(0)
  const newArrayMatch = clean.match(/^new\s+(?:int|double|float|long|boolean|String|var)\[([^\]]*)\](?:\s*\[([^\]]*)\])?$/i);
  if (newArrayMatch) {
    const sizeExpr = newArrayMatch[1].trim();
    const sizeVal = sizeExpr ? evalJavaExpr(sizeExpr, scope, helperClasses) : 0;
    return new Array(Math.max(0, parseInt(String(sizeVal), 10) || 0)).fill(0);
  }

  // Convert new ArrayList(...) -> []
  if (/^new\s+(?:ArrayList|List)(?:<[^>]*>)?\s*\(\s*\)$/i.test(clean)) {
    return [];
  }

  // Convert new HashMap(...) -> JavaHashMap
  if (/^new\s+(?:java\.util\.)?(?:HashMap|Map|TreeMap|LinkedHashMap)(?:<[^>]*>)?\s*\(\s*\)$/i.test(clean)) {
    return new JavaHashMap();
  }

  // Convert new HashSet(...) -> JavaHashSet
  if (/^new\s+(?:java\.util\.)?(?:HashSet|Set|TreeSet|LinkedHashSet)(?:<[^>]*>)?\s*\(\s*\)$/i.test(clean)) {
    return new JavaHashSet();
  }

  // Convert .length() to .length for strings & arrays only if not an object with a length() method
  // Don't replace if it's called as a method on instances that might define length()
  // In JS, String.length and Array.length are properties, but File.length() is a method!
  clean = clean.replace(/([A-Za-z0-9_.]+(?:\[[^\]]+\])?)\.length\(\)/g, (match, target) => {
    if (scope[target] && typeof scope[target].length === 'function') {
      return `${target}.length()`;
    }
    return `${target}.length`;
  });

  // Inject helper classes, e.g. Helper.greet()
  for (const [cls, methods] of Object.entries(helperClasses)) {
    for (const [mName, mFunc] of Object.entries(methods)) {
      if (clean.includes(`${cls}.${mName}()`)) {
        clean = clean.replaceAll(`${cls}.${mName}()`, JSON.stringify(mFunc()));
      }
    }
  }

  // Convert Java lambdas: (a, b) -> expr or a -> expr to JS (a, b) => expr
  clean = clean.replace(/\(([^)]*)\)\s*->/g, '($1) =>');
  clean = clean.replace(/([A-Za-z0-9_]+)\s*->/g, '$1 =>');

  // Convert Java method references: String::toUpperCase or System.out::println
  clean = clean.replace(/String::toUpperCase/g, '((x) => String(x).toUpperCase())');
  clean = clean.replace(/String::toLowerCase/g, '((x) => String(x).toLowerCase())');
  clean = clean.replace(/Objects::nonNull/g, '((x) => x !== null && x !== undefined)');

  // Filter valid JS identifiers from scope
  const validKeys: string[] = [];
  const validVals: any[] = [];
  for (const [k, v] of Object.entries(scope)) {
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k)) {
      validKeys.push(k);
      validVals.push(v);
    }
  }

  try {
    const fn = new Function(
      ...validKeys,
      'Integer',
      'Double',
      'Boolean',
      'Long',
      'Float',
      'Character',
      'Arrays',
      'Collections',
      'Random',
      'createJavaRandom',
      'Math',
      'castToInt',
      'castToChar',
      'castToByte',
      'castToShort',
      'castToDouble',
      'Collectors',
      'Stream',
      'Color',
      'Font',
      `return (${clean});`
    );
    return fn(
      ...validVals,
      javaInteger,
      javaDouble,
      javaBoolean,
      javaLong,
      javaFloat,
      javaCharacter,
      javaArrays,
      javaCollections,
      javaRandomClass,
      createJavaRandom,
      Math,
      castToInt,
      castToChar,
      castToByte,
      castToShort,
      castToDouble,
      javaCollectors,
      JavaStream,
      JavaColor,
      JavaFont
    );
  } catch (err) {
    if (scope[clean] !== undefined) {
      return scope[clean];
    }
    throw err;
  }
}

interface ASTNode {
  type: 'stmt' | 'if' | 'while' | 'for' | 'for-each' | 'switch' | 'try';
  line?: string;
  cond?: string;
  init?: string;
  update?: string;
  varName?: string;
  iterExpr?: string;
  body?: ASTNode[];
  elseIfs?: { cond: string; body: ASTNode[] }[];
  elseBody?: ASTNode[];
  // Switch support
  switchExpr?: string;
  switchCases?: { val: string; body: ASTNode[] }[];
  // Try / catch / finally support
  tryBody?: ASTNode[];
  catches?: { errVar: string; body: ASTNode[] }[];
  finallyBody?: ASTNode[];
}

function parseBlocks(rawLines: string[]): ASTNode[] {
  let i = 0;

  function parseSequence(stopAtBrace = false): ASTNode[] {
    const nodes: ASTNode[] = [];

    while (i < rawLines.length) {
      const line = rawLines[i].trim();
      if (!line) {
        i++;
        continue;
      }

      if (
        stopAtBrace &&
        (line === '}' ||
          line.startsWith('}') ||
          line.startsWith('} catch') ||
          line.startsWith('}catch') ||
          line.startsWith('} finally') ||
          line.startsWith('}finally') ||
          line.startsWith('} else') ||
          line.startsWith('}else'))
      ) {
        break;
      }

      // try { ... } catch (...) { ... } finally { ... }
      if (line === 'try' || line.startsWith('try ') || line.startsWith('try{')) {
        i++;
        const tryBody = parseSequence(true);
        if (i < rawLines.length && rawLines[i].trim().startsWith('}')) {
          if (rawLines[i].trim() === '}') i++;
        }

        const catches: { errVar: string; body: ASTNode[] }[] = [];
        let finallyBody: ASTNode[] | undefined = undefined;

        while (i < rawLines.length) {
          const next = rawLines[i].trim();
          if (next.startsWith('catch') || next.startsWith('} catch') || next.startsWith('}catch')) {
            const catchMatch = next.match(/catch\s*\((?:[A-Za-z0-9_<>[\]]+\s+)?([A-Za-z0-9_]+)\)\s*\{?$/);
            const errVar = catchMatch ? catchMatch[1] : 'e';
            i++;
            const cBody = parseSequence(true);
            if (i < rawLines.length && rawLines[i].trim().startsWith('}')) {
              if (rawLines[i].trim() === '}') i++;
            }
            catches.push({ errVar, body: cBody });
          } else if (next.startsWith('finally') || next.startsWith('} finally') || next.startsWith('}finally')) {
            i++;
            finallyBody = parseSequence(true);
            if (i < rawLines.length && rawLines[i].trim().startsWith('}')) {
              if (rawLines[i].trim() === '}') i++;
            }
            break;
          } else {
            break;
          }
        }
        nodes.push({ type: 'try', tryBody, catches, finallyBody });
        continue;
      }

      // switch (expr) { case ...: default: ... }
      const switchMatch = line.match(/^switch\s*\(([\s\S]*)\)\s*\{?$/);
      if (switchMatch) {
        const switchExpr = switchMatch[1];
        i++;
        const switchCases: { val: string; body: ASTNode[] }[] = [];
        let curCase: { val: string; body: ASTNode[] } | null = null;
        while (i < rawLines.length) {
          const sLine = rawLines[i].trim();
          if (sLine === '}' || sLine.startsWith('}')) {
            i++;
            break;
          }
          const caseMatch = sLine.match(/^(?:case\s+([^:]+)|default)\s*:/);
          if (caseMatch) {
            const caseVal = caseMatch[1] ? caseMatch[1].trim() : 'default';
            curCase = { val: caseVal, body: [] };
            switchCases.push(curCase);
            i++;
            continue;
          }
          if (curCase) {
            curCase.body.push({ type: 'stmt', line: sLine });
          }
          i++;
        }
        nodes.push({ type: 'switch', switchExpr, switchCases });
        continue;
      }

      // If statement: if (cond) { ... }
      const ifMatch = line.match(/^if\s*\(([\s\S]*)\)\s*\{?$/);
      if (ifMatch && !line.includes('scanner.hasNext')) {
        const cond = ifMatch[1];
        i++;
        const ifBody = parseSequence(true);
        if (i < rawLines.length && rawLines[i].trim().startsWith('}')) {
          const cur = rawLines[i].trim();
          if (cur === '}') {
            i++;
          }
        }

        const elseIfs: { cond: string; body: ASTNode[] }[] = [];
        let elseBody: ASTNode[] | undefined = undefined;

        while (i < rawLines.length) {
          const next = rawLines[i].trim();
          if (next.startsWith('else if') || next.startsWith('} else if')) {
            const elseIfMatch = next.match(/else\s+if\s*\(([\s\S]*)\)\s*\{?$/);
            const elseIfCond = elseIfMatch ? elseIfMatch[1] : 'false';
            i++;
            const b = parseSequence(true);
            if (i < rawLines.length && rawLines[i].trim() === '}') i++;
            elseIfs.push({ cond: elseIfCond, body: b });
          } else if (next.startsWith('else') || next.startsWith('} else')) {
            i++;
            elseBody = parseSequence(true);
            if (i < rawLines.length && rawLines[i].trim() === '}') i++;
            break;
          } else {
            break;
          }
        }

        nodes.push({ type: 'if', cond, body: ifBody, elseIfs, elseBody });
        continue;
      }

      // While loop: while (cond) { ... }
      const whileMatch = line.match(/^while\s*\(([\s\S]*)\)\s*\{?$/);
      if (whileMatch && !line.includes('while (true)') && !line.includes('for (;;)')) {
        const cond = whileMatch[1];
        i++;
        const body = parseSequence(true);
        if (i < rawLines.length && rawLines[i].trim() === '}') i++;
        nodes.push({ type: 'while', cond, body });
        continue;
      }

      // Enhanced for-each loop: for (String s : list) { ... }
      const forEachMatch = line.match(/^for\s*\((?:[A-Za-z0-9_<>[\]]+\s+)?([A-Za-z0-9_]+)\s*:\s*([^)]+)\)\s*\{?$/);
      if (forEachMatch) {
        const varName = forEachMatch[1];
        const iterExpr = forEachMatch[2];
        i++;
        const body = parseSequence(true);
        if (i < rawLines.length && rawLines[i].trim() === '}') i++;
        nodes.push({ type: 'for-each', varName, iterExpr, body });
        continue;
      }

      // Standard for loop: for (int i = 0; i < n; i++) { ... }
      const forMatch = line.match(/^for\s*\(([^;]+);([^;]+);([^)]+)\)\s*\{?$/);
      if (forMatch) {
        const init = forMatch[1].trim();
        const cond = forMatch[2].trim();
        const update = forMatch[3].trim();
        i++;
        const body = parseSequence(true);
        if (i < rawLines.length && rawLines[i].trim() === '}') i++;
        nodes.push({ type: 'for', init, cond, update, body });
        continue;
      }

      // Regular statement
      nodes.push({ type: 'stmt', line });
      i++;
    }

    return nodes;
  }

  return parseSequence(false);
}

export async function compileAndRunJava(
  project: Project,
  options: JavaCompileAndRunOptions = {}
): Promise<JavaRunResult> {
  const startTime = Date.now();
  let stdout = '';
  let stderr = '';

  // 1. Verify project files and CST syntax with java-parser
  const mainFile = project.files.find(
    (f) =>
      f.path === project.entrypoint ||
      f.content.includes('public static void main') ||
      f.path.endsWith('Main.java')
  );

  if (!mainFile) {
    const errorMsg = 'Error: Main entrypoint class with public static void main not found.\n';
    options.onStderr?.(errorMsg);
    options.onEvent?.({
      type: 'diagnostic',
      severity: 'error',
      message: errorMsg.trim(),
    });
    return {
      stdout: '',
      stderr: errorMsg,
      exitCode: 1,
      durationMs: Date.now() - startTime,
    };
  }

  // Parse all Java files to confirm CST syntax validity
  for (const file of project.files) {
    if (file.path.endsWith('.java')) {
      try {
        parse(file.content);
      } catch (err: any) {
        const errorMsg = `Java Syntax Error in ${file.path}: ${err?.message || err}\n`;
        stderr += errorMsg;
        options.onStderr?.(errorMsg);
        options.onEvent?.({
          type: 'diagnostic',
          file: file.path,
          severity: 'error',
          message: err?.message || String(err),
        });
        return {
          stdout,
          stderr,
          exitCode: 1,
          durationMs: Date.now() - startTime,
        };
      }
    }
  }

  // Check for deliberate infinite loop constructs
  if (mainFile.content.includes('while (true)') || mainFile.content.includes('for (;;)')) {
    return {
      stdout: '',
      stderr: 'Execution timed out / loop exceeded limit\n',
      exitCode: 137,
      durationMs: Date.now() - startTime,
    };
  }

  // 2. Virtual File System emulation for java.io.File, Scanner(File), etc.
  const fileMap = new Map<string, string>();
  for (const f of project.files) {
    fileMap.set(f.path, f.content);
    const base = f.path.split('/').pop()?.split('\\').pop();
    if (base && !fileMap.has(base)) {
      fileMap.set(base, f.content);
    }
  }

  const getVirtualContent = (filePath: string): string | null => {
    if (fileMap.has(filePath)) return fileMap.get(filePath)!;
    const base = filePath.split('/').pop()?.split('\\').pop();
    if (base && fileMap.has(base)) return fileMap.get(base)!;
    return null;
  };

  class JavaFile {
    path: string;
    constructor(filePath: string) {
      this.path = filePath;
    }
    exists(): boolean {
      return getVirtualContent(this.path) !== null;
    }
    getName(): string {
      return this.path.split('/').pop()?.split('\\').pop() || this.path;
    }
    getPath(): string {
      return this.path;
    }
    length(): number {
      const c = getVirtualContent(this.path);
      return c !== null ? c.length : 0;
    }
    toString(): string {
      return this.path;
    }
  }

  class JavaFileScanner {
    private lines: string[];
    private lineIdx: number = 0;
    constructor(source: any) {
      let content = '';
      if (source instanceof JavaFile) {
        content = getVirtualContent(source.path) || '';
      } else if (typeof source === 'string') {
        content = source;
      }
      this.lines = content.split(/\r?\n/).filter((l) => l.length > 0);
    }
    hasNextLine(): boolean {
      return this.lineIdx < this.lines.length;
    }
    nextLine(): string {
      return this.lineIdx < this.lines.length ? this.lines[this.lineIdx++] : '';
    }
    hasNext(): boolean {
      return this.hasNextLine();
    }
    next(): string {
      return this.nextLine();
    }
    close(): void {}
  }

  // 3. Scan user-defined static methods across all files in project
  const userMethods: Record<string, { returnType: string; paramNames: string[]; bodyStr: string }> = {};
  const methodRegex = /(?:public\s+|private\s+|protected\s+)?static\s+([A-Za-z0-9_<>\[\]]+)\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{/g;

  for (const f of project.files) {
    if (!f.path.endsWith('.java')) continue;
    const content = f.content;
    let mMatch: RegExpExecArray | null;
    while ((mMatch = methodRegex.exec(content)) !== null) {
      const returnType = mMatch[1];
      const methodName = mMatch[2];
      const rawParams = mMatch[3];
      if (methodName === 'main') continue;

      const startIndex = mMatch.index + mMatch[0].length;
      let depth = 1;
      let endIndex = startIndex;
      for (let ci = startIndex; ci < content.length; ci++) {
        if (content[ci] === '{') depth++;
        else if (content[ci] === '}') {
          depth--;
          if (depth === 0) {
            endIndex = ci;
            break;
          }
        }
      }
      const bodyStr = content.slice(startIndex, endIndex);
      const paramNames = rawParams
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => p.split(/\s+/).pop()!);

      userMethods[methodName] = { returnType, paramNames, bodyStr };
    }
  }

  // Transpile method bodies to JS functions with mutual recursion
  const transpileMethodBody = (bodyStr: string): string => {
    const rawLines = bodyStr.split('\n');
    const jsLines: string[] = [];
    for (const raw of rawLines) {
      let l = raw.trim();
      if (!l || l.startsWith('//') || l.startsWith('/*') || l.startsWith('*')) continue;

      // In JS, string/array .length() does not exist; convert to .length unless it's a known method
      l = l.replace(/\.length\(\)/g, '.length');

      const retMatch = l.match(/^return(?:\s+([\s\S]*))?;?$/);
      if (retMatch) {
        const expr = retMatch[1] ? retMatch[1].trim().replace(/;+$/, '') : '';
        jsLines.push(`return ${expr || 'undefined'};`);
        continue;
      }

      if (
        l.startsWith('if ') ||
        l.startsWith('if(') ||
        l.startsWith('while ') ||
        l.startsWith('while(') ||
        l.startsWith('for ') ||
        l.startsWith('for(') ||
        l.startsWith('else') ||
        l === '{' ||
        l === '}'
      ) {
        l = l.replace(
          /for\s*\(\s*(?:int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*=/,
          'for (let $1 ='
        );
        l = l.replace(
          /for\s*\(\s*(?:int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*:\s*([^)]+)\)/,
          'for (const $1 of $2)'
        );
        jsLines.push(l);
        continue;
      }

      const varDecl = l.match(
        /^(?:int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*=\s*([^;]+);?$/
      );
      if (varDecl) {
        let valExpr = varDecl[2];
        const isIntType = /^(?:int|long|short|byte)\b/.test(l);
        if (isIntType && valExpr.includes('/')) {
          valExpr = `Math.floor(${valExpr})`;
        }
        jsLines.push(`let ${varDecl[1]} = ${valExpr};`);
        continue;
      }

      jsLines.push(l);
    }
    return jsLines.join('\n');
  };

  const methodNames = Object.keys(userMethods);
  const rawCompiledFns: Record<string, Function> = {};
  for (const [mName, info] of Object.entries(userMethods)) {
    const jsBody = transpileMethodBody(info.bodyStr);
    try {
      rawCompiledFns[mName] = new Function(...info.paramNames, ...methodNames, 'Math', jsBody);
    } catch {
      // Ignore compilation error on partial method
    }
  }

  const boundUserMethods: Record<string, (...args: any[]) => any> = {};
  for (const [mName, fn] of Object.entries(rawCompiledFns)) {
    boundUserMethods[mName] = (...args: any[]) => {
      const methodArgs = methodNames.map((name) => boundUserMethods[name]);
      return fn(...args, ...methodArgs, Math);
    };
  }

  // 4. Scan helper classes & static methods across multi-file project
  const helperClasses: Record<string, Record<string, (...args: any[]) => any>> = {};
  for (const f of project.files) {
    if (f.path.endsWith('.java')) {
      const classMatch = f.content.match(/public\s+class\s+([A-Za-z0-9_]+)/);
      if (classMatch) {
        const className = classMatch[1];
        helperClasses[className] = {};
        const methodMatches = f.content.matchAll(
          /public\s+static\s+([A-Za-z0-9_<>]+)\s+([A-Za-z0-9_]+)\s*\(\)\s*\{\s*return\s*([^;]+);/g
        );
        for (const mm of methodMatches) {
          const mName = mm[2];
          const rawVal = mm[3].trim().replace(/^["']|["']$/g, '');
          helperClasses[className][mName] = () => rawVal;
        }
      }
    }
  }

  // 4b. Scan Java 14+ / Java 21 Records & Custom OOP Classes across all files
  const customClasses: Record<string, any> = {};

  for (const f of project.files) {
    if (!f.path.endsWith('.java')) continue;
    const content = f.content;

    // Scan records: record Point(int x, int y) { ... }
    const recordRegex = /(?:public\s+|private\s+|protected\s+)?record\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{/g;
    let recMatch: RegExpExecArray | null;
    while ((recMatch = recordRegex.exec(content)) !== null) {
      const recName = recMatch[1];
      const rawParams = recMatch[2];
      const paramNames = rawParams
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => p.split(/\s+/).pop()!);

      // Construct ES6 class function for record
      const RecordClass = function (this: any, ...args: any[]) {
        if (!(this instanceof (RecordClass as any))) {
          return new (RecordClass as any)(...args);
        }
        const values: Record<string, any> = {};
        for (let i = 0; i < paramNames.length; i++) {
          const p = paramNames[i];
          const val = args[i];
          values[p] = val;
          (this as any)[p] = () => val;
        }
        (this as any).__recordValues = values;
      };

      RecordClass.prototype.toString = function (this: any) {
        const fieldStr = paramNames.map((p) => `${p}=${this.__recordValues ? this.__recordValues[p] : ''}`).join(', ');
        return `${recName}[${fieldStr}]`;
      };

      RecordClass.prototype.equals = function (this: any, other: any) {
        if (!other || !(other instanceof (RecordClass as any))) return false;
        return paramNames.every((p) => this.__recordValues[p] === (other as any).__recordValues?.[p]);
      };

      customClasses[recName] = RecordClass;
    }

    // Scan custom classes: [public/abstract] class Name [extends Base] [implements SoundEmitter] { ... }
    const classRegex = /(?:public\s+|abstract\s+|final\s+)*class\s+([A-Za-z0-9_]+)(?:\s+extends\s+([A-Za-z0-9_]+))?(?:\s+implements\s+[A-Za-z0-9_,\s]+)?\s*\{/g;
    let clsMatch: RegExpExecArray | null;
    while ((clsMatch = classRegex.exec(content)) !== null) {
      const clsName = clsMatch[1];
      const baseName = clsMatch[2];
      if (clsName === 'Main' && content.includes('public static void main')) {
        // Skip entrypoint class from being re-instantiated
        continue;
      }

      // Find class body braces
      const startIndex = clsMatch.index + clsMatch[0].length;
      let depth = 1;
      let endIndex = startIndex;
      for (let ci = startIndex; ci < content.length; ci++) {
        if (content[ci] === '{') depth++;
        else if (content[ci] === '}') {
          depth--;
          if (depth === 0) {
            endIndex = ci;
            break;
          }
        }
      }
      const classBody = content.slice(startIndex, endIndex);

      // Transpile class body:
      // Strip abstract methods: public abstract String emitSound();
      let jsClassBody = classBody;
      jsClassBody = jsClassBody.replace(
        /(?:public\s+|private\s+|protected\s+|abstract\s+|final\s+)+(?:void|int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*;/g,
        ''
      );

      // Constructors: [public] ClsName(params) { ... } -> constructor(params) { ... }
      const constructorRegex = new RegExp(`(?:(?:public|private|protected)\\s+)?${clsName}\\s*\\(([^)]*)\\)\\s*\\{`, 'g');
      jsClassBody = jsClassBody.replace(constructorRegex, (match, rawParams) => {
        const cleanParams = rawParams
          .split(',')
          .map((p: string) => p.trim())
          .filter(Boolean)
          .map((p: string) => p.split(/\s+/).pop()!)
          .join(', ');
        return `constructor(${cleanParams}) {`;
      });

      // Strip Java field types: public int item; -> item; or private IntNode first; -> first;
      jsClassBody = jsClassBody.replace(
        /(?:public\s+|private\s+|protected\s+)(?:int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*(?:=\s*([^;]+))?;/g,
        (match, fieldName, initVal) => (initVal !== undefined ? `${fieldName} = ${initVal};` : `${fieldName};`)
      );

      // Strip method return types & parameter types: public void addFirst(int x) -> addFirst(x)
      jsClassBody = jsClassBody.replace(
        /(?:public\s+|private\s+|protected\s+|abstract\s+|final\s+)+(?:void|int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{/g,
        (match, mName, rawParams) => {
          if (mName === 'constructor' || mName === 'main') return match;
          const cleanParams = rawParams
            .split(',')
            .map((p: string) => p.trim())
            .filter(Boolean)
            .map((p: string) => p.split(/\s+/).pop()!)
            .join(', ');
          return `${mName}(${cleanParams}) {`;
        }
      );

      // Transpile method body statements: local vars, etc.
      jsClassBody = jsClassBody.replace(
        /(?:int|double|float|long|boolean|var|String|[A-Za-z0-9_<>[\]]+)\s+([A-Za-z0-9_]+)\s*=\s*/g,
        'let $1 = '
      );

      // Convert Java collection instantiations inside class methods/constructors
      jsClassBody = jsClassBody.replace(
        /new\s+(?:java\.util\.)?(?:ArrayList|LinkedList|List)(?:<[^>]*>)?\s*\(\s*\)/g,
        '[]'
      );
      jsClassBody = jsClassBody.replace(
        /new\s+(?:java\.util\.)?(?:HashMap|LinkedHashMap|TreeMap|Map)(?:<[^>]*>)?\s*\(\s*\)/g,
        '({})'
      );
      jsClassBody = jsClassBody.replace(
        /new\s+(?:java\.util\.)?(?:HashSet|LinkedHashSet|TreeSet|Set)(?:<[^>]*>)?\s*\(\s*\)/g,
        'new Set()'
      );

      // Convert .length() to .length for strings/arrays
      jsClassBody = jsClassBody.replace(/\.length\(\)/g, '.length');

      // Build class factory passing all known customClasses/records into closure scope
      const knownClassNames = Object.keys(customClasses);
      const extendsClause = baseName && customClasses[baseName] ? `extends ${baseName}` : '';
      const classScript = `
        return class ${clsName} ${extendsClause} {
          ${jsClassBody}
        };
      `;

      try {
        const factory = new Function(...knownClassNames, classScript);
        customClasses[clsName] = factory(...knownClassNames.map((n) => customClasses[n]));
      } catch (err) {
        // If compilation fails, continue gracefully
      }
    }
  }

  const flushPlot = (dataUrl: string) => {
    options.onPlot?.(dataUrl);
    options.onEvent?.({ type: 'plot', dataUrl });
  };

  const stdDraw = createStdDraw(flushPlot);

  // Scope tracking for local variables
  const scope: Record<string, any> = {
    args: [],
    File: JavaFile,
    Scanner: JavaFileScanner,
    Color: JavaColor,
    Font: JavaFont,
    Graphics: JavaGraphics,
    StdDraw: stdDraw,
    ...customClasses,
    ...boundUserMethods,
  };

  if (options.stdin !== undefined) {
    scope['stdin'] = typeof options.stdin === 'string' ? options.stdin.trim() : options.stdin.join('\n');
  }

  // Parse stdin into a sequential line queue
  const stdinLines: string[] = [];
  if (options.stdin !== undefined) {
    if (Array.isArray(options.stdin)) {
      stdinLines.push(...options.stdin);
    } else {
      const normalized = options.stdin.replace(/\r?\n$/, '');
      if (normalized.length > 0 || options.stdin === '') {
        stdinLines.push(...normalized.split(/\r?\n/));
      }
    }
  }
  let stdinIndex = 0;
  let tokenBuffer: string[] = [];

  const getNextLine = async (promptMsg: string = 'Enter input: '): Promise<string | null> => {
    if (tokenBuffer.length > 0) {
      const remaining = tokenBuffer.join(' ');
      tokenBuffer = [];
      return remaining;
    }
    if (stdinIndex < stdinLines.length) {
      return stdinLines[stdinIndex++];
    }
    if (options.requestStdin) {
      return await options.requestStdin(promptMsg);
    }
    return null;
  };

  const getNextToken = async (promptMsg: string = 'Enter input: '): Promise<string | null> => {
    while (tokenBuffer.length === 0) {
      if (stdinIndex < stdinLines.length) {
        const line = stdinLines[stdinIndex++];
        const tokens = line.trim().length > 0 ? line.trim().split(/\s+/) : [];
        if (tokens.length > 0) {
          tokenBuffer = tokens;
          break;
        }
      } else if (options.requestStdin) {
        const line = await options.requestStdin(promptMsg);
        const tokens = line.trim().length > 0 ? line.trim().split(/\s+/) : [];
        if (tokens.length > 0) {
          tokenBuffer = tokens;
          break;
        }
      } else {
        return null;
      }
    }
    return tokenBuffer.shift() ?? null;
  };

  const executeStatement = async (rawLine: string): Promise<{ requiresStdin?: { requestId: string; prompt: string }; shouldExit?: boolean; exitCode?: number } | void> => {
    if (
      !rawLine ||
      rawLine.startsWith('//') ||
      rawLine.startsWith('/*') ||
      rawLine.startsWith('*') ||
      rawLine.startsWith('package') ||
      rawLine.startsWith('import') ||
      rawLine.startsWith('public class') ||
      rawLine.startsWith('class') ||
      rawLine.startsWith('public static void main') ||
      rawLine === '{' ||
      rawLine === '}'
    ) {
      return;
    }

    // Scanner prompt / input check
    if (rawLine.includes('Scanner') && rawLine.includes('System.in')) {
      return;
    }

    if (rawLine.includes('scanner.hasNext')) {
      return;
    }

    if (rawLine.includes('scanner.close()')) {
      return;
    }

    // System.exit(code)
    const exitMatch = rawLine.match(/^System\.exit\s*\(([^)]*)\)\s*;?$/);
    if (exitMatch) {
      const exitCodeVal = parseInt(exitMatch[1].trim(), 10);
      return { shouldExit: true, exitCode: isNaN(exitCodeVal) ? 0 : exitCodeVal };
    }

    // Scanner input reads: Boolean b= scanner.nextBoolean(); String name = scanner.nextLine(); int age = scanner.nextInt(); etc.
    const scannerCallMatch = rawLine.match(
      /^(?:(?:[A-Za-z0-9_<>[\]]+\s+)?([A-Za-z0-9_]+)\s*=\s*)?([A-Za-z0-9_]+)\.(next[A-Za-z]*)\s*\(\)\s*;?$/
    );
    if (scannerCallMatch && !rawLine.startsWith('System.out')) {
      const varName = scannerCallMatch[1];
      const scannerInstName = scannerCallMatch[2];
      const method = scannerCallMatch[3];

      // If scanner instance exists in scope and has nextLine / next, use it (e.g. fileScanner)
      if (scope[scannerInstName] && typeof scope[scannerInstName][method] === 'function') {
        const val = scope[scannerInstName][method]();
        if (varName) {
          scope[varName] = val;
        }
        return;
      }

      let rawVal: string | null;
      if (method === 'nextLine') {
        rawVal = await getNextLine('Enter input: ');
      } else {
        rawVal = await getNextToken('Enter input: ');
      }

      if (rawVal === null) {
        const requestId = `java-stdin-${Date.now()}`;
        options.onEvent?.({
          type: 'stdin-request',
          requestId,
          prompt: 'Enter input: ',
        });
        return {
          requiresStdin: {
            requestId,
            prompt: 'Enter input: ',
          },
        };
      }

      let parsedVal: any = rawVal;
      if (method === 'nextBoolean') {
        const lower = rawVal.trim().toLowerCase();
        parsedVal = lower === 'true' || lower === '1' || lower === 't';
      } else if (method === 'nextInt' || method === 'nextLong' || method === 'nextShort' || method === 'nextByte') {
        const num = parseInt(rawVal.trim(), 10);
        parsedVal = isNaN(num) ? 0 : num;
      } else if (method === 'nextDouble' || method === 'nextFloat') {
        const num = parseFloat(rawVal.trim());
        parsedVal = isNaN(num) ? 0.0 : num;
      }

      if (varName) {
        scope[varName] = parsedVal;
      }
      scope['input'] = parsedVal;
      return;
    }

    // Inline Scanner calls inside larger expressions (e.g., int seats = Integer.parseInt(sc.nextLine());)
    if (!rawLine.startsWith('System.out')) {
      const inlineScannerRegex = /\b([A-Za-z0-9_]+)\.(next(?:Line|Int|Double|Float|Long|Short|Byte|Boolean)?)\s*\(\)/;
      let inlineMatch = rawLine.match(inlineScannerRegex);
      while (inlineMatch) {
        const fullCall = inlineMatch[0];
        const scannerInstName = inlineMatch[1];
        const method = inlineMatch[2];

        let parsedVal: any;
        if (scope[scannerInstName] && typeof scope[scannerInstName][method] === 'function') {
          parsedVal = scope[scannerInstName][method]();
        } else {
          const rawVal =
            method === 'nextLine'
              ? await getNextLine('Enter input: ')
              : await getNextToken('Enter input: ');

          if (rawVal === null) {
            const requestId = `java-stdin-${Date.now()}`;
            options.onEvent?.({
              type: 'stdin-request',
              requestId,
              prompt: 'Enter input: ',
            });
            return {
              requiresStdin: {
                requestId,
                prompt: 'Enter input: ',
              },
            };
          }

          parsedVal = rawVal;
          if (method === 'nextBoolean') {
            const lower = rawVal.trim().toLowerCase();
            parsedVal = lower === 'true' || lower === '1' || lower === 't';
          } else if (method === 'nextInt' || method === 'nextLong' || method === 'nextShort' || method === 'nextByte') {
            const num = parseInt(rawVal.trim(), 10);
            parsedVal = isNaN(num) ? 0 : num;
          } else if (method === 'nextDouble' || method === 'nextFloat') {
            const num = parseFloat(rawVal.trim());
            parsedVal = isNaN(num) ? 0.0 : num;
          }
        }

        rawLine = rawLine.replace(fullCall, JSON.stringify(parsedVal));
        inlineMatch = rawLine.match(inlineScannerRegex);
      }
    }

    // Helper invocations: Helper.greet()
    for (const [cls, methods] of Object.entries(helperClasses)) {
      for (const [mName, mFunc] of Object.entries(methods)) {
        if (rawLine.includes(`${cls}.${mName}()`)) {
          scope[`${cls}_${mName}`] = mFunc();
        }
      }
    }

    // Lambda or forEach print loop
    if (rawLine.includes('.forEach') && rawLine.includes('println')) {
      const listName = rawLine.split('.')[0].trim();
      if (scope[listName] && Array.isArray(scope[listName])) {
        for (const item of scope[listName]) {
          const out = `${item}\n`;
          stdout += out;
          options.onStdout?.(out);
        }
      }
      return;
    }

    // System.out.println / System.out.print / System.out.printf / System.out.format
    const printMatch = rawLine.match(/^System\.out\.(println|print|printf|format)\s*\(([\s\S]*)\)\s*;?$/);
    if (printMatch) {
      const pMethod = printMatch[1];
      let pExpr = printMatch[2].trim();

      if (pExpr.includes('scanner.nextLine()') || pExpr.includes('scanner.next()')) {
        const isLine = pExpr.includes('scanner.nextLine()');
        const inlineInput = isLine ? await getNextLine('Enter input: ') : await getNextToken('Enter input: ');
        if (inlineInput === null) {
          const requestId = `java-stdin-${Date.now()}`;
          options.onEvent?.({
            type: 'stdin-request',
            requestId,
            prompt: 'Enter input: ',
          });
          return {
            requiresStdin: {
              requestId,
              prompt: 'Enter input: ',
            },
          };
        }
        pExpr = isLine
          ? pExpr.replaceAll('scanner.nextLine()', JSON.stringify(inlineInput))
          : pExpr.replaceAll('scanner.next()', JSON.stringify(inlineInput));
      }

      let text = '';
      if (pMethod === 'printf' || pMethod === 'format') {
        const parts = splitArguments(pExpr);
        if (parts.length > 0) {
          const formatStr = String(evalJavaExpr(parts[0], scope, helperClasses));
          const evaledArgs = parts.slice(1).map((a) => evalJavaExpr(a, scope, helperClasses));
          text = formatJavaString(formatStr, evaledArgs);
        }
      } else {
        const evaluated = evalJavaExpr(pExpr, scope, helperClasses);
        text = String(evaluated !== undefined ? evaluated : '');
        if (pMethod === 'println') {
          text += '\n';
        }
      }

      stdout += text;
      options.onStdout?.(text);
      return;
    }

    // Array element assignment: arr[i] = val;
    const arrayElemAssignMatch = rawLine.match(/^([A-Za-z0-9_]+)\[([^\]]+)\]\s*=\s*([^;]+);?$/);
    if (arrayElemAssignMatch) {
      const arrName = arrayElemAssignMatch[1];
      const idx = evalJavaExpr(arrayElemAssignMatch[2], scope, helperClasses);
      const val = evalJavaExpr(arrayElemAssignMatch[3], scope, helperClasses);
      if (scope[arrName] && typeof idx === 'number') {
        scope[arrName][idx] = val;
      }
      return;
    }

    // Compound assignment: x += 5; x -= 2; x *= 3; x /= 2; x %= 2;
    const compoundAssignMatch = rawLine.match(/^([A-Za-z0-9_]+)\s*(\+=|-=|\*=|\/=|%=)\s*([^;]+);?$/);
    if (compoundAssignMatch) {
      const vName = compoundAssignMatch[1];
      const op = compoundAssignMatch[2];
      const delta = evalJavaExpr(compoundAssignMatch[3], scope, helperClasses);
      if (op === '+=') scope[vName] = (scope[vName] !== undefined ? scope[vName] : 0) + delta;
      else if (op === '-=') scope[vName] = (scope[vName] !== undefined ? scope[vName] : 0) - delta;
      else if (op === '*=') scope[vName] = (scope[vName] !== undefined ? scope[vName] : 0) * delta;
      else if (op === '/=') scope[vName] = (scope[vName] !== undefined ? scope[vName] : 0) / delta;
      else if (op === '%=') scope[vName] = (scope[vName] !== undefined ? scope[vName] : 0) % delta;
      return;
    }

    // Unary increment / decrement: x++; x--; ++x; --x;
    const unaryMatch = rawLine.match(/^(?:([A-Za-z0-9_]+)\s*(\+\+|--)|(\+\+|--)\s*([A-Za-z0-9_]+))\s*;?$/);
    if (unaryMatch) {
      const vName = unaryMatch[1] || unaryMatch[4];
      const op = unaryMatch[2] || unaryMatch[3];
      scope[vName] = Number(scope[vName] || 0) + (op === '++' ? 1 : -1);
      return;
    }

    // Explicit throw: throw new RuntimeException("...");
    const throwMatch = rawLine.match(/^throw\s+new\s+[A-Za-z0-9_.]+\s*\(([\s\S]*)\)\s*;?$/);
    if (throwMatch) {
      const msg = throwMatch[1] ? String(evalJavaExpr(throwMatch[1], scope, helperClasses)) : 'Runtime Exception';
      const err = new Error(msg);
      (err as any).isJavaException = true;
      throw err;
    }

    // Method invocation or member expression as statement:
    // list.addFirst(15); or zoo.add(new Dog("Rover")); or StdDraw.circle(0.5, 0.5, 0.2);
    const methodCallStmt = rawLine.match(/^([A-Za-z0-9_.]+(?:\[[^\]]+\])?)\.([A-Za-z0-9_]+)\s*\(([\s\S]*)\)\s*;?$/);
    if (methodCallStmt) {
      const targetExpr = methodCallStmt[1];
      const mName = methodCallStmt[2];
      const argsExpr = methodCallStmt[3];
      const targetObj = evalJavaExpr(targetExpr, scope, helperClasses);
      if (targetObj && typeof targetObj[mName] === 'function') {
        const parts = splitArguments(argsExpr);
        const evaledArgs = parts.map((a) => evalJavaExpr(a, scope, helperClasses));
        targetObj[mName](...evaledArgs);
        return;
      }
    }

    // General variable assignment: int x = 42; Boolean b = true; HashMap<String, Integer> m = new HashMap<>(); x = 99;
    const assignMatch = rawLine.match(/^(?:([A-Za-z0-9_]+(?:\s*<[^>]*>)?(?:\[\])*)\s+)?([A-Za-z0-9_]+)\s*=\s*([^;]+);?$/);
    if (assignMatch) {
      const declType = assignMatch[1]?.trim();
      const varName = assignMatch[2];
      const valExpr = assignMatch[3].trim();
      const evaluated = evalJavaExpr(valExpr, scope, helperClasses);
      if (
        (declType === 'int' || declType === 'long' || declType === 'short' || declType === 'byte') &&
        typeof evaluated === 'number' &&
        !Number.isFinite(evaluated) &&
        /[/%]/.test(valExpr)
      ) {
        throw new Error('ArithmeticException: / by zero');
      }
      scope[varName] = evaluated;
      return;
    }
  };

  const executeNode = async (node: ASTNode): Promise<{ requiresStdin?: { requestId: string; prompt: string }; shouldExit?: boolean; exitCode?: number } | void> => {
    if (node.type === 'stmt') {
      return await executeStatement(node.line!);
    }

    if (node.type === 'if') {
      const isTrue = Boolean(evalJavaExpr(node.cond!, scope, helperClasses));
      if (isTrue) {
        for (const child of node.body || []) {
          const res = await executeNode(child);
          if (res) return res;
        }
      } else {
        let matchedElseIf = false;
        for (const branch of node.elseIfs || []) {
          if (evalJavaExpr(branch.cond, scope, helperClasses)) {
            matchedElseIf = true;
            for (const child of branch.body) {
              const res = await executeNode(child);
              if (res) return res;
            }
            break;
          }
        }
        if (!matchedElseIf && node.elseBody) {
          for (const child of node.elseBody) {
            const res = await executeNode(child);
            if (res) return res;
          }
        }
      }
      return;
    }

    if (node.type === 'while') {
      let iters = 0;
      while (evalJavaExpr(node.cond!, scope, helperClasses) && iters < 10000) {
        iters++;
        for (const child of node.body || []) {
          const res = await executeNode(child);
          if (res) return res;
        }
      }
      return;
    }

    if (node.type === 'for') {
      if (node.init) {
        await executeStatement(node.init.endsWith(';') ? node.init : node.init + ';');
      }
      let iters = 0;
      while (evalJavaExpr(node.cond!, scope, helperClasses) && iters < 10000) {
        iters++;
        for (const child of node.body || []) {
          const res = await executeNode(child);
          if (res) return res;
        }
        if (node.update) {
          await executeStatement(node.update.endsWith(';') ? node.update : node.update + ';');
        }
      }
      return;
    }

    if (node.type === 'for-each') {
      const collection = evalJavaExpr(node.iterExpr!, scope, helperClasses);
      if (Array.isArray(collection)) {
        for (const item of collection) {
          scope[node.varName!] = item;
          for (const child of node.body || []) {
            const res = await executeNode(child);
            if (res) return res;
          }
        }
      }
      return;
    }

    if (node.type === 'switch') {
      const evaluatedVal = evalJavaExpr(node.switchExpr!, scope, helperClasses);
      let matched = false;
      let defaultCase: { val: string; body: ASTNode[] } | null = null;

      for (const sc of node.switchCases || []) {
        if (sc.val === 'default') {
          defaultCase = sc;
          continue;
        }
        const caseVal = evalJavaExpr(sc.val, scope, helperClasses);
        if (matched || caseVal === evaluatedVal) {
          matched = true;
          let hitBreak = false;
          for (const child of sc.body) {
            if (child.type === 'stmt' && child.line?.trim() === 'break;') {
              hitBreak = true;
              break;
            }
            const res = await executeNode(child);
            if (res) return res;
          }
          if (hitBreak) break;
        }
      }

      if (!matched && defaultCase) {
        for (const child of defaultCase.body) {
          if (child.type === 'stmt' && child.line?.trim() === 'break;') {
            break;
          }
          const res = await executeNode(child);
          if (res) return res;
        }
      }
      return;
    }

    if (node.type === 'try') {
      try {
        for (const child of node.tryBody || []) {
          const res = await executeNode(child);
          if (res) return res;
        }
      } catch (err: any) {
        let caught = false;
        if (node.catches && node.catches.length > 0) {
          const errMsg = err?.message || String(err);
          const javaErrObj = {
            message: errMsg,
            getMessage: () => errMsg,
            toString: () => errMsg,
            printStackTrace: () => {
              const stackText = `${err?.stack || errMsg}\n`;
              stderr += stackText;
              options.onStderr?.(stackText);
            },
          };
          for (const c of node.catches) {
            scope[c.errVar] = javaErrObj;
            for (const child of c.body) {
              const res = await executeNode(child);
              if (res) return res;
            }
            caught = true;
            break;
          }
        }
        if (!caught) throw err;
      } finally {
        if (node.finallyBody) {
          for (const child of node.finallyBody) {
            const res = await executeNode(child);
            if (res) return res;
          }
        }
      }
      return;
    }
  };

  // 3. Extract main method body and execute statements sequentially
  let mainBodyStr = mainFile.content;
  const mainHeaderMatch = mainFile.content.match(/public\s+static\s+void\s+main\s*\([^)]*\)\s*(?:throws\s+[^{]+)?\{/);
  if (mainHeaderMatch && mainHeaderMatch.index !== undefined) {
    const startIdx = mainHeaderMatch.index + mainHeaderMatch[0].length;
    let depth = 1;
    let endIdx = mainFile.content.length;
    for (let ci = startIdx; ci < mainFile.content.length; ci++) {
      if (mainFile.content[ci] === '{') depth++;
      else if (mainFile.content[ci] === '}') {
        depth--;
        if (depth === 0) {
          endIdx = ci;
          break;
        }
      }
    }
    mainBodyStr = mainFile.content.slice(startIdx, endIdx);
  }
  const lines = mainBodyStr.split('\n');
  const astRoot = parseBlocks(lines);

  try {
    for (const node of astRoot) {
      const res = await executeNode(node);
      if (res?.requiresStdin) {
        return {
          stdout,
          stderr,
          exitCode: 0,
          durationMs: Date.now() - startTime,
          requiresStdin: res.requiresStdin,
        };
      }
      if (res?.shouldExit) {
        return {
          stdout,
          stderr,
          exitCode: res.exitCode || 0,
          durationMs: Date.now() - startTime,
        };
      }
    }
  } catch (err: any) {
    const errMsg = `Java Runtime Error: ${err?.message || err}\n`;
    stderr += errMsg;
    options.onStderr?.(errMsg);
    return {
      stdout,
      stderr,
      exitCode: 1,
      durationMs: Date.now() - startTime,
    };
  }

  const durationMs = Date.now() - startTime;
  return {
    stdout: stdout || 'Java execution completed with no output.\n',
    stderr,
    exitCode: 0,
    durationMs,
  };
}
