@ECHO off
REM LocalVoice - uruchamia panel (Electron z tego repo). Tylko ASCII i CRLF.
REM Druga kopia aplikacji nie wstaje: istniejaca pokazuje swoj panel.
REM Brak Electrona albo silnika: uruchom narzedzia\instaluj.ps1.
SETLOCAL
SET "REPO=%~dp0"
SET "ELECTRON=%REPO%node_modules\electron\dist\electron.exe"
IF NOT EXIST "%ELECTRON%" (
  ECHO Brak programu Electron: %ELECTRON%
  ECHO Uruchom: powershell -ExecutionPolicy Bypass -File "%REPO%narzedzia\instaluj.ps1"
  PAUSE
  EXIT /b 1
)
REM Zmienna z powloki rodzica zrobilaby z electron.exe zwykly Node (bez okien).
SET "ELECTRON_RUN_AS_NODE="
START "" "%ELECTRON%" "%REPO%."
EXIT /b 0
