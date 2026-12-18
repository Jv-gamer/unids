@echo off
chcp 65001 >nul
title Unids - servidor
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando pela primeira vez, aguarde...
  call npm install
)
start "" http://localhost:3000
node server\server.js
pause
