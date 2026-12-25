@echo off
title MINEAGO - Publier
cd /d "%~dp0"
where git >nul 2>nul || (echo Git n'est pas installe : https://git-scm.com & pause & exit /b 1)
if not exist node_modules call npm install
if not exist .git git init -b main
git remote get-url origin >nul 2>nul && goto verifier
echo.
echo Premiere publication : cree un depot PRIVE et VIDE sur https://github.com/new
set /p "DEPOT=Colle ici son adresse (https://github.com/.../mineago.git) : "
git remote add origin "%DEPOT%" || goto erreur
:verifier
echo.
echo Verification du jeu avant l'envoi...
call npm run build || goto erreur
node outils/tester-serveur.mjs || goto erreur
echo.
set "NOTE=Mise a jour"
set /p "NOTE=Qu'as-tu change ? (Entree pour passer) : "
git add -A
git diff --cached --quiet || git commit -m "%NOTE%" || goto erreur
git push -u origin HEAD:main || goto erreur
echo.
echo C'est envoye. Render met le jeu a jour dans quelques minutes.
pause
exit /b 0
:erreur
echo.
echo Rien n'est publie : lis le message ci-dessus, ou envoie-le a ton assistant.
echo Si c'est l'adresse du depot : git remote remove origin, puis relance ce fichier.
pause
exit /b 1
