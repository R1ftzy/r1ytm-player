#!/usr/bin/env node
// Builds every copy of the script from src/.
//
//   src/*.js, plugins/*.js (edit these)  ->  extension/content.js
//                          ->  r1ytm.user.js   (committed; the README links to it for userscript installs)
//
// The src files are NOT separate modules: they are joined, in the order of
// SECTIONS below, inside one (() => { ... })() wrapper and share its scope.
// So a const/let/function in one file is visible in every later file (and in
// earlier ones once the code runs), exactly as in the old single file. Order
// matters: a top-level statement can only use a const/let from a file above it.
//
// plugins/*.js are the plugins that come with r1ytm. Each is one r1ytm.plugins.add({ ... }), the same as anyone would
// write it. They go after all of src, outside its scope: a plugin only has the API (r1ytm), nothing internal.
//
// The version comes from extension/manifest.json.
//
//   node build.mjs           write all outputs
//   node build.mjs --check   exit 1 if any output is out of date (no writes)

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SECTIONS = [
  'config',          // tunable constants (animation timings etc.)
  'helpers',         // SVG icons, DOM helpers
  'ytm-hooks',       // reading / driving YT Music's own player
  'player-page',     // smooth player page open / background fade
  'more-menu',       // our "more" popup
  'ytm-menus',       // YTM's 3-dot menus everywhere else
  'hide-ytm-bar',    // hide YTM's bar, gray strip, reserved space
  'styles',          // injected CSS
  'bar',             // build the bar
  'title-links',     // clickable title / artists / album
  'settings-panel',  // sidebar "r1ytm" entry -> settings panel
  'audio',           // equalizer (tone pad) and spatial sound
  'automix',         // crossfade between songs
  'cover-melt',      // the old cover melts into the new one
  'visualiser',      // the music as bars growing out of the player bar
  'ai',              // AI songs: mark, skip or hide songs by AI artists
  'look',            // custom font + custom background
  'gradient-maker',  // gradient maker
  'bar-position',    // bar at the bottom or the top (in YTM's header / under it)
  'zen',             // zen mode: locked, title-card listening screen
  'vinyl',           // player page art as a spinning record
  'art-circle',      // player page open: bar bounce + blurred art growing in a circle behind the page
  'hqart',           // high-quality art (off by default)
  'tour',            // the feature tour (before keys and changelog: see tour.js)
  'changelog',       // "What's new" popup after an update
  'mobile',          // "Not made for mobile", when the window is that narrow
  'backup',          // export / import every setting as one file
  'share',           // copy links (Discord embeds) + the toast note at the bar
  'prompts',         // auto-switch for YTM's "Listen on this device?" prompt
  'peek',            // up-next peek on the next button
  'autohide',        // auto-hide bar
  'keys',            // keyboard shortcuts + command palette (Ctrl+K)
  'themes',          // theme presets (settings page "Look")
  'features',        // the features that are plugins (visualiser, zen, AI songs, sound...): installed, on, deleted
  'sync-loop',       // the interval that keeps everything in sync + teardown
  'api',             // for user scripts and the console: player, settings, events
  'manager',         // talks to r1ytm Plugins, the plugin manager (an extension of its own)
  'plugin-page',     // the Plugins page of the settings
  'plugins',         // plugins, their menu items / buttons / commands, and window.r1ytm (last: it appears once everything works)
];

// the version (from the manifest) goes into the script as VERSION, for the "What's new" popup (src/changelog.js)
// version_name (optional): what people see, e.g. 2.0-pre for a pre-release; the version stays numbers only
const { version, version_name: versionName = version } = JSON.parse(readFileSync(fileURLToPath(new URL('extension/manifest.json', import.meta.url)), 'utf8'));
const PROLOGUE = `// Apple Music-style bar for YouTube Music
// Browser extension content script (Chrome + Firefox).
// Injected on https://music.youtube.com/* only.
(() => {
'use strict';
const r1ytm = (() => {
  const VERSION = '${version}';
  const VERSION_NAME = '${versionName}';

`;
const EPILOGUE = '  return shippedPlugins;\n})();\n';

const root = dirname(fileURLToPath(import.meta.url));
const p = f => join(root, f);
const check = process.argv.includes('--check');

// every src file must be listed, and every listed file must exist
const onDisk = readdirSync(p('src')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
const unlisted = onDisk.filter(n => !SECTIONS.includes(n));
const missing = SECTIONS.filter(n => !onDisk.includes(n));
if (unlisted.length || missing.length) {
  if (unlisted.length) console.error(`src/ files not in SECTIONS (build.mjs): ${unlisted.join(', ')}`);
  if (missing.length) console.error(`SECTIONS entries with no src/ file: ${missing.join(', ')}`);
  process.exit(1);
}

const parts = SECTIONS.map(n => {
  const t = readFileSync(p(`src/${n}.js`), 'utf8');
  return t.endsWith('\n') ? t : t + '\n';
});
const shipped = readdirSync(p('plugins')).filter(f => f.endsWith('.js')).sort()
  .map(f => `\n/* ---------- plugins/${f} ---------- */\n(() => {\n${readFileSync(p(`plugins/${f}`), 'utf8').trimEnd()}\n})();\n`);
const content = PROLOGUE + parts.join('') + EPILOGUE + shipped.join('') + '})();\n';

const header = `// ==UserScript==
// @name         r1ytm
// @namespace    r1ytm
// @version      ${version}
// @description  A floating, Apple Music-style control bar for YouTube Music.
// @match        https://music.youtube.com/*
// @grant        none
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/R1ftzy/r1ytm-player/main/r1ytm.user.js
// @updateURL    https://raw.githubusercontent.com/R1ftzy/r1ytm-player/main/r1ytm.user.js
// ==/UserScript==
`;
const userscript = header + content;

const outputs = [
  ['extension/content.js', content],
  ['r1ytm.user.js', userscript],
];

let stale = 0;
for (const [file, text] of outputs) {
  let old = null;
  try { old = readFileSync(p(file), 'utf8'); } catch {}
  if (old === text) { console.log(`ok       ${file}`); continue; }
  if (check) { console.log(`STALE    ${file}`); stale++; continue; }
  writeFileSync(p(file), text);
  console.log(`wrote    ${file}`);
}
console.log(`version  ${version}${versionName !== version ? ` (shown as ${versionName})` : ''}`);
if (stale) {
  console.error('\nRun: node build.mjs');
  process.exit(1);
}
