// Obrazek do udostępnień (strona/og.png, 1200×630) i ikony PNG strony localvoice.budujemyai.pl
// (wzorzec: budujemyai-live/narzedzia/og.mjs). Renderuje szablon HTML w Chrome/Edge przez playwright-core.
// Czcionki z strona/fonty (wbudowane jako data:), bez Google Fonts.
// Użycie: node narzedzia/og.mjs
//   PLAYWRIGHT_CORE — ścieżka do pakietu playwright-core (domyślnie z projektu danielbaranowski.pl)
//   CHROME          — ścieżka do Chrome albo Edge
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const STRONA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'strona');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'C:/dev/danielbaranowski.pl/node_modules/playwright-core');
const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const font = (plik) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(STRONA, 'fonty', plik)).toString('base64')}) format('woff2')`;
const FONTY = `<style>
@font-face { font-family: "Bricolage Grotesque"; font-weight: 200 800; font-stretch: 75% 100%; src: ${font('bricolage-grotesque.woff2')}; }
@font-face { font-family: Inter; font-weight: 100 900; src: ${font('inter-latin.woff2')}; unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: Inter; font-weight: 100 900; src: ${font('inter-latin-ext.woff2')}; unicode-range: U+0100-02BA; }
@font-face { font-family: "JetBrains Mono"; font-weight: 100 800; src: ${font('jetbrains-mono-latin.woff2')}; unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: "JetBrains Mono"; font-weight: 100 800; src: ${font('jetbrains-mono-latin-ext.woff2')}; unicode-range: U+0100-02BA; }
</style>`;

const OG = `<!doctype html><html lang="pl"><head><meta charset="utf-8">${FONTY}<style>
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: #0b0f17; color: #e8edf6; font-family: Inter, sans-serif; display: grid; grid-template-columns: 1.3fr 1fr; gap: 44px; align-items: center; padding: 0 64px; position: relative; }
.znak { display: inline-flex; align-items: center; gap: 12px; font-family: "JetBrains Mono", monospace; font-size: 19px; letter-spacing: 0.14em; text-transform: uppercase; color: #22d3ee; font-weight: 600; }
.fala { display: inline-flex; align-items: center; gap: 3px; height: 22px; } .fala i { display: block; width: 4px; border-radius: 2px; background: #22d3ee; }
.fala i:nth-child(1), .fala i:nth-child(5) { height: 8px; } .fala i:nth-child(2), .fala i:nth-child(4) { height: 15px; } .fala i:nth-child(3) { height: 22px; }
h1 { font-family: "Bricolage Grotesque", sans-serif; font-weight: 800; font-size: 58px; line-height: 1.06; letter-spacing: -0.02em; margin: 22px 0 22px; }
p { font-size: 23px; line-height: 1.4; color: #a0abbd; }
kbd { font-family: "JetBrains Mono", monospace; font-size: 20px; padding: 1px 9px; border-radius: 7px; border: 1px solid #33425f; border-bottom-width: 3px; background: #1b2538; color: #e8edf6; }
.chips { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }
.chip { font-family: "JetBrains Mono", monospace; font-size: 17px; padding: 6px 14px; border-radius: 999px; background: #121a27; border: 1px solid #263247; }
.monitor { background: #070a10; border: 1px solid #1f2a3d; border-radius: 16px; padding: 14px; display: grid; gap: 10px; }
.bar { display: flex; justify-content: space-between; font-family: "JetBrains Mono", monospace; font-size: 14px; color: #dfe6f0; opacity: .85; }
.doc { position: relative; aspect-ratio: 16/10; border-radius: 8px; overflow: hidden; background: #f7f8fa; color: #1d2430; padding: 8% 8% 0; display: grid; align-content: start; gap: 12px; font-size: 15px; line-height: 1.5; }
.doc .t { font-weight: 700; font-size: 18px; }
.doc i { display: block; height: 8px; border-radius: 4px; background: #dfe3ea; } .doc i.s { width: 62%; } .doc i.m { width: 84%; } .doc i.l { width: 94%; }
.nowy { background: #dcf2f7; border-radius: 4px; padding: 2px 4px; }
.kursor { display: inline-block; width: 2px; height: 17px; background: #1d2430; vertical-align: text-bottom; margin-left: 1px; }
.pig { position: absolute; left: 50%; bottom: 8%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 10px; height: 38px; padding: 0 16px; border-radius: 19px; background: rgba(11,15,23,.96); border: 1px solid rgba(239,68,68,.65); box-shadow: 0 6px 18px rgba(0,0,0,.35); color: #e8edf6; font-weight: 650; font-size: 15px; white-space: nowrap; }
.pig .k { width: 10px; height: 10px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 10px rgba(239,68,68,.85); }
.pig .w { display: inline-flex; align-items: center; gap: 2px; } .pig .w i { display: block; width: 3px; border-radius: 2px; background: #fecaca; }
.pig .c { font-family: "JetBrains Mono", monospace; font-size: 14px; color: #b3bfd3; }
.domena { position: absolute; left: 64px; bottom: 34px; font-family: "JetBrains Mono", monospace; font-size: 20px; font-weight: 600; color: #22d3ee; }
.autor { position: absolute; right: 64px; bottom: 34px; font-size: 18px; color: #a0abbd; }
</style></head><body>
<div>
  <span class="znak"><span class="fala"><i></i><i></i><i></i><i></i><i></i></span>LocalVoice</span>
  <h1>Mów zamiast pisać.<br>Tekst sam wpada<br>przy kursorze.</h1>
  <p>Przytrzymaj <kbd>Prawy Ctrl</kbd>, mów, puść. Whisper na Twoim komputerze, bez chmury.</p>
  <div class="chips"><span class="chip">Whisper large-v3</span><span class="chip">100% lokalnie</span><span class="chip">za darmo</span></div>
</div>
<div class="monitor">
  <div class="bar"><span>DOKUMENT · kursor tutaj</span><span style="color:#ff6a62">● SŁUCHAM</span></div>
  <div class="doc">
    <span class="t">Notatka ze spotkania</span>
    <i class="l"></i><i class="m"></i><i class="s"></i>
    <span><span class="nowy">Klient chce wdrożyć asystenta AI do obsługi zamówień jeszcze w tym kwartale.</span><span class="kursor"></span></span>
    <i class="m"></i>
    <span class="pig"><span class="k"></span>Słucham<span class="w"><i style="height:6px"></i><i style="height:12px"></i><i style="height:16px"></i><i style="height:9px"></i><i style="height:14px"></i><i style="height:7px"></i></span><span class="c">0:04</span></span>
  </div>
</div>
<span class="domena">localvoice.budujemyai.pl</span>
<span class="autor">Daniel Baranowski · BudujemyAI</span>
</body></html>`;

const IKONA = (px) => `<!doctype html><html><head><style>html,body{margin:0;width:${px}px;height:${px}px;overflow:hidden;background:transparent}img{display:block;width:${px}px;height:${px}px}</style></head>
<body><img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(STRONA, 'favicon.svg')).toString('base64')}"></body></html>`;

async function zrob(przegladarka, html, w, h, plik) {
  const ctx = await przegladarka.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // favicon z przezroczystymi rogami; ikona iPhone'a pełnym kwadratem (iOS sam zaokrągla rogi)
  if (plik === 'apple-touch-icon.png') await page.addStyleTag({ content: 'html,body{background:#111827}' });
  await page.screenshot({ path: path.join(STRONA, plik), omitBackground: plik === 'favicon-48.png' });
  await ctx.close();
  console.log(`${plik} ${w}×${h}`);
}

const przegladarka = await chromium.launch({ executablePath: CHROME });
try {
  await zrob(przegladarka, OG, 1200, 630, 'og.png');
  await zrob(przegladarka, IKONA(48), 48, 48, 'favicon-48.png');
  await zrob(przegladarka, IKONA(180), 180, 180, 'apple-touch-icon.png');
} finally {
  await przegladarka.close();
}
