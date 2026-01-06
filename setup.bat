@echo off
echo ========================================
echo Smart Traffic Control System - Setup
echo ML-Based with Python Backend
echo ========================================
echo.

echo [1/3] Checking Python installation...
python --version
if %errorlevel% neq 0 (
    echo ERROR: Python not found. Please install Python 3.8 or higher.
    pause
    exit /b 1
)
echo.

echo [2/3] Installing Python dependencies...
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo ERROR: Failed to install dependencies.
    pause
    exit /b 1
)
echo.

echo [3/3] Setup complete!
echo.
echo ========================================
echo   NEXT STEPS:
echo ========================================
echo.
echo 1. Start the backend server:
echo    python app.py
echo.
echo 2. Open your browser to:
echo    http://localhost:5000
echo.
echo ========================================
echo.
pause
