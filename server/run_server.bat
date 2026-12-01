@echo off
setlocal

cd /d "%~dp0"

set "PYTHON_EXE=C:\Users\%USERNAME%\virtual_environments\server\.venv\Scripts\python.exe"

if not exist "%PYTHON_EXE%" (
    echo Virtual environment Python not found at: "%PYTHON_EXE%"
    exit /b 1
)

"%PYTHON_EXE%" -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload %*
exit /b %ERRORLEVEL%
