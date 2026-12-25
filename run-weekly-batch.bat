@echo off
setlocal
cd /d "%~dp0"
echo === AI Desk Lab: Weekly 3-Post Batch ===
echo.
call npm run weekly
if errorlevel 1 (
  echo.
  echo [ERROR] Weekly batch failed. Check output above.
  pause
  exit /b 1
)
echo.
echo [DONE] Drafts prepared. Review drafts, run approve, then run run-publish-approved.bat
pause
exit /b 0
