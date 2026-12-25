@echo off
title MINEAGO - reseau
cd /d "%~dp0"
if not exist node_modules call npm install
echo.
echo Les casques et ordinateurs du meme Wi-Fi peuvent rejoindre la partie.
echo Ouvre l'adresse "Network" affichee ci-dessous sur chaque appareil, puis accepte l'avertissement de securite.
echo Garde cette fenetre ouverte pendant que vous jouez.
echo.
call npm run quest
pause
