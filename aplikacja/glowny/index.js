// aplikacja/glowny/index.js — proces główny LocalVoice (Electron 45, ESM). Cienka warstwa: okno panelu, plakietka
// stanu, ikona w zasobniku, ustawienia i przekazywanie zdarzeń silnika (silnik/localvoice.py) do okien.
//
// Bezpieczeństwo okien jak w budujemyai-live: contextIsolation, sandbox, bez Node, jeden preload (most.cjs),
// strony tylko z app://localvoice, ścisła CSP, bez nawigacji i nowych okien, bez uprawnień (mikrofon obsługuje
// silnik, nie okno). Transkrypcje nie trafiają do dziennika.

import { app, BrowserWindow, Menu, Tray, clipboard, dialog, ipcMain, nativeImage, protocol, screen, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { obsluzZadanie, SCHEMAT, ZRODLO } from './protokol.js';
import { Silnik } from './silnik.js';
import * as U from './ustawienia.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// LOCALVOICE_RUNTIME: inny folder ustawień i dziennika (np. zrzuty do strony z ustawieniami domyślnymi).
const RUNTIME = process.env.LOCALVOICE_RUNTIME ? path.resolve(process.env.LOCALVOICE_RUNTIME) : path.join(REPO, 'runtime');
const PLIK_USTAWIEN = path.join(RUNTIME, 'ustawienia.json');
const PRELOAD = path.join(REPO, 'aplikacja', 'preload', 'most.cjs');
const IKONA = path.join(REPO, 'aplikacja', 'zasoby', 'localvoice.ico');
const TLO = '#0b0f17';
const PLAKIETKA = { width: 280, height: 46 };
const HISTORIA = 5;

protocol.registerSchemesAsPrivileged([{ scheme: SCHEMAT, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// Osobny folder ustawień = osobna kopia aplikacji (własne dane Electrona, własna blokada jednej kopii).
if (process.env.LOCALVOICE_RUNTIME) app.setPath('userData', path.join(RUNTIME, 'electron'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('pl.budujemyai.localvoice');
  // Druga kopia przekazuje argumenty działającej: samo --autostart=… zmienia autostart bez pokazywania panelu.
  app.on('second-instance', (_e, argv) => { if (!argumentAutostartu(argv)) pokazPanel(); });
  app.whenReady().then(start);
}

let ustawienia = null;
let silnik = null;
let panel = null;
let plakietka = null;
let zasobnik = null;
let koniecAplikacji = false;
/** Ostatnie zdarzenia silnika — panel dostaje je przy otwarciu. */
const migawka = { stan: { stan: 'ladowanie', tekst: 'Uruchamiam silnik…' }, modele: null, mikrofony: null, skrot: null, historia: [], pobieranie: {} };
let stanPlakietki = { rodzaj: null, tekst: '', od: 0 };
let zegarPlakietki = null;

// ---------- okna ----------

function opcjeWeb(nazwa) {
  return {
    preload: PRELOAD, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true,
    spellcheck: false, devTools: !app.isPackaged && process.env.LOCALVOICE_DEVTOOLS === '1',
    backgroundThrottling: nazwa !== 'plakietka', additionalArguments: [`--localvoice-okno=${nazwa}`],
  };
}

function utworzPanel() {
  panel = new BrowserWindow({
    width: 400, height: 820, minWidth: 360, minHeight: 520, resizable: true, maximizable: false, fullscreenable: false,
    title: 'LocalVoice', backgroundColor: TLO, autoHideMenuBar: true, show: false,
    icon: fs.existsSync(IKONA) ? IKONA : undefined, webPreferences: opcjeWeb('panel'),
  });
  panel.removeMenu();
  panel.loadURL(`${ZRODLO}/aplikacja/okna/panel/index.html`);
  panel.once('ready-to-show', () => { if (!process.argv.includes('--ukryty')) panel.show(); });
  panel.on('close', (e) => {
    if (koniecAplikacji) return;
    e.preventDefault(); // zamknięcie chowa do zasobnika — skrót działa dalej
    panel.hide();
  });
}

function utworzPlakietke() {
  plakietka = new BrowserWindow({
    ...PLAKIETKA, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: true, show: false,
    transparent: true, backgroundColor: '#00000000', title: 'LocalVoice — stan', webPreferences: opcjeWeb('plakietka'),
  });
  plakietka.setContentProtection(true); // nie trafia do nagrań ekranu (OBS, LocalCam)
  plakietka.setAlwaysOnTop(true, 'screen-saver');
  plakietka.setIgnoreMouseEvents(true);
  plakietka.removeMenu();
  plakietka.loadURL(`${ZRODLO}/aplikacja/okna/plakietka/index.html`);
}

function pokazPanel() {
  if (!panel || panel.isDestroyed()) utworzPanel();
  if (panel.isMinimized()) panel.restore();
  panel.show();
  panel.focus();
}

function wyslijDoOkna(okno, kanal, dane) {
  if (okno && !okno.isDestroyed() && !okno.webContents.isLoading()) okno.webContents.send(kanal, dane);
}

// ---------- plakietka ----------

function ustawPlakietke(rodzaj, tekst = '', znikaPo = 0) {
  clearTimeout(zegarPlakietki);
  if (!plakietka || plakietka.isDestroyed()) return;
  if (!rodzaj) {
    stanPlakietki = { rodzaj: null, tekst: '', od: 0 };
    plakietka.hide();
    return;
  }
  const nowy = stanPlakietki.rodzaj !== rodzaj;
  stanPlakietki = { rodzaj, tekst, od: nowy ? Date.now() : stanPlakietki.od };
  wyslijDoOkna(plakietka, 'plakietka', stanPlakietki);
  if (!plakietka.isVisible()) {
    const obszar = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    plakietka.setBounds({
      x: Math.round(obszar.x + (obszar.width - PLAKIETKA.width) / 2),
      y: obszar.y + obszar.height - PLAKIETKA.height - 28, ...PLAKIETKA,
    });
    plakietka.showInactive();
  }
  if (znikaPo) zegarPlakietki = setTimeout(() => ustawPlakietke(null), znikaPo);
}

// ---------- zdarzenia silnika ----------

function naZdarzenie(z) {
  switch (z.ev) {
    case 'stan':
      migawka.stan = z;
      plakietkaDlaStanu(z);
      break;
    case 'modele':
      migawka.modele = z;
      break;
    case 'mikrofony':
      migawka.mikrofony = z;
      break;
    case 'skrot':
      migawka.skrot = z;
      odswiezZasobnik();
      break;
    case 'pobieranie':
      migawka.pobieranie[z.model] = z;
      break;
    case 'wynik':
      migawka.historia = [{ ...z, kiedy: Date.now() }, ...migawka.historia].slice(0, HISTORIA);
      ustawPlakietke('wklejono', z.wklejono ? 'Wklejono' : 'Tekst w panelu', 1300);
      break;
    case 'poziom':
      wyslijDoOkna(plakietka, 'poziom', z.wartosc);
      return; // tylko dla plakietki
    case 'blad':
      if (stanPlakietki.rodzaj) ustawPlakietke('blad', z.tekst, 3500);
      break;
    default:
      break;
  }
  wyslijDoOkna(panel, 'zdarzenie', z);
}

function plakietkaDlaStanu(z) {
  const widoczna = Boolean(stanPlakietki.rodzaj);
  if (z.stan === 'slucham') ustawPlakietke('slucham', 'Słucham');
  else if (z.stan === 'przepisuje') ustawPlakietke('przepisuje', 'Przepisuję…');
  else if (z.stan === 'anulowano') ustawPlakietke('anulowano', 'Anulowano', 900);
  else if (z.stan === 'gotowy' && widoczna && stanPlakietki.rodzaj !== 'wklejono') {
    if (z.tekst) ustawPlakietke('uwaga', z.tekst, 2200);
    else ustawPlakietke(null);
  } else if ((z.stan === 'blad' && widoczna) || (z.stan === 'brak_modelu' && z.dyktowanie)) {
    ustawPlakietke('blad', z.tekst || 'Błąd', 3500);
  }
}

// ---------- ustawienia ----------

function zmienUstawienia(nowe) {
  ustawienia = U.scal(ustawienia, nowe);
  try { U.zapisz(PLIK_USTAWIEN, ustawienia); } catch (e) { silnik?.zapiszDziennik(`[ustawienia] ${e.message}`); }
  silnik?.wyslij({ cmd: 'ustaw', ustawienia });
  wyslijDoOkna(panel, 'ustawienia', ustawienia);
  return ustawienia;
}

// ---------- autostart ----------
// Wpis w HKCU\…\Run (Menedżer zadań → Aplikacje autostartu). Źródłem prawdy jest Windows, nie plik ustawień.
// Start z autostartu: ten sam electron.exe i repo co skrót na pulpicie, z --ukryty (tylko ikona w zasobniku).

// Ta sama nazwa wpisu przy zapisie i odczycie — bez niej odczyt szuka wpisu pod nazwą aplikacji i widzi „wyłączony”.
const AUTOSTART = () => ({ name: 'LocalVoice', path: process.execPath, args: [REPO, '--ukryty'] });

function autostart() {
  return U.autostartWlaczony(app.getLoginItemSettings(AUTOSTART()), 'LocalVoice', process.execPath);
}

/** --autostart=wlacz | --autostart=wylacz (np. z instalatora). Zwraca true, gdy był taki argument. */
function argumentAutostartu(argv) {
  const a = argv.find((x) => /^--autostart=(wlacz|wylacz)$/.test(x));
  if (!a) return false;
  ustawAutostart(a.endsWith('=wlacz'));
  return true;
}

function ustawAutostart(wlacz) {
  app.setLoginItemSettings({ ...AUTOSTART(), openAtLogin: Boolean(wlacz) });
  return autostart();
}

// ---------- zasobnik ----------

function odswiezZasobnik() {
  if (!zasobnik) return;
  const skrot = migawka.skrot?.nazwa ?? 'Prawy Ctrl';
  zasobnik.setToolTip(`LocalVoice — przytrzymaj ${skrot}, mów, puść`);
  zasobnik.setContextMenu(Menu.buildFromTemplate([
    { label: 'Pokaż LocalVoice', click: pokazPanel },
    { type: 'separator' },
    { label: `Skrót: ${skrot}`, enabled: false },
    { type: 'separator' },
    { label: 'Zakończ', click: () => { koniecAplikacji = true; app.quit(); } },
  ]));
}

function utworzZasobnik() {
  const obraz = fs.existsSync(IKONA) ? nativeImage.createFromPath(IKONA) : nativeImage.createEmpty();
  zasobnik = new Tray(obraz);
  zasobnik.on('click', pokazPanel);
  odswiezZasobnik();
}

// ---------- IPC ----------

const KANALY = {
  'stan:pobierz': () => ({ ustawienia, ...migawka, autostart: autostart() }),
  'autostart:ustaw': (dane) => ustawAutostart(dane?.wlacz),
  ustaw: (dane) => zmienUstawienia(dane),
  'model:pobierz': (dane) => {
    if (!U.MODELE.includes(dane?.model) || dane.model === 'auto') return false;
    return silnik?.wyslij({ cmd: 'pobierz', model: dane.model }) ?? false;
  },
  'skrot:lap': (dane) => silnik?.wyslij({ cmd: 'lap_skrot', wlacz: Boolean(dane?.wlacz) }) ?? false,
  odswiez: () => silnik?.wyslij({ cmd: 'odswiez' }) ?? false,
  'folder:wybierz': async () => {
    const wynik = await dialog.showOpenDialog(panel, {
      title: 'Folder na transkrypcje', defaultPath: ustawienia.folder, properties: ['openDirectory', 'createDirectory'],
    });
    if (wynik.canceled || !wynik.filePaths[0]) return ustawienia;
    return zmienUstawienia({ folder: wynik.filePaths[0] });
  },
  'folder:otworz': async () => {
    fs.mkdirSync(ustawienia.folder, { recursive: true });
    return (await shell.openPath(ustawienia.folder)) === '';
  },
  'plik:pokaz': (dane) => {
    if (typeof dane?.plik !== 'string' || !migawka.historia.some((h) => h.plik === dane.plik)) return false;
    shell.showItemInFolder(dane.plik);
    return true;
  },
  kopiuj: (dane) => {
    if (typeof dane?.tekst !== 'string') return false;
    clipboard.writeText(dane.tekst);
    return true;
  },
};

function podepnijKanaly() {
  for (const [kanal, f] of Object.entries(KANALY)) {
    ipcMain.handle(kanal, async (e, dane) => {
      if (!panel || e.sender.id !== panel.webContents.id) return null; // tylko okno panelu
      return f(dane);
    });
  }
}

// ---------- start ----------

async function start() {
  protocol.handle(SCHEMAT, (zadanie) => obsluzZadanie(zadanie, REPO));
  session.defaultSession.setPermissionRequestHandler((_wc, _uprawnienie, cb) => cb(false));
  app.on('web-contents-created', (_e, wc) => {
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  });

  argumentAutostartu(process.argv);
  ustawienia = U.wczytaj(PLIK_USTAWIEN, U.domyslne(app.getPath('documents')));
  podepnijKanaly();
  utworzPlakietke();
  utworzPanel();
  utworzZasobnik();

  silnik = new Silnik({
    repo: REPO,
    dziennik: path.join(RUNTIME, 'silnik.log'),
    naZdarzenie,
    plikTestowy: process.env.LOCALVOICE_PLIK_TESTOWY || null,
  });
  silnik.poStarcie = () => {
    silnik.wyslij({ cmd: 'ustaw', ustawienia });
    silnik.wyslij({ cmd: 'odswiez' });
  };
  silnik.start();
  if (process.env.LOCALVOICE_ZRZUT) zrzuty(process.env.LOCALVOICE_ZRZUT);
}

/** Tryb sprawdzania wyglądu (LOCALVOICE_ZRZUT=<folder>): zrzuty panelu i plakietki do PNG, potem koniec aplikacji. */
async function zrzuty(folder) {
  const czekaj = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const zapiszZrzut = async (okno, plik) => fs.writeFileSync(path.join(folder, plik), (await okno.webContents.capturePage()).toPNG());
  fs.mkdirSync(folder, { recursive: true });
  await czekaj(Number(process.env.LOCALVOICE_ZRZUT_CZEKAJ || 9000));
  const skala = Number(process.env.LOCALVOICE_ZRZUT_SKALA || 1); // 2 = ostre zrzuty na ekrany o dużej gęstości
  const wysokosc = Number(process.env.LOCALVOICE_ZRZUT_WYSOKOSC || panel.getContentSize()[1]);
  panel.webContents.setZoomFactor(skala);
  plakietka.webContents.setZoomFactor(skala);
  panel.setContentSize(400 * skala, wysokosc * skala);
  await czekaj(800);
  await zapiszZrzut(panel, 'panel.png');
  ustawPlakietke('slucham', 'Słucham');
  plakietka.setContentSize(PLAKIETKA.width * skala, PLAKIETKA.height * skala);
  for (const v of [0.1, 0.5, 0.9, 0.6, 0.3, 0.8, 0.4]) { wyslijDoOkna(plakietka, 'poziom', v); await czekaj(60); }
  await czekaj(1500);
  await zapiszZrzut(plakietka, 'plakietka-slucham.png');
  ustawPlakietke('przepisuje', 'Przepisuję…');
  await czekaj(400);
  await zapiszZrzut(plakietka, 'plakietka-przepisuje.png');
  ustawPlakietke('wklejono', 'Wklejono');
  await czekaj(400);
  await zapiszZrzut(plakietka, 'plakietka-wklejono.png');
  koniecAplikacji = true;
  app.quit();
}

app.on('window-all-closed', () => { /* zostajemy w zasobniku */ });
app.on('before-quit', () => {
  koniecAplikacji = true;
  silnik?.zatrzymaj();
});
