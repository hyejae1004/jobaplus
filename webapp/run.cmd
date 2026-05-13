@echo off
setlocal

set "ROOT=%~dp0"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\OpenAI\Codex\bin\node.exe" set "NODE_EXE=%LOCALAPPDATA%\OpenAI\Codex\bin\node.exe"
if not defined NODE_EXE if exist "%ROOT%.runtime\node\node.exe" set "NODE_EXE=%ROOT%.runtime\node\node.exe"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%ROOT%run.ps1" %*

endlocal
