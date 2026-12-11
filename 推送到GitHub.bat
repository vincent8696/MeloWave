@echo off
chcp 65001 >nul
cd /d "%~dp0"
title MeloWave 一键推送到 GitHub

echo.
echo   ============================================================
echo     MeloWave 一键推送到 GitHub
echo   ============================================================
echo.
echo   只需一个 GitHub token（约 1 分钟）：
echo     1. 打开 https://github.com/settings/tokens/new
echo     2. Note 填：MeloWave
echo     3. 勾选权限：repo （完整仓库权限）
echo     4. 点 Generate token，复制那串字符
echo.
echo   脚本会自动创建仓库并推送源码，你不用手动建仓。
echo   ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo   [错误] 未找到 python，请先安装 Python 3。
  pause
  exit /b 1
)

python "%~dp0推送到GitHub.py" %1

echo.
pause
