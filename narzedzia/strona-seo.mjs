// Dane dla Google i AI (JSON-LD) strony https://localvoice.budujemyai.pl (wzorzec: budujemyai-live/narzedzia/strona-seo.mjs).
// Pytania FAQ i kroki wdrożenia są brane z treści strony, więc dane zawsze zgadzają się z tym, co widać.
// Użycie: node narzedzia/strona-seo.mjs   (wpisuje JSON-LD do strona/index.html; po każdej zmianie pytań lub kroków)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ADRES = 'https://localvoice.budujemyai.pl/';
export const PLIK_STRONY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'strona', 'index.html');
const ZNACZNIK = /(<script type="application\/ld\+json" id="dane-seo">)([\s\S]*?)(<\/script>)/;

const ENCJE = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
export function tekst(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENCJE[e])
    .replace(/\s+/g, ' ')
    .trim();
}

export function wyciagnijPytania(html) {
  return [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><div class="a">([\s\S]*?)<\/div><\/details>/g)]
    .map((m) => ({ pytanie: tekst(m[1]), odpowiedz: tekst(m[2]) }));
}

export function wyciagnijKroki(html) {
  return [...html.matchAll(/<li class="step[^"]*" id="(krok-\d+)">([\s\S]*?)\n {6}<\/li>/g)].map((m) => {
    const tresc = m[2];
    const nazwa = tekst(/<h3>([\s\S]*?)<\/h3>/.exec(tresc)[1]);
    const klik = [...tresc.matchAll(/<span class="btn">([\s\S]*?)<\/span>/g)].map((b) => tekst(b[1]));
    const akapit = /<p>([\s\S]*?)<\/p>/.exec(tresc);
    const czesci = [];
    if (klik.length) czesci.push(klik.join(' → ') + '.');
    if (akapit) czesci.push(tekst(akapit[1]));
    else {
      const uwaga = /<div class="note[^"]*"><b>([\s\S]*?)<\/b>/.exec(tresc);
      if (uwaga) czesci.push(tekst(uwaga[1]));
    }
    return { id: m[1], nazwa, opis: czesci.join(' ') || nazwa };
  });
}

export function zbudujDane(html) {
  const tytul = tekst(/<title>([\s\S]*?)<\/title>/.exec(html)[1]);
  const opis = /<meta name="description" content="([^"]*)">/.exec(html)[1];
  const kroki = wyciagnijKroki(html);
  const pytania = wyciagnijPytania(html);
  const aplikacja = `${ADRES}#aplikacja`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': aplikacja,
        name: 'LocalVoice BudujemyAI',
        alternateName: ['LocalVoice', 'localvoice_budujemyai'],
        url: ADRES,
        description: 'Darmowa aplikacja na Windows do dyktowania lokalnie na Whisperze: przytrzymaj skrót, mów, puść, a tekst wkleja się tam, gdzie stoi kursor. Mowa i tekst nie opuszczają komputera.',
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Windows 10, Windows 11',
        softwareRequirements: 'uv (Python 3.13), Node.js 24; zalecana karta graficzna NVIDIA z CUDA 12',
        inLanguage: 'pl',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'PLN' },
        featureList: [
          'Dyktowanie w dowolnym programie: przytrzymaj skrót, mów, puść, tekst wkleja się przy kursorze',
          'Modele Whisper do wyboru i pobrania: large-v3, large-v3-turbo (tryb Auto) i small',
          'Tryb Auto wybiera small, gdy na dysku brakuje miejsca',
          'Rozpoznawanie mowy w całości na komputerze, na karcie NVIDIA albo procesorze',
          'Własny skrót klawiszowy, Esc anuluje dyktowanie',
          'Zapis każdej transkrypcji do pliku .txt w wybranym folderze',
          'Autostart z Windowsem, wybór mikrofonu i języka',
        ],
        image: `${ADRES}og.png`,
        license: 'https://www.apache.org/licenses/LICENSE-2.0',
        sameAs: ['https://github.com/baranowskiconsulting/localvoice_budujemyai'],
        author: { '@id': 'https://danielbaranowski.pl/#daniel' },
        publisher: { '@id': 'https://budujemyai.pl/#organizacja' },
      },
      {
        '@type': 'Person',
        '@id': 'https://danielbaranowski.pl/#daniel',
        name: 'Daniel Baranowski',
        url: 'https://danielbaranowski.pl/',
        jobTitle: 'Twórca projektu BudujemyAI, konsultant wdrożeń AI',
      },
      {
        '@type': 'Organization',
        '@id': 'https://budujemyai.pl/#organizacja',
        name: 'BudujemyAI',
        url: 'https://budujemyai.pl/',
      },
      {
        '@type': 'WebSite',
        '@id': `${ADRES}#strona`,
        url: ADRES,
        name: 'LocalVoice BudujemyAI',
        inLanguage: 'pl',
        publisher: { '@id': 'https://budujemyai.pl/#organizacja' },
      },
      {
        '@type': 'WebPage',
        '@id': `${ADRES}#strona-glowna`,
        url: ADRES,
        name: tytul,
        description: opis,
        inLanguage: 'pl',
        isPartOf: { '@id': `${ADRES}#strona` },
        about: { '@id': aplikacja },
        author: { '@id': 'https://danielbaranowski.pl/#daniel' },
        primaryImageOfPage: { '@type': 'ImageObject', url: `${ADRES}og.png`, width: 1200, height: 630 },
      },
      {
        '@type': 'HowTo',
        '@id': `${ADRES}#instalacja`,
        name: 'Jak zainstalować LocalVoice: od zera do pierwszego dyktowania na Windows',
        inLanguage: 'pl',
        tool: [
          { '@type': 'HowToTool', name: 'uv i Node.js 24' },
          { '@type': 'HowToTool', name: 'Mikrofon' },
          { '@type': 'HowToTool', name: 'Asystent AI z dostępem do plików, np. Claude Code' },
        ],
        step: kroki.map((k, i) => ({
          '@type': 'HowToStep',
          position: i + 1,
          name: k.nazwa,
          text: k.opis,
          url: `${ADRES}#${k.id}`,
        })),
      },
      {
        '@type': 'FAQPage',
        '@id': `${ADRES}#pytania`,
        inLanguage: 'pl',
        mainEntity: pytania.map((p) => ({
          '@type': 'Question',
          name: p.pytanie,
          acceptedAnswer: { '@type': 'Answer', text: p.odpowiedz },
        })),
      },
    ],
  };
}

export function blokDanych(html) {
  // „</” w JSON zamienione na „<\/”, żeby tekst nigdy nie zamknął znacznika <script>
  return '\n' + JSON.stringify(zbudujDane(html), null, 2).replace(/<\//g, '<\\/') + '\n';
}

export function osadzone(html) {
  const m = ZNACZNIK.exec(html);
  return m ? m[2] : null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = fs.readFileSync(PLIK_STRONY, 'utf8');
  if (!ZNACZNIK.test(html)) throw new Error('Brak <script id="dane-seo"> w strona/index.html');
  const nowy = html.replace(ZNACZNIK, (_, a, __, c) => a + blokDanych(html) + c);
  fs.writeFileSync(PLIK_STRONY, nowy, 'utf8');
  const d = zbudujDane(html)['@graph'];
  console.log(`JSON-LD zapisany: ${d.find((x) => x['@type'] === 'HowTo').step.length} kroków, ${d.find((x) => x['@type'] === 'FAQPage').mainEntity.length} pytań`);
}
