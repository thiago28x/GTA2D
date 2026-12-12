@echo off
setlocal
cd /d "%~dp0"
where bun >nul 2>nul
if errorlevel 1 (
  echo [dev] Bun is required. Install Bun, then reopen this terminal.
  pause
  exit /b 1
)
bun run dev %*
if errorlevel 1 (
  pause
  exit /b 1
)
