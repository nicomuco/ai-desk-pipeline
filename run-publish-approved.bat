@echo off
setlocal
cd /d "%~dp0"
echo === AI Desk Lab: Share, Check, Build, and Publish ===
echo.
call npm run pipe -- share --all
if errorlevel 1 (
  echo [ERROR] share --all failed.
  pause
  exit /b 1
)
call npm run pipe -- publish
if errorlevel 1 (
  echo [ERROR] publish failed.
  pause
  exit /b 1
)
echo.
echo [DONE] Published and pushed to GitHub. GitHub Actions will deploy and queue Telegram auto-posts.
pause
exit /b 0
