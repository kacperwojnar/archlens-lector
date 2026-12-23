@echo off
rem Starts archlens and Lector in their newest version. Drop a project folder on this file to open it on the map.
chcp 65001 >nul
set "PY=python"
where py >nul 2>nul && set "PY=py -3"
rem One line: this file may be replaced by a newer one while it runs.
(%PY% "%~dp0start.py" %* || pause) & exit /b
