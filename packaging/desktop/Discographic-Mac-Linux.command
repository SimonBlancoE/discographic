#!/bin/sh
set -eu

fail() {
  printf '\n%s\n%s\n' "$1" "$2" >&2
  if [ -t 0 ]; then
    printf 'Press Enter to close / Pulsa Intro para cerrar. '
    read -r _ || true
  fi
  exit 1
}

compose() {
  docker compose -p discographic-desktop -f compose.yaml "$@"
}

cd "$(dirname "$0")"
[ -f app/Dockerfile ] && [ -f app/compose.yaml ] ||
  fail 'Extract the whole Discographic.zip first.' 'Descomprime el ZIP completo primero.'
cd app
echo 'Discographic  |  Starting / Iniciando...'

if ! platform=$(docker version --format '{{.Server.Os}}/{{.Server.Arch}}' 2>/dev/null) ||
   ! docker compose version >/dev/null 2>&1; then
  fail 'Start Docker Desktop or Docker Engine with Compose, then try again.' 'Abre Docker con Compose y vuelve a intentarlo.'
fi

image=$(compose config --images) ||
  fail 'Update Docker Compose and try again.' 'Actualiza Docker Compose y vuelve a intentarlo.'
if [ "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image" 2>/dev/null || true)" != "$platform" ]; then
  case "$platform" in
    linux/amd64)
      echo 'Loading Discographic / Cargando Discographic...'
      docker load --input discographic.tar ||
        fail 'Extract a fresh copy of the complete ZIP.' 'Vuelve a descargar y extraer el ZIP completo.'
      ;;
    linux/arm64)
      echo 'First start on ARM. This may take a few minutes / Preparando la primera apertura en ARM. Puede tardar unos minutos.'
      compose build ||
        fail 'Check your internet connection and Docker storage, then retry.' 'Comprueba la conexión y el espacio en Docker y vuelve a intentarlo.'
      ;;
    *) fail 'Use Docker with Linux containers on x64 or ARM64.' 'Usa Docker con contenedores Linux en x64 o ARM64.' ;;
  esac
fi

compose up --detach --no-build --wait --wait-timeout 120 ||
  fail 'Could not start. Check the port and Docker Desktop. See START HERE.txt.' 'Comprueba el puerto y Docker. Consulta START HERE.txt.'
address=$(compose port discographic 3800) ||
  fail 'Check the address in Docker Desktop.' 'Comprueba la dirección en Docker Desktop.'
url="http://$address"
printf '\nDiscographic  |  %s\n' "$url"

case "$(uname -s)" in
  Darwin) open "$url" || true ;;
  Linux) if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] && command -v xdg-open >/dev/null; then xdg-open "$url" || true; fi ;;
esac
