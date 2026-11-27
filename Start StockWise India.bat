@echo off
title StockWise India Launcher
setlocal EnableDelayedExpansion

set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%backend"
set "FRONTEND_DIR=%ROOT_DIR%frontend"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "NODE_DIR=C:\Program Files\nodejs"

if exist "%NODE_DIR%" set "PATH=%NODE_DIR%;%PATH%"

echo ==================================================
echo   StockWise India - Local Startup Check
echo ==================================================

REM 1. Check Python installation
set "SYS_PY="
for /f "delims=" %%p in ('where python 2^>nul') do (
    "%%p" --version >nul 2>&1
    if not errorlevel 1 (
        if not defined SYS_PY set "SYS_PY=%%p"
    )
)
if not defined SYS_PY (
    for /d %%d in ("%LOCALAPPDATA%\Python\pythoncore-*") do (
        if exist "%%d\python.exe" set "SYS_PY=%%d\python.exe"
    )
)
if not defined SYS_PY (
    echo.
    echo [ERROR] Python 3.10+ was not found on this system.
    echo Please install Python from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)
echo [OK] Python detected: %SYS_PY%

REM 2. Check Node.js installation
set "NODE_EXE="
for /f "delims=" %%n in ('where node 2^>nul') do (
    if not defined NODE_EXE set "NODE_EXE=%%n"
)
if not defined NODE_EXE (
    if exist "%NODE_DIR%\node.exe" set "NODE_EXE=%NODE_DIR%\node.exe"
)
if not defined NODE_EXE (
    echo.
    echo [ERROR] Node.js LTS was not found on this system.
    echo Please install Node.js LTS from https://nodejs.org/
    echo.
    pause
    exit /b 1
)
echo [OK] Node.js detected: %NODE_EXE%

REM 3. Check backend virtual environment
if not exist "%VENV_PY%" (
    echo.
    echo [WARNING] Backend virtual environment not found at:
    echo   %VENV_DIR%
    echo To set it up manually, run:
    echo   cd backend ^&^& "%SYS_PY%" -m venv .venv ^&^& .venv\Scripts\pip install -r requirements.txt
    echo.
    choice /C YN /M "Would you like to create the backend virtual environment and install Python packages now"
    if errorlevel 2 (
        echo Setup cancelled. Please create backend\.venv before launching.
        pause
        exit /b 1
    )
    echo Creating Python virtual environment...
    "%SYS_PY%" -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo [ERROR] Failed to create backend\.venv.
        pause
        exit /b 1
    )
    echo Installing backend requirements...
    "%VENV_PY%" -m pip install --upgrade pip
    "%VENV_PY%" -m pip install -r "%BACKEND_DIR%\requirements.txt"
    if errorlevel 1 (
        echo [ERROR] Failed to install backend Python dependencies.
        pause
        exit /b 1
    )
)
echo [OK] Backend virtual environment ready.

REM 4. Check frontend node_modules
if not exist "%FRONTEND_DIR%\node_modules\vite\bin\vite.js" (
    echo.
    echo [WARNING] Frontend dependencies ^(node_modules^) are not installed in:
    echo   %FRONTEND_DIR%
    echo To install manually, run:
    echo   cd frontend ^&^& npm install
    echo.
    choice /C YN /M "Would you like to run npm install in frontend now"
    if errorlevel 2 (
        echo Setup cancelled. Please run npm install inside frontend\ before launching.
        pause
        exit /b 1
    )
    pushd "%FRONTEND_DIR%"
    call npm.cmd install
    if errorlevel 1 (
        popd
        echo [ERROR] npm install failed. Check your internet connection and retry.
        pause
        exit /b 1
    )
    popd
)
echo [OK] Frontend dependencies ready.

REM 5. Start Flask Backend (auto-creates stockwise.db & seeds stock catalog on first run)
netstat -ano | findstr "127.0.0.1:5000 " | findstr "LISTENING" >nul
if errorlevel 1 (
    echo Launching Flask Backend on http://127.0.0.1:5000 ...
    start "StockWise India - Backend" /D "%BACKEND_DIR%" cmd /k ".venv\Scripts\python.exe app.py"
) else (
    echo [INFO] Flask Backend is already running on port 5000.
)

REM 6. Start Vite Frontend
netstat -ano | findstr "127.0.0.1:5173 " | findstr "LISTENING" >nul
if errorlevel 1 (
    echo Launching Vite Frontend on http://127.0.0.1:5173 ...
    start "StockWise India - Frontend" /D "%FRONTEND_DIR%" cmd /k "node node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5173"
    ping -n 5 127.0.0.1 >nul
) else (
    echo [INFO] Vite Frontend is already running on port 5173.
    ping -n 2 127.0.0.1 >nul
)

echo.
echo Opening StockWise India at http://127.0.0.1:5173/ ...
start "" "http://127.0.0.1:5173/"

echo.
echo StockWise India is running! Keep the two service windows open while using the app.
echo To stop both servers cleanly, double-click "Stop StockWise India.bat".
ping -n 3 127.0.0.1 >nul
