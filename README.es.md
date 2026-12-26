<div align="center">

# <img src="public/favicon.svg" width="36" alt="" /> Discographic

**Puede que tu próximo disco favorito ya esté en tu estantería.**

Explora tu colección de Discogs por portadas, encuentra la edición exacta que tienes y elige qué poner esta noche. Todo en tu ordenador.

**[Descargar Discographic.zip](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** · [Guía de inicio](docs/getting-started.es.md) · [Read in English](README.md)

Windows, macOS y Linux · Necesitas [Docker](https://docs.docker.com/get-started/get-docker/)

[**Ya está aquí la 0.5**](https://github.com/SimonBlancoE/discographic/releases/tag/v0.5.0) · Pon estrellas bajo cada portada y convierte tus discos de cinco estrellas en un póster.

<img src="docs/screenshots/collection.es.webp" alt="Portadas, estado y valoraciones en una colección de 12.037 discos" width="920" />

</div>

## Inicio rápido

¿Ya usas Discographic? [Actualiza tu instalación](#actualizar) para conservar los datos.

1. **Abre [Docker Desktop](https://www.docker.com/products/docker-desktop/)** y espera a que termine de arrancar. En Linux también puedes usar Docker Engine con Compose.
2. **[Descarga el ZIP](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** y descomprime la carpeta completa. Abre el lanzador de tu ordenador.

   | Ordenador | Qué abrir |
   | --- | --- |
   | Windows | Haz doble clic en `Discographic-Windows.cmd` |
   | Mac | Abre `Discographic-Mac-Linux.command` |
   | Linux | Ejecuta `sh ./Discographic-Mac-Linux.command` en la carpeta descomprimida |

3. **Conecta tu colección.** En el navegador, crea una cuenta local. En **Ajustes**, escribe tu usuario de Discogs y pega tu [token personal](https://www.discogs.com/settings/developers). Guarda y pulsa **Sincronizar con Discogs** en el Dashboard.

Guarda [Discographic en este ordenador](http://127.0.0.1:3800) en favoritos. En los Mac con chip de Apple y otros equipos ARM64, el primer arranque tarda unos minutos y necesita internet.

[Seguir la guía con imágenes](docs/getting-started.es.md) · [Resolver problemas de arranque](docs/getting-started.es.md#problemas-de-arranque)

## ¿Qué ponemos esta noche?

- **¿Recuerdas el sello pero se te escapa el título?** Combina artista, título, sello y número de catálogo en una misma búsqueda, incluso sin tildes. Escribe `#` seguido del ID de la edición en Discogs para ver todas tus copias.
- **Antes de comprar otra copia**, comprueba en la Wantlist si ya la tienes. Guarda tus prioridades, un precio objetivo y notas privadas.
- **Redescubre un favorito.** Pulsa una década o una valoración en el Dashboard, o deja que Discographic te proponga un disco al azar.
- **Llévate tu colección.** Guarda un mosaico de portadas en JPG, imprime un catálogo filtrado o expórtalo a Excel o CSV.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/dashboard.es.webp" alt="Valor de la colección, estrellas y resumen de la Wantlist" /><br /><strong>Tu colección de un vistazo.</strong> Sigue su evolución, su valor y tus valoraciones.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/release.es.webp" alt="Ficha de una edición con temas, datos de la comunidad y detalles de la copia" /><br /><strong>Cada copia tiene su historia.</strong> Conserva el estado, la carpeta y tus notas.</td>
  </tr>
</table>

[Ver en móvil](docs/screenshots/mobile.es.webp) · [Ver rareza y demanda](docs/screenshots/insights.es.webp) · [Todos los cambios](CHANGELOG.md)

**¿Qué se queda en casa?** La colección se guarda en tu equipo. Los cambios de estrellas, notas, estado y carpeta se envían a Discogs. Las decisiones de compra de la Wantlist se quedan en Discographic. Cada persona tiene su propia cuenta.

## Actualizar

[Hacer una copia, actualizar y volver atrás](docs/getting-started.es.md#actualizar). Conserva tu volumen de datos. El ZIP de escritorio está pensado para instalaciones nuevas y utiliza su propio almacenamiento.

## Para servidores y desarrollo

Si prefieres Docker Compose, ejecuta estas órdenes para una instalación nueva y abre [Discographic](http://127.0.0.1:3800).

```bash
git clone --branch v0.5.0 https://github.com/SimonBlancoE/discographic.git
cd discographic
docker compose up -d --build
```

[Puertos y configuración](docs/getting-started.es.md#configuración) · [Desarrollo con Node.js](docs/getting-started.es.md#desarrollo) · [Contribuciones y pruebas](CONTRIBUTING.md) · [Licencia MIT](LICENSE)

Las capturas usan una colección ficticia. Discographic es un proyecto independiente.
