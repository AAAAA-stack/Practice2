@echo off
cls
title Cyber Agent Infrastructure Startup

echo ===================================================
echo   ЗАПУСК ИНФРАСТРУКТУРЫ КИБЕР-АССИСТЕНТА
echo ===================================================
echo.

:: 1. Запуск Python бэкенда в отдельном окне
echo [1/2] Запуск FastAPI сервера (активация venv и Whisper)...
start "Backend (FastAPI)" cmd /k "cd backend && .\venv\Scripts\activate && uvicorn main:app --reload"

:: Небольшая пауза, чтобы бэкенд успел инициализироваться
timeout /t 2 /nobreak >nul

:: 2. Запуск React фронтенда в отдельном окне
echo [2/2] Запуск фронтенда Vite (React)...
start "Frontend (Vite)" cmd /k "cd frontend && npm run dev"

echo.
echo ===================================================
echo   ВСЕ СИСТЕМЫ ИНИЦИАЛИЗИРОВАНЫ СУКСЕССНО!
echo   Не закрывай открывшиеся окна терминалов.
echo ===================================================
echo.
pause