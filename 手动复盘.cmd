@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" server.py manual
) else if exist "..\roco-video\work\venv\Scripts\python.exe" (
  "..\roco-video\work\venv\Scripts\python.exe" server.py manual
) else (
  py -3 server.py manual
)
if errorlevel 1 pause
