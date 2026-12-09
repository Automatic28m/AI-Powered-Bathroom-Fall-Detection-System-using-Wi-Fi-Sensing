@echo off
rem Checks Python, packages, CUDA GPU, paths and disk space before training.
rem Double-click this file, or run it from a terminal in this folder.
chcp 65001 >nul
cd /d "%~dp0"

rem PLACEHOLDER: the virtual environment created for this project (leave as is if it is already active)
set "VENV=D:\PATH_TO\venv"
if exist "%VENV%\Scripts\activate.bat" call "%VENV%\Scripts\activate.bat"

set PYTHONIOENCODING=utf-8
python check_setup.py
echo.
pause
