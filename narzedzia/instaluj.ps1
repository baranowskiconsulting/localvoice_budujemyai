# LocalVoice - instalacja zaleznosci: silnik (Python 3.13 w .venv przez uv) i panel (Electron przez npm). Tylko ASCII i CRLF.
# Uruchomienie w folderze repo:
#   powershell -NoProfile -ExecutionPolicy Bypass -File narzedzia\instaluj.ps1
# Wymaga: uv (https://docs.astral.sh/uv/) i Node.js 24. Modele Whisper pobiera sie potem w panelu.
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $repo

if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Brak programu uv. Zainstaluj: winget install astral-sh.uv' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Brak Node.js. Zainstaluj: winget install OpenJS.NodeJS' }

Write-Host '1/3 Python 3.13 w .venv'
uv venv .venv --python 3.13 --allow-existing
if ($LASTEXITCODE -ne 0) { throw 'uv venv nie wyszlo' }

Write-Host '2/3 Pakiety silnika (faster-whisper, CUDA 12 dla kart NVIDIA)'
uv pip install --python .venv\Scripts\python.exe -r silnik\requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Instalacja pakietow nie wyszla' }

Write-Host '3/3 Electron'
npm install
if ($LASTEXITCODE -ne 0) { throw 'npm install nie wyszlo' }
node node_modules\electron\install.js
if ($LASTEXITCODE -ne 0) { throw 'Pobranie Electrona nie wyszlo' }

Write-Host 'Gotowe. Skrot na Pulpicie: powershell -ExecutionPolicy Bypass -File narzedzia\skrot-na-pulpicie.ps1'
