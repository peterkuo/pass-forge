'use strict';

// Cryptographically secure password/passphrase generator & honest entropy estimator.
// Uses Web Crypto getRandomValues with rejection sampling (zero modulo bias, no Math.random).
const Forge = (() => {
  const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const LOWER = 'abcdefghijklmnopqrstuvwxyz';
  const DIGITS = '0123456789';
  const SYMBOLS = '!@#$%^&*()-_=+[]{}|;:,.<>?/~';
  const AMBIGUOUS = new Set(['0', 'O', 'o', '1', 'l', 'I', '|']);

  const ATTACKERS = Object.freeze({
    online: 100,        // Rate-limited online login attempts / sec
    slow: 1e4,          // Slow memory-hard hash (Argon2id / bcrypt) / sec
    fast: 1e11          // Fast offline GPU cluster (MD5 / SHA-256) / sec
  });

  const COMMON_WEAK = new Set([
    'password', 'password1', 'password123', 'passw0rd', '123456', '1234567', '12345678',
    '123456789', '1234567890', 'qwerty', 'qwertyuiop', 'qwerty123', 'abc123', 'abcdef',
    'letmein', 'welcome', 'admin', 'admin123', 'root', 'toor', 'iloveyou', 'dragon',
    'monkey', 'master', 'sunshine', 'football', 'princess', 'shadow', 'baseball', 'superman',
    'michael', 'ashley', 'bailey', 'trustno1', 'starwars', 'batman', 'charlie', 'donald',
    'harley', 'ranger', 'killer', 'pepper', 'ginger', 'secret', 'login', 'access', 'test',
    'test123', 'demo', 'guest', 'changeme', 'p@ssword', 'p@ssw0rd', 'asdfgh', 'zxcvbn'
  ]);

  const KEYBOARD_ROWS = [
    '1234567890-=',
    'qwertyuiop[]',
    'asdfghjkl;\'',
    'zxcvbnm,./',
    '!@#$%^&*()_+',
    'qazwsxedcrfvtgbyhnujmikolp'
  ];

  function getCrypto() {
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (!c || typeof c.getRandomValues !== 'function') {
      throw Error('Web Crypto API unavailable');
    }
    return c;
  }

  // Rejection sampling removes modulo bias completely.
  function cryptoRandomInt(max) {
    if (!Number.isInteger(max) || max <= 0 || max > 0x100000000) {
      throw RangeError('Upper bound must be an integer in [1, 2^32]');
    }
    if (max === 1) return 0;
    const c = getCrypto();
    const limit = 0x100000000 - (0x100000000 % max);
    const buf = new Uint32Array(1);
    let value;
    do {
      c.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function filterChars(set, excludeAmbiguous) {
    if (!excludeAmbiguous) return set;
    let out = '';
    for (const ch of set) {
      if (!AMBIGUOUS.has(ch)) out += ch;
    }
    return out;
  }

  function getCharPools(opts) {
    const ex = !!opts.excludeAmbiguous;
    const pools = [];
    if (opts.upper) pools.push(filterChars(UPPER, ex));
    if (opts.lower) pools.push(filterChars(LOWER, ex));
    if (opts.digits) pools.push(filterChars(DIGITS, ex));
    if (opts.symbols) pools.push(filterChars(SYMBOLS, ex));
    return pools.filter(p => p.length > 0);
  }

  function bigPow(base, exp) {
    return BigInt(base) ** BigInt(exp);
  }

  function bigLog2(n) {
    if (n <= 0n) return 0;
    const hex = n.toString(16);
    const bits = (hex.length - 1) * 4 + (32 - Math.clz32(parseInt(hex[0], 16)));
    if (bits <= 53) return Math.log2(Number(n));
    const shift = BigInt(bits - 53);
    const top = Number(n >> shift);
    return Math.log2(top) + (bits - 53);
  }

  // Exact entropy via inclusion-exclusion when each selected class must appear at least once.
  function exactPasswordEntropy(length, poolSizes) {
    const k = poolSizes.length;
    if (!k || length <= 0) return 0;
    const totalPool = poolSizes.reduce((a, b) => a + b, 0);
    if (length < k) return length * Math.log2(totalPool);
    let validCount = 0n;
    const subsets = 1 << k;
    for (let mask = 0; mask < subsets; mask++) {
      let pop = 0;
      let sum = 0;
      for (let i = 0; i < k; i++) {
        if (mask & (1 << i)) pop++;
        else sum += poolSizes[i];
      }
      const term = bigPow(sum, length);
      if (pop % 2 === 0) validCount += term;
      else validCount -= term;
    }
    return bigLog2(validCount);
  }

  function sanitizePasswordOpts(raw = {}) {
    const length = Math.max(8, Math.min(64, Math.round(Number(raw.length) || 20)));
    const opts = {
      length,
      upper: raw.upper !== false,
      lower: raw.lower !== false,
      digits: raw.digits !== false,
      symbols: raw.symbols !== false,
      excludeAmbiguous: !!raw.excludeAmbiguous,
      groupBy4: !!raw.groupBy4
    };
    if (!opts.upper && !opts.lower && !opts.digits && !opts.symbols) opts.lower = true;
    return opts;
  }

  function generatePassword(rawOpts) {
    const opts = sanitizePasswordOpts(rawOpts);
    const pools = getCharPools(opts);
    const combined = pools.join('');
    const chars = [];
    // Guarantee at least one character from every selected pool.
    for (const pool of pools) {
      if (chars.length < opts.length) {
        chars.push(pool[cryptoRandomInt(pool.length)]);
      }
    }
    while (chars.length < opts.length) {
      chars.push(combined[cryptoRandomInt(combined.length)]);
    }
    shuffle(chars);
    let raw = chars.join('');
    let display = raw;
    if (opts.groupBy4) {
      const groups = [];
      for (let i = 0; i < raw.length; i += 4) groups.push(raw.slice(i, i + 4));
      display = groups.join('-');
    }
    const poolSizes = pools.map(p => p.length);
    const entropy = exactPasswordEntropy(opts.length, poolSizes);
    return {
      value: display,
      raw,
      length: opts.length,
      poolSize: combined.length,
      entropy,
      tier: strengthTier(entropy),
      crackTimes: crackTimesForEntropy(entropy),
      mode: 'password'
    };
  }

  function getUniqueWordlist(rawWords) {
    const seen = new Set();
    const list = [];
    for (const w of rawWords || []) {
      const clean = String(w || '').trim().toLowerCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    }
    return list;
  }

  const WORD_LIST = typeof DICE_WORDS !== 'undefined' ? getUniqueWordlist(DICE_WORDS) : [];
  const WORD_SET = new Set(WORD_LIST);

  function sanitizePassphraseOpts(raw = {}) {
    const words = Math.max(3, Math.min(16, Math.round(Number(raw.words) || 6)));
    const allowedSep = ['-', '.', '_', ' ', ''];
    const separator = allowedSep.includes(raw.separator) ? raw.separator : '-';
    return {
      words,
      separator,
      capitalize: raw.capitalize !== false,
      includeDigit: raw.includeDigit !== false
    };
  }

  function generatePassphrase(rawOpts, customList) {
    const list = customList && customList.length ? customList : WORD_LIST;
    if (!list.length) throw Error('Wordlist is empty');
    const opts = sanitizePassphraseOpts(rawOpts);
    const chosen = [];
    const diceRolls = [];
    for (let i = 0; i < opts.words; i++) {
      const idx = cryptoRandomInt(list.length);
      let word = list[idx];
      if (opts.capitalize) word = word[0].toUpperCase() + word.slice(1);
      chosen.push(word);
      // Express index in base-6 dice notation when wordlist is 1,296 (6^4).
      if (list.length === 1296) {
        let n = idx;
        const d = [0, 0, 0, 0];
        for (let k = 3; k >= 0; k--) {
          d[k] = (n % 6) + 1;
          n = Math.floor(n / 6);
        }
        diceRolls.push(d.join(''));
      }
    }
    if (opts.includeDigit) {
      const pos = cryptoRandomInt(chosen.length);
      const digit = cryptoRandomInt(10);
      chosen[pos] = chosen[pos] + String(digit);
    }
    const value = chosen.join(opts.separator);
    const perWordBits = Math.log2(list.length);
    // Conservative honest entropy: deterministic Capitalize & separator add 0 bits.
    // Random digit placement across N words adds log2(N * 10) bits.
    const entropy = opts.words * perWordBits + (opts.includeDigit ? Math.log2(opts.words * 10) : 0);
    return {
      value,
      raw: value,
      wordCount: opts.words,
      wordlistSize: list.length,
      perWordBits,
      diceRolls,
      entropy,
      tier: strengthTier(entropy),
      crackTimes: crackTimesForEntropy(entropy),
      mode: 'passphrase'
    };
  }

  function strengthTier(entropy) {
    if (entropy <= 0) return { level: 0, key: 'strengthEmpty' };
    if (entropy < 36) return { level: 1, key: 'strengthVeryWeak' };
    if (entropy < 60) return { level: 2, key: 'strengthWeak' };
    if (entropy < 80) return { level: 3, key: 'strengthGood' };
    if (entropy < 120) return { level: 4, key: 'strengthStrong' };
    return { level: 5, key: 'strengthVeryStrong' };
  }

  // Average guesses to crack = 0.5 * 2^H => log10(seconds) = (H - 1)*log10(2) - log10(rate)
  function crackTimeInfo(entropyBits, rate) {
    if (!Number.isFinite(entropyBits) || entropyBits <= 0) return { key: 'timeInstant', n: null };
    const log10Seconds = (entropyBits - 1) * Math.LOG10E * Math.LN2 - Math.log10(rate);
    if (log10Seconds < -1) return { key: 'timeInstant', n: null };
    const sec = log10Seconds > 20 ? Infinity : Math.pow(10, log10Seconds);
    if (sec < 1) return { key: 'timeLessSec', n: null };
    if (sec < 60) return { key: 'timeSeconds', n: Math.round(sec) };
    const min = sec / 60;
    if (min < 60) return { key: 'timeMinutes', n: Math.round(min) };
    const hr = min / 60;
    if (hr < 24) return { key: 'timeHours', n: Math.round(hr) };
    const days = hr / 24;
    if (days < 30.5) return { key: 'timeDays', n: Math.round(days) };
    const months = days / 30.44;
    if (months < 12) return { key: 'timeMonths', n: Math.round(months) };
    const log10Years = log10Seconds - Math.log10(31557600);
    if (log10Years < 3) return { key: 'timeYears', n: Math.round(Math.pow(10, log10Years)) };
    if (log10Years < 6) return { key: 'timeThousandYears', n: Math.round(Math.pow(10, log10Years - 3)) };
    if (log10Years < 9) return { key: 'timeMillionYears', n: Math.round(Math.pow(10, log10Years - 6)) };
    if (log10Years < 12) return { key: 'timeBillionYears', n: Math.round(Math.pow(10, log10Years - 9)) };
    if (log10Years < 15) return { key: 'timeTrillionYears', n: Math.round(Math.pow(10, log10Years - 12)) };
    return { key: 'timeUniverse', n: null };
  }

  function crackTimesForEntropy(entropy) {
    return {
      online: crackTimeInfo(entropy, ATTACKERS.online),
      slow: crackTimeInfo(entropy, ATTACKERS.slow),
      fast: crackTimeInfo(entropy, ATTACKERS.fast)
    };
  }

  function hasSequence(str) {
    const low = str.toLowerCase();
    let runAsc = 1;
    let runDesc = 1;
    for (let i = 1; i < low.length; i++) {
      const a = low.charCodeAt(i - 1);
      const b = low.charCodeAt(i);
      const isAlphaNum = (a >= 97 && a <= 122 && b >= 97 && b <= 122) ||
        (a >= 48 && a <= 57 && b >= 48 && b <= 57);
      if (isAlphaNum && b === a + 1) {
        runAsc++;
        runDesc = 1;
      } else if (isAlphaNum && b === a - 1) {
        runDesc++;
        runAsc = 1;
      } else {
        runAsc = 1;
        runDesc = 1;
      }
      if (runAsc >= 4 || runDesc >= 4) return true;
    }
    return false;
  }

  function hasKeyboardWalk(str) {
    const low = str.toLowerCase();
    for (const row of KEYBOARD_ROWS) {
      const rev = row.split('').reverse().join('');
      for (let i = 0; i <= row.length - 4; i++) {
        if (low.includes(row.slice(i, i + 4)) || low.includes(rev.slice(i, i + 4))) {
          return true;
        }
      }
    }
    return false;
  }

  function hasRepeats(str) {
    if (/(.)\1{2,}/.test(str)) return true;
    if (/(.{2,6})\1+/.test(str)) return true;
    return false;
  }

  function hasDateOrYear(str) {
    return /(?:19|20)\d{2}/.test(str);
  }

  // Honest local heuristic strength estimator for user-typed passwords.
  function analyzePassword(input, customWordSet) {
    const text = String(input || '');
    const length = Array.from(text).length;
    if (!length) {
      return {
        length: 0,
        poolSize: 0,
        entropy: 0,
        tier: strengthTier(0),
        crackTimes: crackTimesForEntropy(0),
        flags: [],
        classes: { upper: false, lower: false, digits: false, symbols: false }
      };
    }

    const classes = {
      lower: /[a-z]/.test(text),
      upper: /[A-Z]/.test(text),
      digits: /[0-9]/.test(text),
      symbols: /[^A-Za-z0-9]/.test(text)
    };
    const hasNonAscii = /[^\x20-\x7E]/.test(text);
    let poolSize = 0;
    if (classes.lower) poolSize += 26;
    if (classes.upper) poolSize += 26;
    if (classes.digits) poolSize += 10;
    if (classes.symbols) poolSize += hasNonAscii ? 64 : 32;
    if (!poolSize) poolSize = 26;

    const flags = [];
    const low = text.toLowerCase();
    const compact = low.replace(/[\s\-_.]+/g, '');
    const wordSet = customWordSet || WORD_SET;

    // Check if it looks like a multi-word passphrase
    const tokens = low.split(/[\s\-_.]+/).filter(Boolean);
    const knownWords = tokens.filter(t => {
      const stripped = t.replace(/^\d+|\d+$/g, '');
      return stripped.length >= 3 && wordSet.has(stripped);
    });

    let entropy;
    if (tokens.length >= 3 && knownWords.length >= Math.ceil(tokens.length * 0.6)) {
      // Estimate conservatively as Diceware + small unknown bonus for non-wordlist tokens
      const unknown = tokens.length - knownWords.length;
      entropy = knownWords.length * Math.log2(Math.max(wordSet.size, 1024)) + unknown * 8;
      if (/\d/.test(text)) entropy += 3.3;
    } else {
      // Character-pool entropy discounted by unique character ratio
      const uniqueCount = new Set(Array.from(text)).size;
      const diversity = Math.min(1, uniqueCount / Math.min(length, 16) * 0.9 + 0.1);
      entropy = length * Math.log2(poolSize) * (length <= 12 ? 1 : 0.85 + 0.15 * diversity);
    }

    if (COMMON_WEAK.has(compact) || COMMON_WEAK.has(low.replace(/\d+$/, ''))) {
      entropy = Math.min(entropy, 14);
      flags.push('flagCommon');
    } else {
      for (const bad of ['password', 'qwerty', '123456', 'admin', 'letmein', 'welcome', 'iloveyou']) {
        if (low.includes(bad)) {
          entropy = Math.max(8, entropy - 20);
          flags.push('flagCommon');
          break;
        }
      }
    }

    if (hasRepeats(text)) {
      entropy *= 0.65;
      flags.push('flagRepeat');
    }
    if (hasSequence(text)) {
      entropy = Math.max(6, entropy - 14);
      flags.push('flagSequence');
    }
    if (hasKeyboardWalk(text)) {
      entropy = Math.max(6, entropy - 16);
      flags.push('flagKeyboard');
    }
    if (hasDateOrYear(text)) {
      entropy = Math.max(6, entropy - 10);
      flags.push('flagDate');
    }
    if (length < 12) {
      flags.push('flagShort');
    }
    if (tokens.length < 3 && knownWords.length === 1 && length <= 14) {
      entropy = Math.max(8, entropy - 12);
    }

    entropy = Math.max(0, Math.min(256, entropy));
    return {
      length,
      poolSize,
      entropy,
      tier: strengthTier(entropy),
      crackTimes: crackTimesForEntropy(entropy),
      flags: [...new Set(flags)],
      classes
    };
  }

  function classifyChar(ch) {
    if (ch >= '0' && ch <= '9') return 'digit';
    if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z')) return 'letter';
    return 'symbol';
  }

  return {
    UPPER,
    LOWER,
    DIGITS,
    SYMBOLS,
    AMBIGUOUS,
    ATTACKERS,
    WORD_LIST,
    cryptoRandomInt,
    sanitizePasswordOpts,
    sanitizePassphraseOpts,
    getCharPools,
    exactPasswordEntropy,
    generatePassword,
    generatePassphrase,
    strengthTier,
    crackTimeInfo,
    crackTimesForEntropy,
    analyzePassword,
    classifyChar
  };
})();

if (typeof module !== 'undefined') module.exports = Forge;
