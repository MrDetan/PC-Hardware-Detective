@echo off
title PC Hardware Detective & Crash Guard
chcp 65001 >nul
cd /d "%~dp0"

echo =======================================================
echo    🛡️  PC HARDWARE DETECTIVE ^& CRASH GUARD
echo    Auditoría de Componentes y Diagnóstico de Apagados
echo =======================================================
echo.
echo Verificando entorno...

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] No se encontró Node.js instalado en el sistema.
    echo Por favor instala Node.js para ejecutar la aplicación.
    pause
    exit /b 1
)

echo Iniciando servidor local en el puerto 3456...
start "" http://localhost:3456

node server.js
