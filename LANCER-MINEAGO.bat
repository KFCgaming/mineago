@echo off
title MINEAGO
cd /d "%~dp0"
if not exist node_modules call npm install
echo.
echo MINEAGO va s'ouvrir dans ton navigateur.
echo Garde cette fenetre ouverte pendant que tu joues.
echo.
call npm run dev
pause
