<!-- Earshot · © 2026 Silverlight DevTech. All rights reserved. -->
# Earshot

Private ear training and music-theory practice, from the Learn collection by Silverlight DevTech.
Hear an interval, chord, scale or short melody, pick what it was, and get instant feedback that
plays the right answer. Everything runs in your browser: the sounds are synthesized on the spot,
and your progress stays on your device.

**Use it online: https://lance6x5.github.io/earshot/**

## What's inside

- **Practice**: intervals (ascending, descending or together; you choose which), chords (major,
  minor, diminished, augmented and four kinds of 7th, with optional inversions), scales and modes
  (major, natural, harmonic and melodic minor, Dorian, Phrygian, Lydian, Mixolydian, Locrian), and
  3–4 note melodies within a major key. Replay, a reference note, and a staff showing the answer.
- **Learn**: a short explanation of every interval, chord and scale, an on-screen piano you can play
  with the mouse, touch or your computer keyboard (A W S E D F T G Y H U J K; Z and X change octave),
  and a staff that shows the notes.
- **Progress**: accuracy per item, a confusion matrix of what you mix up, streaks, and a chart of
  your sessions. Adaptive mode asks the items you find hard more often.
- **Settings**: volume, tuning (A4 = 440, 442 or 432 Hz), electric or soft piano, export and import
  of your progress as JSON.

Keyboard only: <kbd>1</kbd>–<kbd>9</kbd> answer, <kbd>Space</kbd> replay, <kbd>R</kbd> reference,
<kbd>Enter</kbd> next, <kbd>Esc</kbd> end the session.

## Privacy

No accounts, no analytics, no network requests. Progress is kept in this browser's local storage;
export it if you want a copy. After the first visit the app works offline, and your browser can
install it like an app.

## Run it on your computer

You need a browser (Chrome, Edge, Firefox or Safari). Opening `index.html` straight from the folder
doesn't work, because browsers block modules on `file://`, so run the small local server:

- **Windows**: double-click `start.cmd`. It uses Node.js if installed, otherwise PowerShell.
- **Mac or Linux**: double-click `start.command` (or run `./start.command`). Needs Node.js 22+.
- **Any system with Node.js 22+**: `node scripts/serve.mjs`, then open http://localhost:5188/

Options: `--port=5200` for another port, `--base=/earshot/` to serve under a sub-path the way
GitHub Pages does (http://localhost:5188/earshot/), `--open` to open the browser.

## Develop

No npm packages and no build step: plain ES modules with `// @ts-check` and JSDoc types.

| Command | What it does |
| --- | --- |
| `node --test "tests/unit/**/*.test.js"` | Unit tests: theory, question generation, adaptive weighting, stats, site checks |
| `node scripts/typecheck.mjs` | Type check, using the TypeScript copy inside VS Code |
| `node scripts/test-browser.mjs` | Headless Chrome or Edge at `/earshot/`: synth render, a keyboard-only interval session, accessibility (light and dark), offline |
| `node scripts/make-icons.mjs` | Redraws the PNG icons from the icon geometry |

The same commands are in `package.json` as `npm run test`, `typecheck` and `test:browser`, for
convenience; nothing is installed.

When the app's files change, update `VERSION` in `sw.js`, `src/version.js` and `package.json`
together (a test checks they match the newest CHANGELOG entry), and add any new file to the
`PRECACHE` list in `sw.js` (a test checks that too).

## Publishing

The site is static and every URL is relative, so the repository root can be served as-is by GitHub
Pages at `/earshot/`. `.nojekyll` stops Pages from processing the files.

© 2026 Silverlight DevTech. All rights reserved. See LICENSE.
