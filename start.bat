@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" 2>nul
if errorlevel 1 (
  echo Node.js 22.13 以上が必要です。次のページから LTS 版を入れて、もう一度開いてください。
  echo https://nodejs.org/ja/download
  pause
  exit /b 1
)
echo 準備しています。初回は数分かかります。
call npx --yes yarn@1.22.22 install --frozen-lockfile --silent
if errorlevel 1 goto failed
call npx --yes yarn@1.22.22 --silent build --logLevel warn
if errorlevel 1 goto failed
call npx --yes yarn@1.22.22 --silent start
if errorlevel 1 goto failed
exit /b 0

:failed
echo 起動できませんでした。上に出ている内容を確かめてください。
pause
exit /b 1
