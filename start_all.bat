@echo off
REM ================================================================
REM Start all microservices & frontend for Cinema Booking System v2.0
REM ================================================================

echo ============================================================
echo        CINEMA BOOKING SYSTEM v2.0 - START ALL SERVICES
echo ============================================================
echo.

set ROOT_DIR=%~dp0

where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Python is not installed or not in PATH
    pause
    exit /b 1
)

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH
    pause
    exit /b 1
)

echo [1/5] Starting Auth ^& User Service (Port 8002)...
start "Auth Service - Port 8002" cmd /k "cd /d %ROOT_DIR%services\auth-service && uvicorn app.main:app --reload --host 0.0.0.0 --port 8002"
timeout /t 2 /nobreak >nul

echo [2/5] Starting Cinema ^& Crawler Service (Port 8003)...
start "Cinema Service - Port 8003" cmd /k "cd /d %ROOT_DIR%services\cinema-service && uvicorn app.main:app --reload --host 0.0.0.0 --port 8003"
timeout /t 2 /nobreak >nul

echo [3/5] Starting Seat Booking Service (Port 8004)...
start "Seat Booking Service - Port 8004" cmd /k "cd /d %ROOT_DIR%services\seatbooking-service && node src/app.js"
timeout /t 2 /nobreak >nul

echo [4/5] Starting API Gateway (Port 8080)...
start "API Gateway - Port 8080" cmd /k "cd /d %ROOT_DIR%services\api_gateway && python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8080"
timeout /t 2 /nobreak >nul

echo [5/5] Starting Frontend (Vite - Port 5174)...
start "Frontend - Port 5174" cmd /k "cd /d %ROOT_DIR%cinema_frontend && npm run dev"

echo.
echo ============================================================
echo        ALL SERVICES STARTED SUCCESSFULLY!
echo ============================================================
echo  - API Gateway:          http://localhost:8000
echo  - Auth Service:         http://localhost:8002
echo  - Cinema ^& Crawler:     http://localhost:8003
echo  - Seat Booking Service: http://localhost:8004
echo  - Frontend:             http://localhost:5173
echo ============================================================
pause
