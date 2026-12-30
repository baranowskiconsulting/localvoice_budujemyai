// aplikacja/preload/most.cjs — jedyny most między oknem a procesem głównym (contextIsolation, sandbox).
// Okno widzi tylko window.localvoice:
//   okno                    nazwa okna (panel / plakietka)
//   wywolaj(kanal, dane)    → Promise; tylko kanały z listy (proces główny przyjmuje je wyłącznie od panelu)
//   nasluchuj(kanal, cb)    → funkcja odpinająca; tylko zdarzenia z listy
const { contextBridge, ipcRenderer } = require('electron');

const KANALY = new Set([
  'stan:pobierz', 'ustaw', 'model:pobierz', 'skrot:lap', 'odswiez', 'folder:wybierz', 'folder:otworz', 'plik:pokaz', 'kopiuj', 'autostart:ustaw',
]);
const ZDARZENIA = new Set(['zdarzenie', 'ustawienia', 'plakietka', 'poziom']);

const PREFIKS = '--localvoice-okno=';
const argument = (process.argv || []).find((a) => typeof a === 'string' && a.startsWith(PREFIKS));

contextBridge.exposeInMainWorld('localvoice', Object.freeze({
  okno: argument ? argument.slice(PREFIKS.length) : null,
  wywolaj: (kanal, dane) => (KANALY.has(kanal) ? ipcRenderer.invoke(kanal, dane) : Promise.resolve(null)),
  nasluchuj: (kanal, cb) => {
    if (!ZDARZENIA.has(kanal) || typeof cb !== 'function') return () => {};
    const f = (_e, d) => cb(d);
    ipcRenderer.on(kanal, f);
    return () => { ipcRenderer.off(kanal, f); };
  },
}));
