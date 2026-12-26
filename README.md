<div align="center">

# Discographic

**Your Discogs collection, finally at home.**

Browse by cover, find your highest-rated records and see the details of every copy. Discographic runs on your own computer or server.

[![Latest release](https://img.shields.io/github/v/release/SimonBlancoE/discographic?color=d1a45a&label=release)](https://github.com/SimonBlancoE/discographic/releases)
[![MIT License](https://img.shields.io/badge/license-MIT-57534e.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/docker-ready-57534e.svg?logo=docker&logoColor=white)](#quick-start)

[Leer en español](./README.es.md)

<br />

<img src="docs/screenshots/dashboard.webp" alt="Discographic dashboard with recent covers, personal ratings and Wantlist" width="900" />

</div>

<br />

## Why Discographic

- **Find a pressing.** Combine words from the artist, title, label or catalog number in any order, even without accents. Type `#` followed by a Discogs release ID to see all your copies.
- **Know what you have.** How much it's worth, which records collectors are hunting for, and the condition of every copy.
- **Your data stays with you.** It runs on your own computer or server and keeps a local copy of your collection. Stars, folder, condition and copy notes sync back to Discogs. Wantlist buying decisions stay in Discographic.

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/collection.webp" alt="Cover grid sorted by date added, with ratings below each cover" width="100%" />
      <p><strong>Browse by cover</strong><br />Switch between the cover grid and table. Filter by artist, genre, style, decade, format, label, folder, condition or stars. Jump to a page of 20, 50 or 100 copies. Return from a record to the same spot.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/release.webp" alt="Release page with community stats and your copy's details" width="100%" />
      <p><strong>Every copy, in depth</strong><br />Read tracklists and community stats. Edit the media and sleeve grades, folder and notes. You can also set or clear stars from the list. See every other pressing of the album and which ones you already own.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/insights.webp" alt="Rarity and demand rankings" width="100%" />
      <p><strong>Rarity &amp; demand</strong><br />Discover your most wanted, most coveted and rarest records, based on how many Discogs collectors own and want them.</p>
    </td>
    <td width="50%" valign="top" align="center">
      <img src="docs/screenshots/mobile.webp" alt="Discographic on a phone" width="45%" />
      <p align="left"><strong>At home on your phone</strong><br />On a phone, open Actions to import, export, print or switch currency. The interface is available in English and Spanish.</p>
    </td>
  </tr>
</table>

### Everything else

| | |
|---|---|
| 💰 **Collection value** | Discogs' own estimate (min / median / max), tracked over time, plus marketplace prices per record. |
| 🏷️ **Suggested prices** | What Discogs suggests asking for each condition, with your copy's grade highlighted (needs Discogs seller settings). |
| 📊 **Stats** | Track growth and average rating. Select a bar, an artist or a star group to open the matching records, including unrated copies. |
| 🖼️ **Cover wall** | Save a JPG poster of all results with vinyl placeholders for missing artwork, or a seamless cover mosaic up to 7200 px. You can cancel the download. |
| 🖨️ **Print catalog** | Print all results in the chosen order. Above 100 copies, opt into artwork if needed and press Print once the catalog is ready. |
| 📥 **Import / export** | Excel and CSV. Edit ratings and notes in a spreadsheet and import them back. |
| 🎯 **Wantlist manager** | Search by artist, title, note or #ID. Sort by priority or target price and open copies you own. Choose Show all to include hidden and resolved entries. |
| 🎲 **Pick for tonight** | Let the app choose a random record, and unlock achievements as your collection grows. |
| 👥 **Multi-user** | Each person connects their own Discogs account and sees only their collection. |

## Quick start

You need [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/SimonBlancoE/discographic.git
cd discographic
docker compose up -d
```

Open **http://localhost:3800** and follow these steps.

1. **Create your account.** The first user becomes the admin.
2. **Connect Discogs.** In *Settings*, enter your Discogs username and a personal token ([get one here](https://www.discogs.com/settings/developers) → *Generate new token*).
3. **Sync.** Press *Sync with Discogs* and follow the progress on the dashboard.

### Updating

For Docker Compose installations, keep the same directory, project name and volume. Wait for any imports and syncs to finish. Keep the previous version and any external settings, including `SESSION_SECRET` if you set it outside `.env`.

1. **Back up the stopped app.** Run this entire block from the Git clone. The private directory printed at the end contains the revision, any `.env` file and all of `/app/data`, including stored credentials. If any step fails, stop and check the backup before upgrading.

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

2. **Switch to the chosen revision** and check that it still uses the original volume. Allow free space for the SQLite migration. On first startup, version 0.5 automatically prepares the searchable text and sort indexes. You can use the existing collection and Discogs connection immediately.

   ```bash
   docker compose up -d --build discographic
   docker compose ps
   ```

3. **Check the data before syncing.** Sign in with your usual account. Check the record count, a copy with notes and a rating, saved views and the Wantlist. If the first-user setup appears on an installation that already had users, stop the app and check the volume. Changing the username or token on an existing Discogs connection resets that account’s local data.

**To roll back**, stop the service, keep the upgraded volume and restore the previous revision and configuration. Point Compose at a new, empty volume for `/app/data`. With `backup` set to the saved directory, run `docker compose create --build discographic`, `docker compose cp "$backup/data/." discographic:/app/data/` and `docker compose start discographic`. Repeat the checks above. Avoid `docker compose down -v`, which removes the project’s volumes.

## Configuration

Optional. Copy `.env.example` to `.env` to change any of these:

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3800` | Docker Compose host port; the container listens on `3800`. When running the server directly, this sets its listening port. |
| `HOST_IP` | `127.0.0.1` | Interface Docker binds to. Use your LAN IP to reach it from other devices. |
| `COOKIE_SECURE` | `false` | Set to `true` when serving over HTTPS. |
| `TRUST_PROXY` | `1` when `COOKIE_SECURE=true` | Proxy hops to trust, e.g. behind Cloudflare Tunnel or a reverse proxy. |
| `SESSION_SECRET` | *(generated)* | Cookie signing secret. If empty, a random one is created and kept in the data volume. |

Discogs credentials are never set here: each user adds their own inside the app.

## FAQ

**Is my Discogs token safe?** It's stored on your server and only used by the server to talk to Discogs. The browser only ever sees a short preview of it.

**Why does syncing take time?** Discographic fetches every page to check for additions and removals. The server shares a budget of 55 Discogs API requests per minute and observes pauses requested by Discogs. Price and community updates run separately. Search and filters use your local data. Opening uncached details or artwork may need a connection.

**Can I run it without Docker?** Yes. See *Development* below. You'll need Node.js 24 and pnpm.

## Development

The screenshots use a fictional collection. See the [changelog](CHANGELOG.en.md) and [repeatable check with 12,037 copies](CONTRIBUTING.md#large-collection-check).

```bash
pnpm install
pnpm run dev:server   # API on http://localhost:3800
pnpm run dev          # app on http://localhost:5173
```

Built with React 19, React Router 7, Tailwind CSS 4, Vite 8, Express 5, SQLite (better-sqlite3), Recharts and Sharp, all in TypeScript.
Before opening a pull request, read [CONTRIBUTING.md](./CONTRIBUTING.md) for the project guidelines and the verification commands.

## License

[MIT](LICENSE)
