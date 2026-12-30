# CLAUDE.md — LocalVoice BudujemyAI

- Opis i sposób działania: `README.md`. Stan projektu dla Daniela: vault `24 LocalVoice/STAN.md`.
- Dwie części: panel Electron 45 (`aplikacja/`, wzorzec: budujemyai-live) i silnik Python 3.13 w `.venv`
  (`silnik/`, JSON w liniach przez stdin/stdout — protokół opisany w nagłówku `silnik/localvoice.py`).
- Każda zmiana: `.venv\Scripts\python -m unittest discover -s testy -v` i `node --test "testy/**/*.test.js"`.
  Wygląd: `LOCALVOICE_ZRZUT=<folder>` uruchamia aplikację, zapisuje zrzuty panelu i plakietki i kończy ją.
- Test skrótu i wklejania bez mikrofonu: `LOCALVOICE_PLIK_TESTOWY=<nagranie.wav>` (silnik „słyszy” plik)
  + wciśnięcia klawiszy z `keybd_event`. Ten test zajmuje klawiaturę Daniela: tylko po jego zgodzie, jednym blokiem.
- Mikrofonu Daniela nie nagrywamy sami — test głosem robi Daniel. Transkrypcje to prywatne dane: nie czytać
  folderu zapisu, nie wysyłać, nie dodawać do repo, nie pisać do dziennika.
- Pułapki:
  - PyAV 16+ psuje `decode_audio` w faster-whisper 1.2.1 (`metadata_errors`) — trzymamy `av<16`.
  - CTranslate2 ma własny `cudnn64_9.dll`; potrzebny jest tylko cuBLAS 12 (`nvidia-cublas-cu12`), ładowany
    pełną ścieżką przed modelem (wzorzec Klipero `transcription/transcriber.py`).
  - Ustawienia JSON zapisywane z PowerShella 5.1 muszą być bez BOM (`UTF8Encoding $false`), inaczej panel
    weźmie domyślne.
  - Mikrofon otwiera wątek skrótu, a PortAudio startuje w wątku poleceń: bez `CoInitializeEx` w wątku otwierającym
    WASAPI pada z „Unanticipated host error … WdmSyncIoctl GLE = 0x490” (`nagrywanie._com_w_watku`). Test z
    `LOCALVOICE_PLIK_TESTOWY` omija mikrofon, więc tego nie łapie — zmiany w `nagrywanie.py` sprawdzać próbą
    start/stop strumienia z innego wątku (bez odczytu dźwięku).
  - Hak klawiatury pomija zdarzenia z `dwExtraInfo = 0x4C56` (nasze Ctrl+V); wywołania w haku muszą być szybkie.
- Teksty w `.ps1`/`.cmd` bez polskich liter; `.ps1`/`.cmd` z końcami CRLF.
