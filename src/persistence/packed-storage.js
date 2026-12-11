// #1279: browsers keep about 5.2 million characters of localStorage per origin. A
// profile that finished the 9,880 quests is about 4.7 million characters of JSON (real
// profiles a fifth more), and recovery copies of it sit in the same space. Beyond a
// threshold no player reaches today, a value is stored packed, losslessly, under
// another key; every reader still sees the exact original text through this storage.
//
// Compatibility: an older version reads no plain key and starts as a new device (the
// account hydrates from the cloud); it never parses packed text as a profile. A key
// stays packed until it is removed, so a crash between the two writes of a switch
// always leaves the newest copy under the packed key.
export const PACKED_PREFIX = 'lumenPackedV1:';
export const PACK_THRESHOLD = 1500000;
const HEADER = /^1:(\d+):([0-9a-f]{8}):/;
const MAX_CODES = 32768; // one code per character, 32 + code < 0xD800: no surrogate
const OFFSET = 32;

function fnv(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const wellFormed = (text) =>
  typeof text.isWellFormed === 'function'
    ? text.isWellFormed()
    : !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);

// LZW over the UTF-8 bytes, dictionary frozen at 32,768 codes, one code per character.
export function packText(text) {
  if (typeof text !== 'string' || !wellFormed(text)) throw Error('PACK_UNSUPPORTED_TEXT');
  const bytes = new TextEncoder().encode(text);
  const out = [];
  if (bytes.length) {
    // Open addressing on (code, byte) pairs: 65,536 slots for at most 32,512 entries.
    const keys = new Int32Array(65536).fill(-1);
    const values = new Int32Array(65536);
    let next = 256;
    let w = bytes[0];
    for (let i = 1; i < bytes.length; i++) {
      const c = bytes[i];
      const key = (w << 8) | c;
      let slot = Math.imul(key, 0x9e3779b1) >>> 16;
      while (keys[slot] !== -1 && keys[slot] !== key) slot = (slot + 1) & 65535;
      if (keys[slot] === key) {
        w = values[slot];
        continue;
      }
      out.push(w);
      if (next < MAX_CODES) {
        keys[slot] = key;
        values[slot] = next++;
      }
      w = c;
    }
    out.push(w);
  }
  let body = '';
  for (let i = 0; i < out.length; i += 8192)
    body += String.fromCharCode(...out.slice(i, i + 8192).map((code) => code + OFFSET));
  return '1:' + bytes.length + ':' + fnv(text) + ':' + body;
}

export function unpackText(packed) {
  const header = typeof packed === 'string' ? HEADER.exec(packed) : null;
  if (!header) throw Error('PACK_INVALID');
  const size = Number(header[1]);
  const bytes = new Uint8Array(size);
  const prefix = new Int32Array(MAX_CODES);
  const suffix = new Uint8Array(MAX_CODES);
  const length = new Int32Array(MAX_CODES);
  const first = new Uint8Array(MAX_CODES);
  for (let i = 0; i < 256; i++) {
    prefix[i] = -1;
    suffix[i] = i;
    length[i] = 1;
    first[i] = i;
  }
  let next = 256;
  let at = 0;
  let previous = -1;
  const write = (code) => {
    const end = at + length[code];
    if (end > size) throw Error('PACK_INVALID');
    for (let k = end - 1, c = code; c !== -1; c = prefix[c]) bytes[k--] = suffix[c];
    at = end;
  };
  for (let i = header[0].length; i < packed.length; i++) {
    const code = packed.charCodeAt(i) - OFFSET;
    if (code < 0 || code >= MAX_CODES) throw Error('PACK_INVALID');
    if (previous === -1) {
      if (code >= 256) throw Error('PACK_INVALID');
      write(code);
      previous = code;
      continue;
    }
    if (code < next) {
      if (next < MAX_CODES) {
        prefix[next] = previous;
        suffix[next] = first[code];
        length[next] = length[previous] + 1;
        first[next] = first[previous];
        next++;
      }
      write(code);
    } else if (code === next && next < MAX_CODES) {
      prefix[next] = previous;
      suffix[next] = first[previous];
      length[next] = length[previous] + 1;
      first[next] = first[previous];
      next++;
      write(code);
    } else throw Error('PACK_INVALID');
    previous = code;
  }
  if (at !== size) throw Error('PACK_INVALID');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (fnv(text) !== header[2]) throw Error('PACK_INVALID');
  return text;
}

// A Storage with the same methods (getItem, setItem, removeItem, key, length, clear).
// `base` returns the real storage at each call, so a storage that throws keeps throwing.
export function createPackedStorage(base, { threshold = PACK_THRESHOLD } = {}) {
  const real = typeof base === 'function' ? base : () => base;
  let cache = null; // the last packed text read or written, with its original
  const unpack = (packed) => {
    if (cache?.packed === packed) return cache.text;
    const text = unpackText(packed);
    cache = { packed, text };
    return text;
  };
  const keys = () => {
    const storage = real();
    const seen = new Set();
    const list = [];
    for (let i = 0; i < storage.length; i++) {
      const physical = storage.key(i);
      if (physical === null) continue;
      const key = physical.startsWith(PACKED_PREFIX) ? physical.slice(PACKED_PREFIX.length) : physical;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(key);
      }
    }
    return list;
  };
  const storage = {
    getItem(key) {
      key = String(key);
      const store = real();
      if (key.startsWith(PACKED_PREFIX)) return store.getItem(key);
      const packed = store.getItem(PACKED_PREFIX + key);
      if (packed !== null) {
        try {
          return unpack(packed);
        } catch {
          // A damaged packed copy is never a profile: the plain value, if any, stays.
          return store.getItem(key);
        }
      }
      return store.getItem(key);
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      const store = real();
      const packedKey = PACKED_PREFIX + key;
      const alreadyPacked = !key.startsWith(PACKED_PREFIX) && store.getItem(packedKey) !== null;
      if (!key.startsWith(PACKED_PREFIX) && (alreadyPacked || value.length > threshold) && wellFormed(value)) {
        const packed = packText(value);
        store.setItem(packedKey, packed);
        cache = { packed, text: value };
        store.removeItem(key);
        return;
      }
      if (alreadyPacked) store.removeItem(packedKey);
      store.setItem(key, value);
    },
    removeItem(key) {
      key = String(key);
      const store = real();
      store.removeItem(key);
      if (!key.startsWith(PACKED_PREFIX)) store.removeItem(PACKED_PREFIX + key);
    },
    key(index) {
      return keys()[index] ?? null;
    },
    get length() {
      return keys().length;
    },
    clear() {
      cache = null;
      real().clear();
    },
    // The storage as the browser holds it, for space measurements.
    physicalStorage: () => real(),
  };
  return storage;
}
