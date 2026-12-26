@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Discographic
pushd "%~dp0" || exit /b 1
if not exist "app\Dockerfile" goto extract
if not exist "app\compose.yaml" goto extract
cd app
echo Discographic  -  Starting / Iniciando...
set "compose=docker compose -p discographic-desktop -f compose.yaml"
docker compose version >nul 2>nul || goto docker_error
set "platform="
for /f "delims=" %%i in ('docker version --format "{{.Server.Os}}/{{.Server.Arch}}" 2^>nul') do set "platform=%%i"
if not defined platform goto docker_error
set "image="
for /f "delims=" %%i in ('%compose% config --images') do set "image=%%i"
if not defined image goto docker_error
set "cached="
for /f "delims=" %%i in ('docker image inspect --format "{{.Os}}/{{.Architecture}}" "%image%" 2^>nul') do set "cached=%%i"
if "%cached%"=="%platform%" goto launch
if "%platform%"=="linux/arm64" goto build
if not "%platform%"=="linux/amd64" goto docker_error
echo Loading Discographic / Cargando Discographic...
docker load --input discographic.tar || goto extract
goto launch

:build
echo First start on ARM. This may take a few minutes / Preparando Discographic en ARM. Puede tardar unos minutos.
%compose% build || goto failed

:launch
%compose% up --detach --no-build --wait --wait-timeout 120 || goto failed
set "address="
for /f "delims=" %%i in ('%compose% port discographic 3800') do set "address=%%i"
if not defined address goto failed
echo Discographic  -  http://%address%
start "" "http://%address%" || (
  echo Open that address in your browser / Abre esa direccion en tu navegador.
  pause
)
popd
exit /b 0

:extract
echo Extract the complete Discographic.zip first.
echo Descomprime primero el ZIP completo.
goto error

:docker_error
echo Start Docker Desktop with Linux containers and try again.
echo Abre Docker Desktop con contenedores Linux y vuelve a intentarlo.
goto error

:failed
echo Could not start. Check the port and Docker Desktop. See START HERE.txt.
echo Comprueba el puerto y Docker. Consulta START HERE.txt.

:error
popd
pause
exit /b 1
