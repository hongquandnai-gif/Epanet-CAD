@echo off
setlocal enabledelayedexpansion
echo ============================================================
echo   EpanetCAD 2.3 — Build Native epanet2.dll + AutoCAD Plugin
echo ============================================================

:: 1. Build native OWA-EPANET 2.3 shared library (epanet2.dll x64)
echo [1/3] Compiling OWA-EPANET 2.3 (epanet2.dll x64) via CMake...
pushd ..
cmake -B build -A x64 -DBUILD_SHARED_LIBS=ON -DBUILD_TESTS=OFF
cmake --build build --config Release --target epanet2
if errorlevel 1 (
    echo [ERROR] CMake build for epanet2.dll failed. Ensure Visual Studio C++ & CMake are installed.
    popd
    exit /b 1
)
copy /Y build\bin\Release\epanet2.dll autocad-plugin\epanet2.dll
popd

:: 2. Build AutoCAD .NET Plugin (net8.0-windows for AutoCAD 2025+ and net48 for AutoCAD 2021-2024)
echo [2/3] Building EpanetAutoCAD.dll (.NET 8 & .NET 4.8)...
if "%ACAD_DIR%"=="" set ACAD_DIR=C:\Program Files\Autodesk\AutoCAD 2025
dotnet build EpanetAutoCAD.csproj -c Release -p:ACAD_DIR="%ACAD_DIR%"
if errorlevel 1 (
    echo [WARN] Check ACAD_DIR path to match your installed AutoCAD folder.
    exit /b 1
)

:: 3. Assemble EpanetAutoCAD.bundle for zero-config autoloading
echo [3/3] Packaging EpanetAutoCAD.bundle...
set BUNDLE=dist\EpanetAutoCAD.bundle
if exist "%BUNDLE%" rmdir /s /q "%BUNDLE%"
mkdir "%BUNDLE%\Contents\net8.0-windows"
mkdir "%BUNDLE%\Contents\net48"
copy /Y PackageContents.xml "%BUNDLE%\PackageContents.xml"
if exist "bin\Release\net8.0-windows\EpanetAutoCAD.dll" (
    copy /Y bin\Release\net8.0-windows\*.dll "%BUNDLE%\Contents\net8.0-windows\"
    copy /Y epanet2.dll "%BUNDLE%\Contents\net8.0-windows\"
)
if exist "bin\Release\net48\EpanetAutoCAD.dll" (
    copy /Y bin\Release\net48\*.dll "%BUNDLE%\Contents\net48\"
    copy /Y epanet2.dll "%BUNDLE%\Contents\net48\"
)

echo.
echo [DONE] Copy "%BUNDLE%" to:
echo   %%APPDATA%%\Autodesk\ApplicationPlugins\EpanetAutoCAD.bundle
echo Hoac dung lenh NETLOAD trong AutoCAD va chon EpanetAutoCAD.dll.
pause
