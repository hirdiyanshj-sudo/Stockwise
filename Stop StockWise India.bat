@echo off
title Stop StockWise India
echo Stopping StockWise India servers on ports 5000 and 5173...

for /f "tokens=5" %%a in ('netstat -ano ^| findstr "127.0.0.1:5000 " ^| findstr "LISTENING"') do (
    taskkill /PID %%a /F >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr "127.0.0.1:5173 " ^| findstr "LISTENING"') do (
    taskkill /PID %%a /F >nul 2>&1
)

echo Stopped StockWise India servers.
ping -n 2 127.0.0.1 >nul
