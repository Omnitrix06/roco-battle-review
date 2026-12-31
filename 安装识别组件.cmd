@echo off
cd /d "%~dp0"
py -3.12 -m venv .venv || py -3 -m venv .venv
".venv\Scripts\python.exe" -m pip install -r tools\requirements.txt
pause
