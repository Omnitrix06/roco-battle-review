@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" server.py auto
) else if exist "..\roco-video\work\venv\Scripts\python.exe" (
  "..\roco-video\work\venv\Scripts\python.exe" server.py auto
) else (
  py -3 server.py auto
)
if errorlevel 1 pause
