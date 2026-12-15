@echo off
setlocal EnableExtensions DisableDelayedExpansion
title RecoTune - Android release
cd /d "%~dp0" || exit /b 1
echo === RecoTune: Android release APK, arm64-v8a ===
echo Project: %CD%

if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not exist "%JAVA_HOME%\bin\java.exe" set "JAVA_HOME=%LOCALAPPDATA%\Programs\Android Studio\jbr"
if not exist "%JAVA_HOME%\bin\java.exe" (
  echo [ERROR] Set JAVA_HOME to Android Studio JBR.
  exit /b 1
)
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not exist "%ANDROID_HOME%\build-tools" (
  echo [ERROR] Android SDK missing. Check ANDROID_HOME.
  exit /b 1
)
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%PATH%"
set "CI=1"
set "EXPO_NO_TELEMETRY=1"
set "NODE_ENV=development"
where node.exe >nul 2>&1 || exit /b 1
set "SIGNER="
for /f "delims=" %%V in ('dir /b /ad /o-n "%ANDROID_HOME%\build-tools"') do if not defined SIGNER if exist "%ANDROID_HOME%\build-tools\%%V\apksigner.bat" set "SIGNER=%ANDROID_HOME%\build-tools\%%V\apksigner.bat"
if not defined SIGNER (
  echo [ERROR] Install Android SDK Build Tools with apksigner.
  exit /b 1
)

echo [1/4] Checking dependencies and Android compatibility patch...
node -e "const fs=require('fs');const stamp='node_modules/.package-lock.json';if(!fs.existsSync(stamp)||['package.json','package-lock.json'].some(p=>fs.statSync(p).mtimeMs>fs.statSync(stamp).mtimeMs)||!fs.existsSync('node_modules/.bin/patch-package.cmd')||!fs.existsSync('node_modules/expo/bin/cli'))process.exit(1)"
if errorlevel 1 (
  call npm.cmd install --include=dev --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
call node_modules\.bin\patch-package.cmd --error-on-fail
if errorlevel 1 exit /b 1

echo [2/4] Updating native Android configuration...
set "NODE_ENV=production"
node node_modules\expo\bin\cli prebuild --platform android --no-install --no-clean
if errorlevel 1 exit /b 1
if not exist "android\gradlew.bat" exit /b 1

echo [3/4] Assembling signed release...
pushd android || exit /b 1
call gradlew.bat --init-script "..\tools\windows-cmake.gradle" --no-daemon --no-parallel --max-workers=2 --console=plain -PreactNativeArchitectures=arm64-v8a assembleRelease
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" exit /b %RESULT%

echo [4/4] Verifying and archiving APK...
set "APK=android\app\build\outputs\apk\release\app-release.apk"
if not exist "%APK%" exit /b 1
call "%SIGNER%" verify --print-certs "%APK%"
if errorlevel 1 exit /b 1
node.exe tools\verify-android-player.mjs "%SIGNER%" "%APK%"
if errorlevel 1 exit /b 1
if not exist "dist" mkdir "dist"
set "STAMP="
for /f %%T in ('powershell.exe -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmmss"') do set "STAMP=%%T"
if not defined STAMP exit /b 1
set "ARCHIVE=dist\RecoTune-release-arm64_%STAMP%.apk"
copy /b /y "%APK%" "%ARCHIVE%" >nul
if errorlevel 1 exit /b 1
echo Verified: %CD%\%ARCHIVE%
exit /b 0
