@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22.12 or newer first. & goto fail)
where npm >nul 2>&1 || (echo Install npm with Node.js first. & goto fail)
set "PYTHONUTF8=1"
set "MAGNUS_PYTHON=%CD%\.venv\Scripts\python.exe"
if not exist "%MAGNUS_PYTHON%" (
  py -3.12 -m venv .venv || python -m venv .venv || goto fail
)
if not exist ".venv\import-ready" (
  call npm ci || goto fail
  call npm ci --prefix prototypes\import-lab || goto fail
  "%MAGNUS_PYTHON%" -m pip install -r prototypes\import-lab\requirements.txt || goto fail
  call prototypes\import-lab\node_modules\.bin\playwright.cmd install chromium || goto fail
  echo ready > ".venv\import-ready"
)
where codex >nul 2>&1 || echo Codex CLI is missing. See HANDOVER.md for AI setup.
call npm run dev:import -- --port 5188 --strictPort --open
if errorlevel 1 goto fail
exit /b 0
:fail
echo Please check the error above and see HANDOVER.md for troubleshooting.
pause
exit /b 1
