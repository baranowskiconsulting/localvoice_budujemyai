"""Nagrywanie mikrofonu do pamięci (bez plików) i zamiana na 16 kHz mono dla Whispera.

Mikrofon otwiera się dopiero po wciśnięciu skrótu i zamyka po puszczeniu — poza dyktowaniem
Windows nie pokazuje, że mikrofon jest w użyciu.
Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import io
import threading
import time
import wave

import numpy as np

CZESTOTLIWOSC = 16000


def lista_mikrofonow() -> list[dict]:
    """Mikrofony z interfejsu WASAPI (pełne nazwy). [{"nazwa", "domyslny"}]."""
    import sounddevice as sd

    try:
        api = next(i for i, a in enumerate(sd.query_hostapis()) if "WASAPI" in a["name"])
        domyslny = sd.query_hostapis(api)["default_input_device"]
    except StopIteration:
        api, domyslny = None, sd.default.device[0]
    wynik = []
    for i, urz in enumerate(sd.query_devices()):
        if urz["max_input_channels"] > 0 and (api is None or urz["hostapi"] == api):
            wynik.append({"nazwa": urz["name"], "domyslny": i == domyslny})
    return wynik


def _znajdz(nazwa: str | None):
    """Indeks urządzenia (WASAPI) o tej nazwie; None = domyślny mikrofon Windows."""
    import sounddevice as sd

    apis = sd.query_hostapis()
    wasapi = next((i for i, a in enumerate(apis) if "WASAPI" in a["name"]), None)
    if not nazwa:
        return apis[wasapi]["default_input_device"] if wasapi is not None else None
    for i, urz in enumerate(sd.query_devices()):
        if urz["max_input_channels"] > 0 and urz["name"] == nazwa and (wasapi is None or urz["hostapi"] == wasapi):
            return i
    return None  # mikrofonu nie ma (odłączony) — weźmiemy domyślny


def _com_w_watku() -> None:
    """WASAPI potrzebuje COM w wątku, który otwiera strumień. PortAudio włącza go tylko w wątku, w którym
    wystartował (u nas: wątek poleceń), a mikrofon otwiera wątek skrótu — bez tego start kończy się
    „Unanticipated host error … WdmSyncIoctl GLE = 0x490”. Ponowne wywołanie w tym samym wątku nic nie zmienia."""
    import ctypes

    if hasattr(ctypes, "windll"):
        ctypes.windll.ole32.CoInitializeEx(None, 0)  # COINIT_MULTITHREADED


class Nagrywarka:
    """start() / stop() -> (próbki float32 mono, częstotliwość). poziom(0..1) ok. 12 razy na sekundę."""

    def __init__(self, mikrofon: str | None = None, poziom=None):
        self.mikrofon = mikrofon
        self.poziom = poziom
        self._kawalki: list[np.ndarray] = []
        self._strumien = None
        self._czestotliwosc = CZESTOTLIWOSC
        self._ostatni_poziom = 0.0
        self._blokada = threading.Lock()

    def start(self) -> float:
        """Otwiera mikrofon. Zwraca czas otwarcia w sekundach."""
        import sounddevice as sd

        t0 = time.perf_counter()
        _com_w_watku()
        urz = _znajdz(self.mikrofon)
        if urz is None and self.mikrofon:
            urz = _znajdz(None)
        info = sd.query_devices(urz, "input")
        self._czestotliwosc = int(info["default_samplerate"])
        kanaly = max(1, min(2, int(info["max_input_channels"])))
        with self._blokada:
            self._kawalki = []
        self._strumien = sd.InputStream(device=urz, samplerate=self._czestotliwosc, channels=kanaly,
                                        dtype="float32", callback=self._dane, blocksize=0)
        self._strumien.start()
        return time.perf_counter() - t0

    def _dane(self, dane, ramki, czas, status):
        mono = dane.mean(axis=1) if dane.shape[1] > 1 else dane[:, 0]
        with self._blokada:
            self._kawalki.append(mono.copy())
        teraz = time.monotonic()
        if self.poziom and teraz - self._ostatni_poziom > 0.08:
            self._ostatni_poziom = teraz
            self.poziom(float(min(1.0, np.sqrt(np.mean(mono ** 2)) * 6)))

    def stop(self) -> tuple[np.ndarray, int]:
        if self._strumien is not None:
            try:
                self._strumien.stop()
                self._strumien.close()
            finally:
                self._strumien = None
        with self._blokada:
            probki = np.concatenate(self._kawalki) if self._kawalki else np.zeros(0, np.float32)
            self._kawalki = []
        return probki, self._czestotliwosc


def do_16k(probki: np.ndarray, czestotliwosc: int) -> np.ndarray:
    """Próbki mono w dowolnej częstotliwości -> 16 kHz float32 (przez dekoder faster-whisper / PyAV)."""
    if czestotliwosc == CZESTOTLIWOSC or probki.size == 0:
        return probki.astype(np.float32)
    from faster_whisper.audio import decode_audio

    return decode_audio(io.BytesIO(wav_z_probek(probki, czestotliwosc)), sampling_rate=CZESTOTLIWOSC)


def wav_z_probek(probki: np.ndarray, czestotliwosc: int) -> bytes:
    calkowite = (np.clip(probki, -1.0, 1.0) * 32767).astype("<i2")
    bufor = io.BytesIO()
    with wave.open(bufor, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(czestotliwosc)
        w.writeframes(calkowite.tobytes())
    return bufor.getvalue()


class NagrywarkaZPliku:
    """Do testów: zamiast mikrofonu oddaje nagranie z pliku (WAV/MP3), jakby właśnie je powiedziano."""

    def __init__(self, plik: str, poziom=None):
        from faster_whisper.audio import decode_audio

        self.probki = decode_audio(plik, sampling_rate=CZESTOTLIWOSC)
        self.poziom = poziom

    def start(self) -> float:
        if self.poziom:
            self.poziom(0.5)
        return 0.0

    def stop(self) -> tuple[np.ndarray, int]:
        return self.probki, CZESTOTLIWOSC
