# LocalVoice BudujemyAI

Strona: **https://localvoice.budujemyai.pl** · polityka prywatności i regulamin: [/polityka-prywatnosci](https://localvoice.budujemyai.pl/polityka-prywatnosci), [/regulamin](https://localvoice.budujemyai.pl/regulamin)

Dyktowanie na Windows, w całości na Twoim komputerze. **Przytrzymaj skrót, mów, puść** — tekst sam wklei się tam, gdzie stoi kursor (Word, przeglądarka, Slack, edytor kodu…). Mowę przepisuje Whisper; nic nie wychodzi do internetu.

Wygląd i sposób pracy jak w [BudujemyAI Live](https://github.com/baranowskiconsulting/budujemyai-livewrapcam): wąski ciemny panel z ustawieniami i mała plakietka stanu na dole ekranu.

## Co umie

- **Przytrzymaj = słucha, puść = wkleja, Esc = anuluj.** Domyślny skrót to **Prawy Ctrl**; można ustawić inny (1–3 klawisze, np. `F9`, `Ctrl + Win`, `Lewy Shift + K`). Klawisz skrótu, który nie jest Ctrl/Shift/Alt/Win, nie przecieka do aktywnego programu.
- **Trzy modele Whisper** do wyboru i pobrania jednym przyciskiem:

  | Model | Rozmiar | Kiedy |
  |---|---|---|
  | `large-v3` | 3 GB | najdokładniejszy |
  | `large-v3-turbo` | 1,6 GB | szybszy, używany w trybie **Auto** |
  | `small` | 0,5 GB | zapasowy — Auto bierze go, gdy na dysku brakuje miejsca na turbo |

- **Karta graficzna NVIDIA**, a bez niej procesor. Na RTX 5060 Ti polskie zdanie trwające 7,5 s: turbo 0,66 s, large-v3 0,70 s, small 0,30 s (small na procesorze 1,9 s).
- **Zapis transkrypcji** (włączany przełącznikiem): osobny plik `.txt` na każde dyktowanie, nazwa z datą i godziną (`2026-12-30 14-05-33.txt`), folder do wyboru (domyślnie `Dokumenty\LocalVoice`).
- **Język**: polski albo „wykryj sam”. **Mikrofon**: domyślny Windows albo wybrany z listy.
- **Schowek wraca** do poprzedniej zawartości po wklejeniu (jeśli był w nim tekst).
- Mikrofon jest otwarty tylko wtedy, gdy trzymasz skrót. Plakietka nie trafia do nagrań ekranu (OBS, LocalCam).
- Zamknięcie okna chowa panel do zasobnika — skrót działa dalej. „Zakończ” w menu ikony w zasobniku.
- **Autostart z Windowsem** (przełącznik „Uruchamiaj z Windowsem” w panelu): po zalogowaniu LocalVoice startuje schowany w zasobniku. To zwykły wpis w `HKCU\…\Run`, widoczny też w Menedżerze zadań → Aplikacje autostartu. Z wiersza poleceń: `electron.exe <repo> --autostart=wlacz` albo `--autostart=wylacz` (działa też, gdy aplikacja jest już uruchomiona).

## Wymagania

- Windows 10 lub 11
- [uv](https://docs.astral.sh/uv/) (instaluje Pythona 3.13) i Node.js 24
- opcjonalnie karta NVIDIA (sterownik z CUDA 12) — bez niej działa na procesorze, wolniej
- miejsce na dysku: od 0,5 GB (small) do 5,2 GB (wszystkie trzy modele) + ok. 1,5 GB na silnik i Electron

## Instalacja

```powershell
git clone https://github.com/baranowskiconsulting/localvoice_budujemyai C:\dev\localvoice_budujemyai
cd C:\dev\localvoice_budujemyai
powershell -NoProfile -ExecutionPolicy Bypass -File narzedzia\instaluj.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File narzedzia\skrot-na-pulpicie.ps1
```

Potem skrót **LocalVoice** na pulpicie (albo `LocalVoice.cmd`). Przy pierwszym uruchomieniu kliknij **Pobierz** przy modelu. Modele trafiają do zwykłej pamięci podręcznej Hugging Face (`%USERPROFILE%\.cache\huggingface\hub`), więc model pobrany wcześniej przez inny program na faster-whisper nie pobiera się drugi raz.

## Jak to jest zbudowane

```
aplikacja/            panel (Electron 45): okno ustawień, plakietka, zasobnik, ustawienia w runtime/ustawienia.json
  glowny/             proces główny: okna, IPC, uruchamianie silnika
  okna/panel/         panel ustawień
  okna/plakietka/     „● Słucham 0:04” / „Przepisuję…” / „Wklejono”
silnik/               Python 3.13 (.venv): rozmowa z panelem JSON-em w liniach (stdin/stdout)
  localvoice.py       sterowanie: skrót → mikrofon → Whisper → wklejanie → zapis
  skrot.py            hak klawiatury Windows (pynput) i logika „przytrzymaj, żeby mówić”
  nagrywanie.py       mikrofon przez sounddevice (WASAPI), nagranie tylko w pamięci
  whisper_model.py    faster-whisper na karcie (float16) albo procesorze (int8)
  modele.py           pobrane modele, wybór „Auto”, pobieranie z postępem
  wklejanie.py        schowek + Ctrl+V (SendInput), przywracanie schowka
  zapis.py            pliki .txt z datą i godziną
testy/                unittest (silnik) i node --test (panel)
narzedzia/            instalacja, skrót na pulpicie, obrazek og.png i JSON-LD strony
strona/               strona localvoice.budujemyai.pl (Vercel): opis, instalacja, polityka prywatności, regulamin
```

## Testy

```powershell
.venv\Scripts\python -m unittest discover -s testy -v
node --test "testy/**/*.test.js"
```

Bez mikrofonu: zmienna `LOCALVOICE_PLIK_TESTOWY=<nagranie.wav>` sprawia, że silnik po puszczeniu skrótu „słyszy” ten plik. `LOCALVOICE_ZRZUT=<folder>` zapisuje zrzuty panelu i plakietki do PNG i zamyka aplikację (`LOCALVOICE_ZRZUT_SKALA=2` — ostre zrzuty, `LOCALVOICE_RUNTIME=<folder>` — osobne ustawienia i osobna kopia aplikacji, np. do zrzutów na stronę).

## Licencja

Apache 2.0 — patrz [LICENSE](LICENSE) i [NOTICE](NOTICE). Copyright 2026 Daniel Baranowski, BudujemyAI.
