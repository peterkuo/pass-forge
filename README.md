# Pass Forge

An offline-first Web Crypto password and Diceware passphrase generator with real-time entropy and crack-time estimation for phones, tablets, and desktops.

Live site (pending GitHub Pages deployment): `https://peterkuo.github.io/pass-forge/`

## Features

- **Random passwords**: 8–64 characters using `crypto.getRandomValues` with rejection sampling (zero modulo bias, no `Math.random` fallback). Toggle uppercase, lowercase, digits, symbols, exclude ambiguous characters (`0 O l 1 I |`), or group by 4 characters. Guarantees at least one character from each selected set.
- **Diceware passphrases**: 3–16 words from an original curated 2,048-word local list (exact `11.0` bits/word). Choose separator (`-`, `.`, `_`, space, or none), capitalization, and an optional random digit.
- **Local strength check**: Evaluate any password strictly in memory with heuristic pattern checks (common passwords, repeats, sequences, keyboard walks, dates, short length).
- **Honest entropy & crack time**: Exact inclusion-exclusion entropy for generated passwords; deterministic capitalization and fixed separators add `0` extra bits for passphrases. Displays average crack time (50% search space) across online login (`100/s`), slow hash / Argon2 (`10K/s`), and fast GPU hash (`100B/s`).
- **Share preset links (no password)**: Copy a URL containing only generation rules (`?mode=...&len=...`). Passwords and check inputs are never put in URLs or saved to browser storage.
- **Session history**: Keeps up to 10 recently generated items strictly in tab memory (cleared on reload or close).
- **18 languages**: Automatic browser primary-language detection (English fallback) or manual choice among 18 languages, including Arabic RTL.

## Privacy and page views

No backend, no login, no ads, and no uploads. Only non-sensitive preferences (`pass-forge.prefs` and `pass-forge.language`) are stored locally.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/pass-forge/`. The request uses a fixed title and a random cache buster, excluding URL parameters, fragments, user input, and generated values. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy; use **? → Check for updates and install** to upgrade it. Both modes work offline using their last complete cached copy.

Press Ctrl+S, ⌘S, or **? → Download offline HTML** to save a standalone fixed-version HTML file that never auto-updates.

- **iPhone / iPad**: In Safari, tap Share → Add to Home Screen → Add.
- **Android**: In Chrome, open ⋮ and choose Install or Add to Home screen.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Preview locally at `http://127.0.0.1:4173/`. All 18 localized public directory names live in `tools/directory-names.json`.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
