@echo off
setlocal EnableExtensions

cd /d "%~dp0"

set "ACTION=%~1"
if "%ACTION%"=="" set "ACTION=restart"

if /I "%ACTION%"=="stop" goto :do_stop
if /I "%ACTION%"=="restart" goto :do_restart

echo Usage: %~nx0 [restart^|stop]
exit /b 1

:do_stop
echo [local] Stopping dev server on 5173, game server on 3001, and dev DB on 54329...
call :kill_ports "5173,3001,54329"
echo [local] All local servers stopped.
exit /b 0

:do_restart
echo [local] Stopping any existing dev server on 5173 and game server on 3001...
call :kill_ports "5173,3001"
powershell -NoProfile -Command "Start-Sleep -Seconds 1"

call :ensure_db
if errorlevel 1 (
  echo [local] ERROR: Dev Postgres on port 54329 did not become ready.
  pause
  exit /b 1
)

echo [local] Starting Game Server at http://127.0.0.1:3001...
start "Turbo Vice Game Server (3001)" /D "%~dp0" cmd /k bun server/index.js

echo [local] Starting Dev Server at http://localhost:5173...
start "Turbo Vice Dev Server (5173)" /D "%~dp0" cmd /k bun dev-server.ts

echo [local] Waiting for both servers to accept connections...
call :wait_http "http://127.0.0.1:3001/health" 15
if errorlevel 1 (
  echo [local] ERROR: Game Server on port 3001 failed to start. Check the Game Server window.
  pause
  exit /b 1
)

call :wait_http "http://localhost:5173/" 15
if errorlevel 1 (
  echo [local] ERROR: Dev Server on port 5173 failed to start. Check the Dev Server window.
  pause
  exit /b 1
)

echo [local] READY! Both servers are live:
echo [local]   Game Server : http://127.0.0.1:3001
echo [local]   Lobby / Web : http://localhost:5173/lobby.html
powershell -NoProfile -Command "Start-Sleep -Seconds 2"
exit /b 0

:kill_ports
powershell -NoProfile -Command "$ports = @(%~1); $pids = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($p in $pids) { if ($p -gt 0) { Write-Host ('[local] Stopping PID ' + $p); Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } }"
exit /b 0

:ensure_db
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 54329 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo [local] Dev Postgres already running on port 54329.
  exit /b 0
)

echo [local] Starting Dev Postgres on port 54329...
start "Turbo Vice Dev DB (54329)" /min /D "%~dp0" cmd /k bun run db

powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(20); while ((Get-Date) -lt $deadline) { if (Get-NetTCPConnection -LocalPort 54329 -State Listen -ErrorAction SilentlyContinue) { exit 0 }; Start-Sleep -Milliseconds 400 }; exit 1"
exit /b %errorlevel%

:wait_http
powershell -NoProfile -Command "$url = '%~1'; $deadline = (Get-Date).AddSeconds(%~2); while ((Get-Date) -lt $deadline) { try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { exit 0 } } catch {}; Start-Sleep -Milliseconds 300 }; exit 1"
exit /b %errorlevel%
