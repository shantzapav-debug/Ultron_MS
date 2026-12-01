@echo off
title Ultron_MS Weekly Email
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0trigger-weekly-email.ps1"
