@echo off
chcp 65001 >nul
start "" explorer.exe /select,"%~dp0浏览器扩展"
start "" "%~dp0安装指南.html"
