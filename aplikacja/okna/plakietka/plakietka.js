// Plakietka: „● Słucham ▂▅▇ 0:04” / „Przepisuję…” / „Wklejono”. Stan i poziom głosu przychodzą z procesu głównego.

const lv = window.localvoice;
const pigulka = document.getElementById('pigulka');
const tekst = document.getElementById('tekst');
const czas = document.getElementById('czas');
const slupki = [...document.querySelectorAll('#fala i')];
let od = 0;
let poziomy = new Array(slupki.length).fill(0);

lv.nasluchuj('plakietka', (s) => {
  pigulka.dataset.rodzaj = s.rodzaj ?? '';
  tekst.textContent = s.tekst ?? '';
  od = s.rodzaj === 'slucham' ? s.od : 0;
  if (s.rodzaj === 'slucham') poziomy = poziomy.map(() => 0);
  rysujCzas();
});

lv.nasluchuj('poziom', (v) => {
  poziomy = [...poziomy.slice(1), Math.max(0, Math.min(1, v))];
  slupki.forEach((s, i) => { s.style.height = `${3 + Math.round(poziomy[i] * 15)}px`; });
});

function rysujCzas() {
  if (!od) { czas.textContent = ''; return; }
  const s = Math.max(0, Math.floor((Date.now() - od) / 1000));
  czas.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
setInterval(rysujCzas, 250);
