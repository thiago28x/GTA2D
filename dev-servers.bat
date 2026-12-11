@echo off
setlocal EnableExtensions

cd /d "%~dp0"

set "ACTION=%~1"
if "%ACTION%"=="" set "ACTION=restart"

if /I "%ACTION%"=="stop" (
  echo [local] Stopping dev server (5173), game server (3001), and dev DB (54329)...
  call :kill_ports "5173,3001,54329"
  echo [local] Done.
  exit /b 0
)

if /I "%ACTION%"=="restart" (
  echo [local] Stopping dev server (5173) and game server (3001)...
  call :kill_ports "5173,3001"
  timeout /t 1 /nobreak >nul

  call :ensure_db
  if errorlevel 1 (
    echo [local] ERROR: Dev Postgres on port 54329 did not become ready.
    exit /b 1
  )

  echo [local] Starting Game Server (http://127.0.0.1:3001)...
  start "Turbo Vice Game Server (3001)" cmd /k "cd /d "%~dp0" && bun server/index.js"

  echo [local] Starting Dev Server (http://localhost:5173)...
  start "Turbo Vice Dev Server (5173)" cmd /k "cd /d "%~dp0" && bun dev-server.ts"

  echo [local] Servers started. Open http://localhost:5173/lobby.html
  exit /b 0
)

echo Usage: %~nx0 [restart^|stop]
exit /b 1

:kill_ports
powershell -NoProfile -Command "$ports = @(%~1); $pids = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($p in $pids) { if ($p -gt 0) { Write-Host ('[local] Killing PID ' + $p); Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } }"
exit /b 0

:ensure_db
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 54329 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo [local] Dev Postgres already running on port 54329.
  exit /b 0
)

echo [local] Starting Dev Postgres (port 54329)...
start "Turbo Vice Dev DB (54329)" /min cmd /k "cd /d "%~dp0" && bun run db"

powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(20); while ((Get-Date) -lt $deadline) { if (Get-NetTCPConnection -LocalPort 54329 -State Listen -ErrorAction SilentlyContinue) { exit 0 }; Start-Sleep -Milliseconds 400 }; exit 1"
exit /b %errorlevel%
