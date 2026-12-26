# From download to your first record

[Back to Discographic](../README.md) · [Leer en español](getting-started.es.md) · [Update an existing installation](#updating)

Have your Discogs username handy. You’ll create a sign-in for Discographic and then connect your Discogs collection. The app opens in a browser on your own computer.

## 1. Start Discographic

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it. Wait until Docker is running. On Linux, [Docker Engine with the Compose plugin](https://docs.docker.com/compose/install/) also works.
2. Download **[Discographic.zip](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** from the [official release](https://github.com/SimonBlancoE/discographic/releases/tag/v0.5.0). Choose this file in **Assets**. The two **Source code** downloads are for developers.
3. Extract the **whole folder**. On Windows, right-click the ZIP and choose **Extract All**. Keep the `app` folder next to the launchers.
4. Choose your launcher below. You only need one.

| Computer | Start here |
| --- | --- |
| Windows | Double-click **Discographic-Windows.cmd**. Use Docker Desktop in Linux container mode. |
| Mac | Open **Discographic-Mac-Linux.command**. |
| Linux | Open a terminal in the extracted folder and run `sh ./Discographic-Mac-Linux.command`. |

Leave the window open until the browser appears. The ZIP includes the app for Intel and AMD x64 computers. On Apple silicon and other ARM64 computers, Docker builds it on first use. This requires internet and may take a few minutes.

## 2. Create your local account

Choose a name and a new password. The first user is the administrator and can add more users later. Choose English or Spanish in the top corner.

<img src="screenshots/setup.webp" width="370" alt="Create first user, showing username, password and password confirmation" />

If you already had an account and see **Create first user**, stop here and check the [data volume](#updating).

## 3. Connect Discogs

1. Choose **Go to settings**. Enter your **Discogs username**.
2. Select **Get a token from Discogs**. Sign in on [discogs.com](https://www.discogs.com/settings/developers). Generate a personal token if you need one.
3. Copy the token back into the **Discogs token** field in Discographic. Choose **Save settings**.

<img src="screenshots/settings.webp" width="620" alt="Discogs account form with the link to get a token, a token field and Save settings" />

The token lets Discographic access your collection. Keep it private. Discographic stores it on your computer. Your Discogs password belongs on discogs.com.

## 4. Sync and explore

Choose **Go to the dashboard to sync** and then **Sync with Discogs**. Keep Docker running. Large collections take longer because the app downloads every page and honors Discogs’ request limits. Price and community lookups run separately.

- **Make a poster.** In **Collection**, filter for five stars, use the grid icon to open the cover wall, then select **Download** and **Download poster JPG**.
- **Find every copy.** Type `#` and the Discogs release ID in the search bar. Open one copy to see its tracklist, grades, folder and notes. Changes to ratings, grades, notes and folders sync to Discogs.
- **Prepare for a record fair.** Open **Wantlist** and update it from Discogs. Check for copies you already own. Your target prices, priorities and notes stay local.
- **Take a list with you.** Export the filtered selection to CSV or Excel, or print a catalog. Above 100 records, turn covers on if you want them and press **Print** once all pages have loaded. On small screens, look under **Actions**.

## Next time

Bookmark [http://127.0.0.1:3800](http://127.0.0.1:3800). You can close the browser without stopping Discographic. To stop it, use **Stop** on `discographic-desktop` in Docker Desktop. Open the launcher again to resume. Keep the Docker volume called `discographic-desktop_collection`. It holds your accounts, collection and cover cache.

## Troubleshooting

| What happened | What to try |
| --- | --- |
| The browser didn’t open | Check Docker is running. Wait for the launcher to show an address, then open that address in your browser. |
| A launcher is missing | Extract the whole **Discographic.zip** release asset. Check that the **app** folder is beside the launcher. |
| The operating system blocked the file | Check that the ZIP came from the official release. Use the [source installation](../README.md#for-servers-and-developers) if you prefer to build it yourself. |
| Docker reports that port 3800 is in use | First check whether Discographic is already running. For a new installation, set `DISCOGRAPHIC_PORT=3801` in a file named `.env` inside the extracted `app` folder. Reopen the launcher and use the new address. |
| The token was rejected | Check the username and token against the same Discogs account. Replacing an existing connection resets that user’s local data. Back up first. |
| The shelves are empty | Check the active account and sync status. Wait for the collection download to finish. Clear any filters. Use **Try again** if a page failed to load. |

## Updating

**Keep your existing installation method.** The ZIP uses its own Docker volume. Launching it beside an existing Git or server install will not import that data. Keep the previous version, project name, volume and any external settings, including `SESSION_SECRET` if you set it outside `.env`.

### Back up before changing versions

Wait for imports and syncs to finish. Stop the app before copying its data. Backups include credentials and should be kept private. If any step fails, stop and check the backup.

From the existing Compose folder (the Git clone or the desktop package’s `app` folder), run this block in a Mac or Linux terminal. If you have a custom Compose project name, keep using it throughout.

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

On Windows, open PowerShell in the same folder and run this block.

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

Keep the backup folder printed at the end and a copy of the old installation folder. If you use `docker run`, stop your container and copy its entire `/app/data` directory, including hidden files. Reuse its original mount and settings.

### Start the new version

- **From a Git clone**, confirm you have no uncommitted changes. In your existing checkout of the public repository, run `git fetch origin tag v0.5.0` and `git switch --detach v0.5.0`. Then run `docker compose up -d --build discographic` and `docker compose ps`. For clones from before September 30, 2026, see the [repository history note](../CONTRIBUTING.md#repository-history-maintenance).
- **From an earlier desktop ZIP**, extract the new package into its own folder. Copy your custom `app/.env` if you have one. Start the new launcher with the same Docker installation. Both folders use the same desktop volume.

Allow free space for the first startup. Version 0.5 adds search text and indexes automatically. Before starting a sync, sign in with your usual account and check the count, notes, stars, saved views and Wantlist. If the first-user screen appears unexpectedly, stop and check that Docker mounted the original volume. Your existing Discogs connection should still be there.

### Roll back

Stop the new service and keep the upgraded volume. Restore the old application and settings. Point its Compose service at a **new, empty** volume for `/app/data`. With `backup` set to the folder saved earlier, run the following commands in order. Stop on any error.

```bash
docker compose create --build discographic
docker compose cp "$backup/data/." discographic:/app/data/
docker compose start discographic
```

Repeat the data checks. Avoid `docker compose down -v`, which deletes project volumes.

## Configuration

For the **desktop ZIP**, only `DISCOGRAPHIC_PORT` is needed to change the local port. For **source installations**, copy `.env.example` to `.env` to change the following settings.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3800` | Published port in Compose. The container listens on 3800. With standalone Node this sets the listening port. |
| `HOST_IP` | `127.0.0.1` | Host interface. Use a LAN address only if you intend to share access. |
| `COOKIE_SECURE` | `false` | Set to `true` for HTTPS. |
| `TRUST_PROXY` | One hop with secure cookies | Trusted proxy hops in front of the app. |
| `SESSION_SECRET` | Generated | Cookie signing secret. When empty, the app generates it in the data volume. |

Add Discogs credentials in **Settings** for each user. The server shares a budget of 55 Discogs API requests per minute and observes requested pauses. Searches and filters use the local copy. Uncached details or artwork may need internet. Suggested sale prices require seller settings in Discogs.

## Development

Use Node.js 24 and pnpm from a source checkout. Run `pnpm install --frozen-lockfile`, then `pnpm run dev:server` and `pnpm run dev` in separate terminals. Open [the development app](http://localhost:5173). The API listens on port 3800 by default.

[Project guidelines](../CONTRIBUTING.md) · [Large collection check](../CONTRIBUTING.md#large-collection-check) · [Changelog](../CHANGELOG.en.md)
