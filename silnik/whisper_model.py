"""Whisper (faster-whisper): ładowanie modelu na kartę graficzną albo procesor i przepisywanie mowy.

Model zostaje w pamięci między dyktowaniami — pierwsze ładowanie trwa kilka sekund, kolejne
transkrypcje zaczynają się od razu.
Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import ctypes
import os
import threading
from pathlib import Path

import numpy as np

# CTranslate2 (silnik faster-whisper) jest zbudowany pod CUDA 12 i przy pierwszym użyciu karty
# ładuje cuBLAS 12 po nazwie (cuDNN ma we własnym pakiecie). cuBLAS daje pakiet nvidia-cublas-cu12.
# Ładujemy je wcześniej pełną ścieżką i dopisujemy folder na początek PATH — samo
# os.add_dll_directory nie sięga do późniejszego ładowania przez CTranslate2.
_DLL = (("cublas", ("cublasLt64_12.dll", "cublas64_12.dll")),)


def _foldery_nvidia(pakiet: str) -> list[Path]:
    try:
        modul = __import__(f"nvidia.{pakiet}", fromlist=["__path__"])
        return [Path(p) / "bin" for p in modul.__path__]
    except Exception:
        return []


def przygotuj_cuda() -> bool:
    """True, gdy biblioteki CUDA 12 dla karty graficznej udało się załadować."""
    if os.name != "nt":
        return True
    for pakiet, pliki in _DLL:
        zaladowane = False
        for folder in _foldery_nvidia(pakiet):
            if not all((folder / p).is_file() for p in pliki):
                continue
            try:
                for p in pliki:
                    ctypes.WinDLL(str(folder / p))
            except OSError:
                continue
            os.environ["PATH"] = str(folder) + os.pathsep + os.environ.get("PATH", "")
            try:
                os.add_dll_directory(str(folder))
            except OSError:
                pass
            zaladowane = True
            break
        if not zaladowane and pakiet == "cublas":
            return False
    return True


class Whisper:
    def __init__(self):
        self.model = None
        self.nazwa: str | None = None
        self.urzadzenie: str | None = None  # "karta graficzna" / "procesor"
        self._blokada = threading.Lock()

    def zaladuj(self, nazwa: str, folder: str, urzadzenie: str = "auto") -> str:
        """Ładuje model z folderu. urzadzenie: auto | cuda | cpu. Zwraca opis urządzenia."""
        from faster_whisper import WhisperModel

        with self._blokada:
            if self.model is not None and self.nazwa == nazwa and (
                    urzadzenie == "auto" or (urzadzenie == "cuda") == (self.urzadzenie == "karta graficzna")):
                return self.urzadzenie
            self.model = None
            blad_gpu = None
            if urzadzenie in ("auto", "cuda"):
                try:
                    import ctranslate2

                    if ctranslate2.get_cuda_device_count() < 1 or not przygotuj_cuda():
                        raise RuntimeError("brak karty NVIDIA z CUDA 12")
                    model = WhisperModel(folder, device="cuda", compute_type="float16")
                    model.transcribe(np.zeros(8000, np.float32), language="pl", beam_size=1)  # rozgrzewka
                    self.model, self.urzadzenie = model, "karta graficzna"
                except Exception as e:
                    if urzadzenie == "cuda":
                        raise
                    blad_gpu = e
            if self.model is None:
                self.model = WhisperModel(folder, device="cpu", compute_type="int8")
                self.urzadzenie = "procesor"
            self.nazwa = nazwa
            self.blad_gpu = str(blad_gpu)[:200] if blad_gpu else ""
            return self.urzadzenie

    def przepisz(self, probki16k: np.ndarray, jezyk: str | None) -> str:
        with self._blokada:
            if self.model is None:
                raise RuntimeError("Model nie jest załadowany")
            segmenty, _info = self.model.transcribe(
                probki16k, language=jezyk or None, beam_size=5, vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 500},
                condition_on_previous_text=False)
            return " ".join(s.text.strip() for s in segmenty).strip()

    def zwolnij(self) -> None:
        with self._blokada:
            self.model, self.nazwa = None, None
