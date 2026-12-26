# De la descarga a tu primer disco

[Volver a Discographic](../README.es.md) · [Read in English](getting-started.md) · [Actualizar una instalación existente](#actualizar)

Ten a mano tu usuario de Discogs. Primero crearás una cuenta para entrar en Discographic y luego conectarás tu colección de Discogs. La aplicación se abre en el navegador de tu ordenador.

## 1. Abre Discographic

1. Instala y abre [Docker Desktop](https://www.docker.com/products/docker-desktop/). Espera a que termine de arrancar. En Linux también puedes usar [Docker Engine con el complemento Compose](https://docs.docker.com/compose/install/).
2. Descarga **[Discographic.zip](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** de la [versión oficial](https://github.com/SimonBlancoE/discographic/releases/tag/v0.5.0). Busca ese nombre en **Assets**. Las dos descargas llamadas **Source code** son para desarrollo.
3. Descomprime **la carpeta entera**. En Windows, haz clic con el botón derecho sobre el ZIP y elige **Extraer todo**. Deja la carpeta `app` junto a los lanzadores.
4. Abre el lanzador de tu ordenador. Solo necesitas uno.

| Ordenador | Cómo empezar |
| --- | --- |
| Windows | Haz doble clic en **Discographic-Windows.cmd**. Usa Docker Desktop en modo de contenedores Linux. |
| Mac | Abre **Discographic-Mac-Linux.command**. |
| Linux | Abre una terminal en la carpeta descomprimida y ejecuta `sh ./Discographic-Mac-Linux.command`. |

Deja abierta la ventana hasta que aparezca el navegador. El ZIP trae la aplicación preparada para equipos Intel y AMD de 64 bits. En los Mac con chip de Apple y otros equipos ARM64, Docker prepara la aplicación la primera vez. Necesita internet y puede tardar unos minutos.

## 2. Crea tu cuenta local

Elige un nombre y una contraseña nueva. La primera cuenta será la administradora y podrá añadir más usuarios. Arriba a la derecha puedes elegir español o inglés.

<img src="screenshots/setup.es.webp" width="370" alt="Crear primer usuario con los campos de usuario, contraseña y confirmación" />

Si ya tenías una cuenta y te sale **Crear primer usuario**, detente y comprueba el [volumen de datos](#actualizar).

## 3. Conecta Discogs

1. Pulsa **Ir a ajustes** y escribe tu **usuario de Discogs**.
2. Pulsa **Obtener un token en Discogs**. Inicia sesión en [discogs.com](https://www.discogs.com/settings/developers). Si te hace falta un token personal, pulsa **Generate new token**.
3. Copia el token, vuelve a Discographic y pégalo en **Token Discogs**. Pulsa **Guardar ajustes**.

<img src="screenshots/settings.es.webp" width="620" alt="Cuenta Discogs con el enlace para conseguir el token, el campo para pegarlo y el botón Guardar ajustes" />

El token da acceso a tu colección. Guárdalo en privado. Discographic lo conserva en tu equipo. La contraseña de Discogs solo se introduce en discogs.com.

## 4. Sincroniza y explora

Pulsa **Ir al Dashboard para sincronizar** y luego **Sincronizar con Discogs**. Deja Docker abierto. Las colecciones grandes tardan más porque la aplicación descarga todas las páginas y respeta los límites de Discogs. Los precios y los datos de la comunidad se actualizan por separado.

- **Haz un póster.** En **Colección**, filtra por cinco estrellas, abre el mosaico con el botón de cuadrícula y pulsa **Descargar** y **Descargar póster JPG**.
- **Encuentra todas tus copias.** Escribe `#` seguido del ID de la edición en el buscador. Abre una copia para ver los temas, el estado, la carpeta y tus notas. Los cambios de estrellas, estado, notas y carpeta se envían a Discogs.
- **Prepara tu próxima visita a una feria.** Abre la **Wantlist** y actualízala desde Discogs. Comprueba qué discos ya tienes. Los precios objetivo, las prioridades y las notas de compra se quedan en tu equipo.
- **Llévate una lista.** Exporta la selección filtrada a CSV o Excel, o imprime un catálogo. Si hay más de 100 discos, activa las portadas si las necesitas y pulsa **Imprimir** cuando se carguen todas las páginas. En una pantalla pequeña, abre **Acciones**.

## Para volver otro día

Guarda [http://127.0.0.1:3800](http://127.0.0.1:3800) en favoritos. Puedes cerrar el navegador y dejar Discographic funcionando. Para detenerlo, pulsa **Stop** en `discographic-desktop` dentro de Docker Desktop. Vuelve a abrir el lanzador para arrancarlo. Conserva el volumen de Docker `discographic-desktop_collection`. Ahí están las cuentas, la colección y las portadas guardadas.

## Problemas de arranque

| Qué ocurre | Qué probar |
| --- | --- |
| El navegador no se abre | Comprueba que Docker está en marcha. Espera a que el lanzador muestre una dirección y ábrela en tu navegador. |
| Falta el lanzador | Descomprime entero el archivo **Discographic.zip** de la versión oficial. La carpeta **app** debe quedar junto al lanzador. |
| El sistema operativo bloquea el archivo | Comprueba que el ZIP procede de la versión oficial. Si prefieres compilarlo tú, usa la [instalación desde el código](../README.es.md#para-servidores-y-desarrollo). |
| Docker dice que el puerto 3800 está ocupado | Comprueba primero si Discographic ya está funcionando. Para una instalación nueva, guarda `DISCOGRAPHIC_PORT=3801` en un archivo llamado `.env` dentro de la carpeta `app` descomprimida. Vuelve a abrir el lanzador y usa la nueva dirección. |
| Discogs rechaza el token | Comprueba que el usuario y el token pertenecen a la misma cuenta. Sustituir una conexión existente reinicia los datos locales de esa persona. Haz una copia antes. |
| La colección aparece vacía | Comprueba tu cuenta y el progreso de sincronización. Espera a que acabe la descarga. Quita los filtros. Si falla la carga de una página, pulsa **Reintentar**. |

## Actualizar

**Mantén el mismo método de instalación.** El ZIP utiliza su propio volumen de Docker. Abrirlo junto a una instalación de Git o de servidor no importa sus datos. Conserva la versión anterior, el nombre del proyecto, el volumen y los ajustes externos, incluido `SESSION_SECRET` si lo defines fuera de `.env`.

### Haz una copia antes de cambiar de versión

Espera a que terminen las importaciones y sincronizaciones. Detén la aplicación antes de copiar los datos. Las copias contienen credenciales, así que guárdalas en privado. Si falla algún paso, detente y comprueba la copia.

Desde la carpeta actual de Compose (el clon de Git o la carpeta `app` del ZIP), ejecuta este bloque en una terminal de Mac o Linux. Si usas un nombre de proyecto de Compose personalizado, mantenlo durante todo el proceso.

```bash
(
  set -eu
  umask 077
  backup=$(mktemp -d "$HOME/discographic-backup.XXXXXXXX")
  if [ -e .git ]; then git rev-parse HEAD > "$backup/revision"; fi
  if [ -f .env ]; then cp .env "$backup/.env"; fi
  mkdir "$backup/data"
  docker compose stop discographic
  docker compose cp discographic:/app/data/. "$backup/data/"
  test -s "$backup/data/discographic.db"
  printf '%s\n' "$backup"
)
```

En Windows, abre PowerShell en esa misma carpeta y ejecuta este bloque.

```powershell
$backup = Join-Path $HOME ("discographic-backup-" + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path "$backup\data" -ErrorAction Stop | Out-Null
if (Test-Path .env) { Copy-Item .env "$backup\.env" -ErrorAction Stop }
docker compose stop discographic
if ($LASTEXITCODE) { throw "Stop failed" }
docker compose cp discographic:/app/data/. "$backup\data"
if ($LASTEXITCODE -or !(Test-Path "$backup\data\discographic.db")) { throw "Backup failed" }
Write-Output $backup
```

Guarda la carpeta que se indica al final y una copia de la instalación anterior. Si utilizas `docker run`, detén el contenedor y copia todo `/app/data`, incluidos los archivos ocultos. Conserva el montaje y la configuración originales.

### Arranca la nueva versión

- **Desde un clon de Git**, comprueba que no tienes cambios sin guardar en Git. En la carpeta del clon del repositorio público, ejecuta `git fetch origin tag v0.5.0` y `git switch --detach v0.5.0`. A continuación, ejecuta `docker compose up -d --build discographic` y `docker compose ps`. Para clones anteriores al 30 de septiembre de 2026, consulta la [nota sobre el historial](../CONTRIBUTING.md#repository-history-maintenance).
- **Desde un ZIP de escritorio anterior**, extrae el nuevo paquete en su propia carpeta. Si personalizaste `app/.env`, cópialo. Abre el nuevo lanzador con la misma instalación de Docker. Las dos carpetas usan el mismo volumen de escritorio.

Deja espacio libre para el primer arranque. La versión 0.5 prepara automáticamente el texto de búsqueda y los índices. Antes de sincronizar, entra con tu cuenta habitual y comprueba el recuento, las notas, las estrellas, las vistas guardadas y la Wantlist. Si aparece el alta inicial por sorpresa, detente y comprueba que Docker usa el volumen original. La conexión con Discogs debería seguir guardada.

### Volver atrás

Detén el servicio nuevo y conserva el volumen actualizado. Recupera la aplicación y la configuración anteriores. Asigna un volumen **nuevo y vacío** a `/app/data` en el servicio de Compose. Con `backup` apuntando a la carpeta guardada, ejecuta estas órdenes en orden. Detente si falla alguna.

```bash
docker compose create --build discographic
docker compose cp "$backup/data/." discographic:/app/data/
docker compose start discographic
```

Repite las comprobaciones de datos. Evita `docker compose down -v`, que elimina los volúmenes del proyecto.

## Configuración

En el **ZIP de escritorio** basta con `DISCOGRAPHIC_PORT` para cambiar el puerto local. Para **instalaciones desde el código**, copia `.env.example` a `.env` si quieres cambiar estos ajustes.

| Variable | Por defecto | Para qué sirve |
| --- | --- | --- |
| `PORT` | `3800` | Puerto publicado en Compose. El contenedor escucha en 3800. Con Node directamente, indica el puerto de escucha. |
| `HOST_IP` | `127.0.0.1` | Interfaz del equipo. Usa una dirección de tu red local solo si quieres compartir el acceso. |
| `COOKIE_SECURE` | `false` | Actívala para HTTPS. |
| `TRUST_PROXY` | Un salto con cookies seguras | Saltos de proxy de confianza delante de la aplicación. |
| `SESSION_SECRET` | Generado | Secreto para firmar las cookies. Si está vacío, la aplicación lo genera en el volumen de datos. |

Cada persona añade sus credenciales de Discogs en **Ajustes**. El servidor comparte un máximo de 55 solicitudes por minuto a la API de Discogs y respeta las pausas que indique. La búsqueda y los filtros utilizan la copia local. Abrir una ficha o portada sin guardar puede requerir internet. Para obtener precios de venta sugeridos necesitas configurar los ajustes de vendedor de Discogs.

## Desarrollo

Usa Node.js 24 y pnpm en un clon del código. Ejecuta `pnpm install --frozen-lockfile` y, a continuación, `pnpm run dev:server` y `pnpm run dev` en terminales distintas. Abre [la aplicación en desarrollo](http://localhost:5173). La API escucha en el puerto 3800 por defecto.

[Normas del proyecto](../CONTRIBUTING.md) · [Prueba con colección grande](../CONTRIBUTING.md#large-collection-check) · [Registro de cambios](../CHANGELOG.md)
