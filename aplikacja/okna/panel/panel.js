// Panel LocalVoice: pokazuje stan silnika, modele, skrót, mikrofon, język, zapis i ostatnie dyktowania.
// Rozmawia z procesem głównym wyłącznie przez window.localvoice (preload most.cjs).

const lv = window.localvoice;
const $ = (id) => document.getElementById(id);

const NAPISY_STANU = {
  ladowanie: ['Ładuję…', 'uwaga'],
  gotowy: ['Gotowy', 'dobrze'],
  slucham: ['Słucham…', 'blad'],
  przepisuje: ['Przepisuję…', 'uwaga'],
  anulowano: ['Anulowano', 'dobrze'],
  brak_modelu: ['Brak modelu', 'uwaga'],
  blad: ['Błąd', 'blad'],
};

let ustawienia = null;
let modele = null;
let historia = [];
let lapie = false;
let ostatniModel = '';
const pobieranie = {};

const GB = (b) => `${(b / 1e9).toLocaleString('pl-PL', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} GB`;

function pokazStan(z) {
  const [napis, rodzaj] = NAPISY_STANU[z.stan] ?? [z.stan, 'uwaga'];
  $('stan').textContent = napis;
  $('kropka').className = `kropka kropka--${rodzaj}`;
  const opis = [];
  if (z.stan === 'gotowy' && z.model) ostatniModel = `Model ${z.model} · ${z.urzadzenie ?? ''}`;
  if (['gotowy', 'anulowano'].includes(z.stan) && ostatniModel) opis.push(ostatniModel);
  if (z.tekst) opis.push(z.tekst);
  $('stan-opis').textContent = opis.join(' — ');
}

function pokazModele() {
  if (!modele || !ustawienia) return;
  const lista = $('modele');
  lista.replaceChildren();
  const wybrany = modele.wybor?.model;
  for (const m of modele.lista) {
    const li = document.createElement('li');
    li.className = `pn-model${m.nazwa === wybrany ? ' pn-model--aktywny' : ''}`;
    const nazwa = document.createElement('span');
    nazwa.className = 'pn-model__nazwa';
    nazwa.textContent = m.nazwa + (m.nazwa === modele.zaladowany ? ' · w użyciu' : '');
    const opis = document.createElement('span');
    opis.className = 'pn-model__opis';
    opis.textContent = m.opis;
    const akcja = document.createElement('span');
    akcja.className = 'pn-model__akcja';
    const p = pobieranie[m.nazwa];
    if (m.pobrany) {
      akcja.innerHTML = '<span class="pn-model__ok">pobrany ✓</span>';
    } else if (m.pobierany || p) {
      akcja.textContent = p ? `${Math.floor((100 * p.pobrane) / Math.max(1, p.razem))}%` : 'start…';
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'przycisk';
      b.textContent = 'Pobierz';
      b.addEventListener('click', () => {
        pobieranie[m.nazwa] = { pobrane: 0, razem: m.rozmiar };
        lv.wywolaj('model:pobierz', { model: m.nazwa });
        pokazModele();
      });
      akcja.append(b);
    }
    li.append(nazwa, akcja, opis);
    if (!m.pobrany && (m.pobierany || p)) {
      const pasek = document.createElement('div');
      pasek.className = 'pn-pasek';
      const i = document.createElement('i');
      i.style.width = p ? `${(100 * p.pobrane) / Math.max(1, p.razem)}%` : '0%';
      pasek.append(i);
      li.append(pasek);
    }
    lista.append(li);
  }
  $('miejsce').textContent = `Wolne miejsce na dysku z modelami: ${GB(modele.wolne)}`;
  const uwaga = modele.wybor?.uwaga;
  $('model-uwaga').hidden = !uwaga;
  $('model-uwaga').textContent = uwaga ?? '';
}

function pokazUstawienia() {
  if (!ustawienia) return;
  for (const b of $('model-segment').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.model === ustawienia.model));
  for (const b of $('jezyk-segment').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.jezyk === ustawienia.jezyk));
  $('zapis').checked = ustawienia.zapis;
  $('folder').textContent = ustawienia.folder;
  $('folder').title = ustawienia.folder;
  $('mikrofon').value = ustawienia.mikrofon;
  pokazModele();
}

function pokazMikrofony(lista) {
  const wybor = $('mikrofon');
  const zachowaj = ustawienia?.mikrofon ?? '';
  wybor.replaceChildren(new Option('Domyślny mikrofon Windows', ''));
  for (const m of lista ?? []) wybor.append(new Option(m.nazwa + (m.domyslny ? ' (domyślny)' : ''), m.nazwa));
  if (zachowaj && !(lista ?? []).some((m) => m.nazwa === zachowaj)) wybor.append(new Option(`${zachowaj} (odłączony)`, zachowaj));
  wybor.value = zachowaj;
}

function pokazSkrot(nazwa) {
  $('skrot').textContent = nazwa;
  $('skrot-kbd').textContent = nazwa;
}

function pokazHistorie() {
  const ol = $('historia');
  ol.replaceChildren();
  $('historia-pusta').hidden = historia.length > 0;
  for (const h of historia) {
    const li = document.createElement('li');
    const p = document.createElement('p');
    p.className = 'pn-historia__tekst';
    p.textContent = h.tekst;
    const dol = document.createElement('div');
    dol.className = 'pn-historia__dol';
    const info = document.createElement('span');
    const kiedy = new Date(h.kiedy).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    info.textContent = `${kiedy} · ${h.trwanie} s mowy · ${h.czas} s · ${h.model}`;
    const kopiuj = document.createElement('button');
    kopiuj.type = 'button';
    kopiuj.textContent = 'Kopiuj';
    kopiuj.addEventListener('click', async () => {
      await lv.wywolaj('kopiuj', { tekst: h.tekst });
      kopiuj.textContent = 'Skopiowano';
      setTimeout(() => { kopiuj.textContent = 'Kopiuj'; }, 1200);
    });
    dol.append(info, kopiuj);
    if (h.plik) {
      const plik = document.createElement('button');
      plik.type = 'button';
      plik.textContent = 'Plik';
      plik.title = h.plik;
      plik.addEventListener('click', () => lv.wywolaj('plik:pokaz', { plik: h.plik }));
      dol.append(plik);
    }
    li.append(p, dol);
    ol.append(li);
  }
}

function lapSkrot(wlacz) {
  lapie = wlacz;
  $('skrot').classList.toggle('pn-skrot--lapie', wlacz);
  $('skrot-zmien').textContent = wlacz ? 'Anuluj' : 'Zmień';
  if (wlacz) $('skrot').textContent = 'Naciśnij skrót… (Esc = anuluj)';
  lv.wywolaj('skrot:lap', { wlacz });
}

async function ustaw(nowe) {
  ustawienia = await lv.wywolaj('ustaw', nowe);
  pokazUstawienia();
}

// ---------- zdarzenia ----------

lv.nasluchuj('zdarzenie', (z) => {
  switch (z.ev) {
    case 'stan': pokazStan(z); break;
    case 'modele':
      modele = z;
      for (const m of z.lista) if (m.pobrany || !m.pobierany) delete pobieranie[m.nazwa];
      pokazModele();
      break;
    case 'mikrofony': pokazMikrofony(z.lista); break;
    case 'skrot': if (!lapie) pokazSkrot(z.nazwa); break;
    case 'zlapany':
      lapie = false;
      $('skrot').classList.remove('pn-skrot--lapie');
      $('skrot-zmien').textContent = 'Zmień';
      if (z.anulowano || !z.poprawny) {
        pokazSkrot(document.getElementById('skrot-kbd').textContent);
        if (z.poprawny === false) $('skrot-opis').textContent = 'Ten skrót się nie nada (1–3 klawisze, bez Esc). Spróbuj inny.';
      } else {
        $('skrot-opis').textContent = 'Przytrzymaj = słucha · puść = przepisuje i wkleja · Esc = anuluj';
        ustaw({ skrot: z.vks });
      }
      break;
    case 'pobieranie':
      pobieranie[z.model] = z;
      pokazModele();
      break;
    case 'wynik':
      historia = [{ ...z, kiedy: Date.now() }, ...historia].slice(0, 5);
      pokazHistorie();
      break;
    case 'blad':
      $('stan-opis').textContent = z.tekst;
      break;
    default: break;
  }
});

lv.nasluchuj('ustawienia', (u) => { ustawienia = u; pokazUstawienia(); });

// ---------- sterowanie ----------

$('model-segment').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-model]');
  if (b) ustaw({ model: b.dataset.model });
});
$('jezyk-segment').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-jezyk]');
  if (b) ustaw({ jezyk: b.dataset.jezyk });
});
$('mikrofon').addEventListener('change', (e) => ustaw({ mikrofon: e.target.value }));
$('mikrofon').addEventListener('focus', () => lv.wywolaj('odswiez'));
$('zapis').addEventListener('change', (e) => ustaw({ zapis: e.target.checked }));
$('autostart').addEventListener('change', async (e) => {
  e.target.checked = Boolean(await lv.wywolaj('autostart:ustaw', { wlacz: e.target.checked }));
});
$('folder-zmien').addEventListener('click', async () => { ustawienia = await lv.wywolaj('folder:wybierz'); pokazUstawienia(); });
$('folder-otworz').addEventListener('click', () => lv.wywolaj('folder:otworz'));
$('skrot-zmien').addEventListener('click', () => lapSkrot(!lapie));

// ---------- start ----------

const m = await lv.wywolaj('stan:pobierz');
if (m) {
  ustawienia = m.ustawienia;
  modele = m.modele;
  historia = m.historia ?? [];
  Object.assign(pobieranie, m.pobieranie ?? {});
  if (m.skrot) pokazSkrot(m.skrot.nazwa);
  if (m.mikrofony) pokazMikrofony(m.mikrofony.lista);
  pokazUstawienia();
  pokazStan(m.stan);
  $('autostart').checked = Boolean(m.autostart);
  pokazHistorie();
}
