'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'pass-forge.language';
const prefsStorageKey = 'pass-forge.prefs';
const MAX_HISTORY = 10;

const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
let toastTimer = 0;

function showToast(message, durationMs = 1800) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

const DEFAULT_PREFS = {
  mode: 'password',
  pw: {
    length: 20,
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
    excludeAmbiguous: false,
    groupBy4: false
  },
  pp: {
    words: 6,
    separator: '-',
    capitalize: true,
    includeDigit: true
  }
};

function normalizePrefs(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const mode = ['password', 'passphrase', 'check'].includes(obj.mode) ? obj.mode : 'password';
  return {
    mode,
    pw: Forge.sanitizePasswordOpts(obj.pw),
    pp: Forge.sanitizePassphraseOpts(obj.pp)
  };
}

function loadPrefs() {
  let saved = null;
  try {
    const raw = localStorage.getItem(prefsStorageKey);
    if (raw) saved = JSON.parse(raw);
  } catch {
    saved = null;
  }
  const prefs = normalizePrefs(saved);

  // Apply non-sensitive URL presets when provided (never reads/writes passwords).
  const q = new URLSearchParams(location.search);
  const qMode = q.get('mode');
  if (qMode === 'password' || qMode === 'passphrase' || qMode === 'check') prefs.mode = qMode;
  if (q.has('len')) prefs.pw.length = Number(q.get('len'));
  if (q.has('u')) prefs.pw.upper = q.get('u') === '1';
  if (q.has('l')) prefs.pw.lower = q.get('l') === '1';
  if (q.has('d')) prefs.pw.digits = q.get('d') === '1';
  if (q.has('s')) prefs.pw.symbols = q.get('s') === '1';
  if (q.has('na')) prefs.pw.excludeAmbiguous = q.get('na') === '1';
  if (q.has('g4')) prefs.pw.groupBy4 = q.get('g4') === '1';
  if (q.has('words')) prefs.pp.words = Number(q.get('words'));
  if (q.has('sep')) {
    const sep = q.get('sep');
    prefs.pp.separator = sep === 'space' ? ' ' : sep === 'none' ? '' : sep;
  }
  if (q.has('cap')) prefs.pp.capitalize = q.get('cap') === '1';
  if (q.has('digit')) prefs.pp.includeDigit = q.get('digit') === '1';
  return normalizePrefs(prefs);
}

function savePrefs() {
  try {
    localStorage.setItem(prefsStorageKey, JSON.stringify({
      mode: prefs.mode === 'check' ? lastGenMode : prefs.mode,
      pw: prefs.pw,
      pp: prefs.pp
    }));
  } catch {}
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

let currentLang = 'en';
let prefs = loadPrefs();
let lastGenMode = prefs.mode === 'passphrase' ? 'passphrase' : 'password';
let currentResult = null;
let sessionHistory = []; // RAM only — never persisted to disk
let cryptoError = false;
let copyIconTimer = 0;

const versionText = RELEASE + ' · Beta';
el('version').textContent = versionText;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function tObj() {
  return messages[currentLang] || messages.en;
}

function fmt(template, vars) {
  let s = String(template || '');
  for (const [k, v] of Object.entries(vars || {})) {
    s = s.replaceAll('{' + k + '}', String(v));
  }
  return s;
}

function formatCrack(info) {
  const t = tObj();
  const tpl = t[info.key] || info.key;
  return info.n === null ? tpl : fmt(tpl, { n: info.n.toLocaleString(currentLang) });
}

function renderColoredValue(node, text, isPhrase) {
  node.replaceChildren();
  node.classList.remove('is-empty');
  node.classList.toggle('is-phrase', !!isPhrase);
  if (!text) {
    node.classList.add('is-empty');
    node.textContent = tObj().checkEmpty;
    return;
  }
  const frag = document.createDocumentFragment();
  for (const ch of Array.from(text)) {
    const span = document.createElement('span');
    span.className = 'ch-' + Forge.classifyChar(ch);
    span.textContent = ch;
    frag.append(span);
  }
  node.append(frag);
}

function renderAnalysis(result) {
  const t = tObj();
  const meterRow = document.querySelector('.meter-row');
  meterRow.dataset.level = String(result.tier.level);
  el('strengthLabel').textContent = t[result.tier.key] || '';
  el('entropyValue').textContent = result.entropy.toFixed(1);
  el('timeOnline').textContent = formatCrack(result.crackTimes.online);
  el('timeSlow').textContent = formatCrack(result.crackTimes.slow);
  el('timeFast').textContent = formatCrack(result.crackTimes.fast);
}

function renderCheckFlags(flags) {
  const list = el('checkFlags');
  const t = tObj();
  list.replaceChildren();
  const text = el('checkInput').value;
  if (!text) return;
  if (!flags.length) {
    const li = document.createElement('li');
    li.className = 'is-good';
    li.textContent = t.flagNone;
    list.append(li);
    return;
  }
  for (const key of flags) {
    const li = document.createElement('li');
    li.className = 'is-warn';
    li.textContent = t[key] || key;
    list.append(li);
  }
}

function renderHistory() {
  const t = tObj();
  el('historyCount').textContent = String(sessionHistory.length);
  const list = el('historyList');
  list.replaceChildren();
  if (!sessionHistory.length) {
    const li = document.createElement('li');
    li.className = 'history-empty';
    li.textContent = t.historyEmpty;
    list.append(li);
    el('clearHistory').disabled = true;
    return;
  }
  el('clearHistory').disabled = false;
  for (const item of sessionHistory) {
    const li = document.createElement('li');
    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const code = document.createElement('code');
    code.dir = 'ltr';
    code.textContent = item.value;
    const sub = document.createElement('small');
    const unit = item.mode === 'passphrase'
      ? fmt(t.historyWords, { n: item.count })
      : fmt(t.historyChars, { n: item.count });
    sub.textContent = `${unit} · ${item.entropy.toFixed(1)} ${t.bits}`;
    meta.append(code, sub);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary btn-small';
    btn.textContent = t.copy;
    btn.onclick = () => copyText(item.value);
    li.append(meta, btn);
    list.append(li);
  }
}

function pushHistory(result) {
  if (!result || !result.value) return;
  if (sessionHistory[0]?.value === result.value) return;
  sessionHistory = sessionHistory.filter(item => item.value !== result.value);
  sessionHistory.unshift({
    value: result.value,
    mode: result.mode,
    count: result.mode === 'passphrase' ? result.wordCount : result.length,
    entropy: result.entropy
  });
  if (sessionHistory.length > MAX_HISTORY) sessionHistory.length = MAX_HISTORY;
  renderHistory();
}

function syncControlsFromPrefs() {
  const modeMap = {
    password: ['tabPassword', 'panelPassword'],
    passphrase: ['tabPassphrase', 'panelPassphrase'],
    check: ['tabCheck', 'panelCheck']
  };
  for (const [m, [tabId, panelId]] of Object.entries(modeMap)) {
    const active = prefs.mode === m;
    el(tabId).setAttribute('aria-selected', String(active));
    el(panelId).hidden = !active;
  }

  el('pwLen').value = String(prefs.pw.length);
  el('pwLenOut').textContent = String(prefs.pw.length);
  el('optUpper').checked = prefs.pw.upper;
  el('optLower').checked = prefs.pw.lower;
  el('optDigits').checked = prefs.pw.digits;
  el('optSymbols').checked = prefs.pw.symbols;
  el('optNoAmbig').checked = prefs.pw.excludeAmbiguous;
  el('optGroup4').checked = prefs.pw.groupBy4;

  el('ppWords').value = String(prefs.pp.words);
  el('ppWordsOut').textContent = String(prefs.pp.words);
  el('optCap').checked = prefs.pp.capitalize;
  el('optDigit').checked = prefs.pp.includeDigit;
  for (const btn of document.querySelectorAll('#sepGroup .sep-btn')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sep === prefs.pp.separator));
  }
}

function renderActiveView() {
  const t = tObj();
  if (cryptoError) {
    el('output').classList.add('is-empty');
    el('output').textContent = t.cryptoUnavailable;
    el('copyBtn').disabled = true;
    return;
  }
  if (prefs.mode === 'check') {
    const text = el('checkInput').value;
    const analysis = Forge.analyzePassword(text);
    el('output').classList.toggle('is-empty', !text);
    el('output').classList.remove('is-phrase');
    el('output').textContent = text ? '•'.repeat(Math.min(analysis.length, 32)) : t.checkEmpty;
    if (text && el('checkToggle').getAttribute('aria-pressed') === 'true') {
      renderColoredValue(el('output'), text, false);
    }
    el('copyBtn').disabled = !text;
    renderAnalysis(analysis);
    renderCheckFlags(analysis.flags);
    return;
  }
  if (!currentResult) return;
  renderColoredValue(el('output'), currentResult.value, currentResult.mode === 'passphrase');
  el('copyBtn').disabled = false;
  renderAnalysis(currentResult);
}

function generateCurrent() {
  if (prefs.mode === 'check') return renderActiveView();
  try {
    cryptoError = false;
    lastGenMode = prefs.mode;
    currentResult = prefs.mode === 'passphrase'
      ? Forge.generatePassphrase(prefs.pp)
      : Forge.generatePassword(prefs.pw);
    pushHistory(currentResult);
    renderActiveView();
  } catch {
    cryptoError = true;
    renderActiveView();
  }
}

async function copyText(text, isPrimary = false) {
  if (!text) return;
  const t = tObj();
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy');
      ta.remove();
    } catch {
      ok = false;
    }
  }
  if (ok) {
    showToast(t.copied);
    if (isPrimary) {
      const label = el('copyBtn').querySelector('[data-text]');
      if (label) {
        clearTimeout(copyIconTimer);
        label.textContent = t.copied;
        copyIconTimer = setTimeout(() => { label.textContent = tObj().copy; }, 1400);
      }
    }
  } else {
    showToast(t.copyFailed, 2400);
  }
}

function buildPresetUrl() {
  const base = location.protocol === 'file:'
    ? 'https://peterkuo.github.io/pass-forge/'
    : location.origin + location.pathname;
  const params = new URLSearchParams();
  const m = prefs.mode === 'check' ? lastGenMode : prefs.mode;
  params.set('mode', m);
  if (m === 'password') {
    params.set('len', String(prefs.pw.length));
    params.set('u', prefs.pw.upper ? '1' : '0');
    params.set('l', prefs.pw.lower ? '1' : '0');
    params.set('d', prefs.pw.digits ? '1' : '0');
    params.set('s', prefs.pw.symbols ? '1' : '0');
    if (prefs.pw.excludeAmbiguous) params.set('na', '1');
    if (prefs.pw.groupBy4) params.set('g4', '1');
  } else {
    params.set('words', String(prefs.pp.words));
    params.set('sep', prefs.pp.separator === ' ' ? 'space' : prefs.pp.separator === '' ? 'none' : prefs.pp.separator);
    params.set('cap', prefs.pp.capitalize ? '1' : '0');
    params.set('digit', prefs.pp.includeDigit ? '1' : '0');
  }
  return base + '?' + params.toString();
}

function translate() {
  currentLang = choice || detectLanguage(navigator.languages, navigator.language);
  const t = tObj();
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appName;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';

  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  el('lenDec').setAttribute('aria-label', t.decreaseLen);
  el('lenInc').setAttribute('aria-label', t.increaseLen);
  el('wordDec').setAttribute('aria-label', t.decreaseWords);
  el('wordInc').setAttribute('aria-label', t.increaseWords);
  el('sharePresetBtn').setAttribute('aria-label', t.sharePreset);
  el('sharePresetBtn').title = t.sharePreset;
  const shown = el('checkToggle').getAttribute('aria-pressed') === 'true';
  el('checkToggle').setAttribute('aria-label', shown ? t.checkHide : t.checkShow);
  el('checkClear').setAttribute('aria-label', t.checkClear);
  el('checkInput').placeholder = t.checkPlaceholder;

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key] !== undefined) node.textContent = t[key];
  }

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'pass-forge', v: ver, lang: currentLang });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  renderHistory();
  renderActiveView();
}

// Event bindings
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });
el('help').onclick = () => dialog.showModal();

// Mode switching
function switchMode(mode) {
  prefs.mode = mode;
  syncControlsFromPrefs();
  savePrefs();
  if (mode === 'check') renderActiveView();
  else {
    lastGenMode = mode;
    generateCurrent();
  }
}
el('tabPassword').onclick = () => switchMode('password');
el('tabPassphrase').onclick = () => switchMode('passphrase');
el('tabCheck').onclick = () => switchMode('check');

// Primary actions
el('copyBtn').onclick = () => {
  const val = prefs.mode === 'check' ? el('checkInput').value : currentResult?.value;
  copyText(val, true);
};
el('regenBtn').onclick = () => {
  if (prefs.mode === 'check') {
    prefs.mode = lastGenMode;
    syncControlsFromPrefs();
  }
  generateCurrent();
};
el('sharePresetBtn').onclick = async () => {
  const url = buildPresetUrl();
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      ok = true;
    }
  } catch {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.append(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {}
  }
  showToast(ok ? tObj().presetCopied : tObj().copyFailed, 2200);
};

// Password controls
function setPwLen(n) {
  prefs.pw.length = Math.max(8, Math.min(64, Math.round(n)));
  syncControlsFromPrefs();
  savePrefs();
  generateCurrent();
}
el('pwLen').oninput = () => setPwLen(Number(el('pwLen').value));
el('lenDec').onclick = () => setPwLen(prefs.pw.length - 1);
el('lenInc').onclick = () => setPwLen(prefs.pw.length + 1);

const charsetInputs = [
  ['optUpper', 'upper'],
  ['optLower', 'lower'],
  ['optDigits', 'digits'],
  ['optSymbols', 'symbols']
];
for (const [id, key] of charsetInputs) {
  el(id).onchange = () => {
    const next = el(id).checked;
    const activeCount = charsetInputs.filter(([, k]) => prefs.pw[k]).length;
    if (!next && activeCount <= 1) {
      el(id).checked = true;
      showToast(tObj().needOneCharset);
      return;
    }
    prefs.pw[key] = next;
    savePrefs();
    generateCurrent();
  };
}
el('optNoAmbig').onchange = () => {
  prefs.pw.excludeAmbiguous = el('optNoAmbig').checked;
  savePrefs();
  generateCurrent();
};
el('optGroup4').onchange = () => {
  prefs.pw.groupBy4 = el('optGroup4').checked;
  savePrefs();
  generateCurrent();
};

// Passphrase controls
function setPpWords(n) {
  prefs.pp.words = Math.max(3, Math.min(16, Math.round(n)));
  syncControlsFromPrefs();
  savePrefs();
  generateCurrent();
}
el('ppWords').oninput = () => setPpWords(Number(el('ppWords').value));
el('wordDec').onclick = () => setPpWords(prefs.pp.words - 1);
el('wordInc').onclick = () => setPpWords(prefs.pp.words + 1);

for (const btn of document.querySelectorAll('#sepGroup .sep-btn')) {
  btn.onclick = () => {
    prefs.pp.separator = btn.dataset.sep;
    syncControlsFromPrefs();
    savePrefs();
    generateCurrent();
  };
}
el('optCap').onchange = () => {
  prefs.pp.capitalize = el('optCap').checked;
  savePrefs();
  generateCurrent();
};
el('optDigit').onchange = () => {
  prefs.pp.includeDigit = el('optDigit').checked;
  savePrefs();
  generateCurrent();
};

// Check controls
el('checkInput').oninput = () => renderActiveView();
el('checkToggle').onclick = () => {
  const input = el('checkInput');
  const nextShow = input.type === 'password';
  input.type = nextShow ? 'text' : 'password';
  el('checkToggle').setAttribute('aria-pressed', String(nextShow));
  el('checkToggle').setAttribute('aria-label', nextShow ? tObj().checkHide : tObj().checkShow);
  renderActiveView();
};
el('checkClear').onclick = () => {
  el('checkInput').value = '';
  el('checkInput').focus();
  renderActiveView();
};

// History controls
el('clearHistory').onclick = () => {
  sessionHistory = [];
  renderHistory();
  showToast(tObj().historyCleared);
};

// Init
syncControlsFromPrefs();
translate();
if (prefs.mode === 'check') {
  // Pre-seed one fresh generated password in background memory so switching back is instant
  try {
    currentResult = Forge.generatePassword(prefs.pw);
    pushHistory(currentResult);
  } catch {}
  renderActiveView();
} else {
  generateCurrent();
}

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
