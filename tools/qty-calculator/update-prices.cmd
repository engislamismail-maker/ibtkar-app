@echo off
rem دبل كليك = حدّث أسعار الحاسبة من مواقع الموردين دلوقتي
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo محتاج Node.js 18 او احدث: https://nodejs.org & pause & exit /b 1)
node update-prices.mjs
echo.
echo التقرير الكامل في last-update.md
pause
