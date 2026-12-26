<div align="center">

# Discographic

**Tu colección de Discogs, por fin en casa.**

Explora por portadas, encuentra tus discos mejor valorados y consulta los detalles de cada copia. Discographic se aloja en tu propio equipo.

[![Última versión](https://img.shields.io/github/v/release/SimonBlancoE/discographic?color=d1a45a&label=versión)](https://github.com/SimonBlancoE/discographic/releases)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-57534e.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/docker-listo-57534e.svg?logo=docker&logoColor=white)](#inicio-rápido)

[Read in English](./README.md)

<br />

<img src="docs/screenshots/dashboard.es.webp" alt="Panel de Discographic con portadas recientes, valoraciones y Wantlist" width="900" />

</div>

<br />

## Por qué Discographic

- **Encuentra una edición.** Combina palabras del artista, título, sello o número de catálogo en cualquier orden, incluso sin tildes. Escribe `#` seguido del ID de la edición en Discogs para ver todas tus copias.
- **Sabes lo que tienes.** Cuánto vale, qué discos buscan los coleccionistas y en qué estado está cada copia.
- **Tus datos se quedan contigo.** Funciona en tu ordenador o servidor y guarda una copia local de tu colección. Las estrellas, la carpeta, el estado y las notas de una copia se envían a Discogs. Las decisiones de compra de la Wantlist quedan en Discographic.

## Lo más destacado

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collection.es.webp" alt="Colección por fecha de alta, con valoraciones bajo cada portada" width="100%" />
      <p><strong>Explora por portadas</strong><br />Alterna entre portadas y tabla. Filtra por artista, género, estilo, década, formato, sello, carpeta, estado o estrellas. Salta a una página de 20, 50 o 100 copias. Al volver de la ficha recuperas tu posición.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/release.es.webp" alt="Ficha de un disco con datos de la comunidad y los de tu copia" width="100%" />
      <p><strong>Cada copia, a fondo</strong><br />Consulta temas y datos de la comunidad. Edita el estado del disco y la funda, la carpeta y las notas. También puedes poner o quitar estrellas desde la lista. Consulta el resto de ediciones del álbum y cuáles ya tienes.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/insights.es.webp" alt="Rankings de rareza y demanda" width="100%" />
      <p><strong>Rareza y demanda</strong><br />Descubre tus discos más deseados, más codiciados y más raros, según cuántos coleccionistas de Discogs los tienen y los buscan.</p>
    </td>
    <td width="50%" valign="top" align="center">
      <img src="docs/screenshots/mobile.es.webp" alt="Discographic en el móvil" width="45%" />
      <p align="left"><strong>Cómoda también en el móvil</strong><br />En el móvil, abre Acciones para importar, exportar, imprimir o cambiar de divisa. La interfaz está disponible en español e inglés.</p>
    </td>
  </tr>
</table>

### Y además

| | |
|---|---|
| 💰 **Valor de la colección** | La estimación de Discogs (mínimo / mediana / máximo) con su evolución, más el precio de mercado de cada disco. |
| 🏷️ **Precios sugeridos** | Lo que Discogs sugiere pedir según el estado, con el de tu copia resaltado (requiere ajustes de vendedor en Discogs). |
| 📊 **Estadísticas** | Consulta el crecimiento y la media de tus valoraciones. Pulsa una barra, un artista o un grupo de estrellas para abrir esos discos, incluidos los que faltan por valorar. |
| 🖼️ **Mosaico de portadas** | Genera un póster JPG con todos los resultados y un vinilo para las copias sin imagen, o un mosaico continuo de portadas de hasta 7200 px. Puedes cancelar la descarga. |
| 🖨️ **Catálogo imprimible** | Imprime todos los resultados en el orden elegido. Con más de 100 copias, activa las portadas si las necesitas y pulsa Imprimir cuando termine la preparación. |
| 📥 **Importar / exportar** | Excel y CSV. Edita valoraciones y notas en una hoja de cálculo y vuelve a importarlas. |
| 🎯 **Gestor de Wantlist** | Busca por artista, título, nota o #ID. Ordena por prioridad o precio objetivo y abre las copias que ya tienes. Usa Ver todos para incluir ocultos y resueltos. |
| 🎲 **Qué pincho hoy** | Deja que la app elija un disco al azar y desbloquea logros a medida que crece tu colección. |
| 👥 **Multiusuario** | Cada persona conecta su propia cuenta de Discogs y solo ve su colección. |

## Inicio rápido

Necesitas [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/SimonBlancoE/discographic.git
cd discographic
docker compose up -d
```

Abre **http://localhost:3800** y sigue estos pasos.

1. **Crea tu cuenta.** El primer usuario es el administrador.
2. **Conecta Discogs.** En *Ajustes*, escribe tu usuario de Discogs y un token personal ([consíguelo aquí](https://www.discogs.com/settings/developers) → *Generate new token*).
3. **Sincroniza.** Pulsa *Sincronizar con Discogs* y sigue el progreso en el Dashboard.

### Actualizar

Para una instalación con Docker Compose, usa la misma carpeta, el mismo nombre de proyecto y el mismo volumen. Espera a que terminen las importaciones y sincronizaciones. Conserva la versión anterior y los ajustes externos, incluido `SESSION_SECRET` si lo defines fuera de `.env`.

1. **Guarda una copia con la app detenida.** Desde el clon de Git, ejecuta el bloque completo. La carpeta privada que indica al final contiene la revisión, el archivo `.env` si existe y todo `/app/data`, incluidas las credenciales guardadas. Si falla algún paso, detente y comprueba la copia antes de actualizar.

   ```bash
   (
     set -eu
     umask 077
     backup=$(mktemp -d "$HOME/discographic-backup.XXXXXXXX")
     git rev-parse HEAD > "$backup/revision"
     if [ -f .env ]; then cp .env "$backup/.env"; fi
     mkdir "$backup/data"
     docker compose stop discographic
     docker compose cp discographic:/app/data/. "$backup/data/"
     test -s "$backup/data/discographic.db"
     printf '%s\n' "$backup"
   )
   ```

2. **Cambia a la revisión elegida** y comprueba que sigue usando el volumen anterior. Deja espacio libre para la migración de SQLite. En el primer arranque, la versión 0.5 prepara el texto de búsqueda y los índices de ordenación automáticamente. No hace falta importar nada ni volver a conectar Discogs.

   ```bash
   docker compose up -d --build discographic
   docker compose ps
   ```

3. **Comprueba los datos antes de sincronizar.** Entra con tu usuario habitual y revisa el recuento, una copia con notas y valoración, las vistas guardadas y la Wantlist. Si aparece el alta inicial en una instalación que ya tenía usuarios, detén la app y comprueba el volumen. Cambiar el usuario o el token de una conexión existente reinicia los datos locales de esa cuenta.

**Para volver atrás**, detén el servicio, conserva el volumen actualizado y recupera la revisión y configuración anteriores. Asigna un volumen nuevo y vacío a `/app/data` en Compose. Con `backup` apuntando a la carpeta guardada, ejecuta `docker compose create --build discographic`, `docker compose cp "$backup/data/." discographic:/app/data/` y `docker compose start discographic`. Repite las comprobaciones. Evita `docker compose down -v`, que elimina los volúmenes del proyecto.

## Configuración

Opcional. Copia `.env.example` a `.env` para cambiar cualquiera de estas variables:

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `PORT` | `3800` | Puerto publicado en el host con Docker Compose; el contenedor escucha en `3800`. Si ejecutas el servidor directamente, define el puerto de escucha. |
| `HOST_IP` | `127.0.0.1` | Interfaz a la que se enlaza Docker. Usa tu IP de red local para abrirla desde otros dispositivos. |
| `COOKIE_SECURE` | `false` | Ponlo en `true` si sirves la app por HTTPS. |
| `TRUST_PROXY` | `1` si `COOKIE_SECURE=true` | Saltos de proxy de confianza, por ejemplo detrás de Cloudflare Tunnel o de un proxy inverso. |
| `SESSION_SECRET` | *(generado)* | Secreto para firmar las cookies. Si está vacío, se crea uno aleatorio y se guarda en el volumen de datos. |

Las credenciales de Discogs nunca se configuran aquí: cada usuario añade las suyas dentro de la app.

## Preguntas frecuentes

**¿Está seguro mi token de Discogs?** Se guarda en tu servidor y solo el servidor lo usa para hablar con Discogs. El navegador solo ve una vista previa abreviada.

**¿Por qué tarda la sincronización?** Discographic descarga todas las páginas para comprobar altas y bajas. El servidor comparte un máximo de 55 solicitudes a la API de Discogs por minuto y respeta las pausas de Discogs. Los precios y los datos de comunidad se actualizan por separado. La búsqueda y los filtros usan la copia local. Abrir una ficha o una imagen sin guardar puede requerir conexión.

**¿Puedo usarla sin Docker?** Sí. Mira *Desarrollo* más abajo. Necesitas Node.js 24 y pnpm.

## Desarrollo

Las capturas usan una colección ficticia. Consulta el [registro de cambios](CHANGELOG.md) y la [prueba reproducible con 12.037 copias](CONTRIBUTING.md#large-collection-check).

```bash
pnpm install
pnpm run dev:server   # API en http://localhost:3800
pnpm run dev          # app en http://localhost:5173
```

Hecha con React 19, React Router 7, Tailwind CSS 4, Vite 8, Express 5, SQLite (better-sqlite3), Recharts y Sharp, todo en TypeScript.
Antes de abrir un pull request, lee [CONTRIBUTING.md](./CONTRIBUTING.md) para ver las normas del proyecto y los comandos de verificación.

## Licencia

[MIT](LICENSE)
