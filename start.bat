@echo off
title SpendWise Local Server
start "" http://localhost:8080/
powershell -ExecutionPolicy Bypass -File "%~dp0start-server.ps1"
