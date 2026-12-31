@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "PYTHONUTF8=1"
where py.exe >nul 2>nul
if errorlevel 1 goto usepython
py -3 -u "tools\sync_icons.py" %*
if not errorlevel 1 py -3 "integration\catalog.py"
goto done
:usepython
python -u "tools\sync_icons.py" %*
if not errorlevel 1 python "integration\catalog.py"
:done
set "rc=%errorlevel%"
if not "%rc%"=="0" echo 更新未完成，请检查网络及 Python 版本后重试。
if not defined ROCO_NO_PAUSE pause
exit /b %rc%
