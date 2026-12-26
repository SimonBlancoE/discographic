<div align="center">

# <img src="public/favicon.svg" width="36" alt="" /> Discographic

**Your next favorite record might already be on your shelf.**

Browse your Discogs collection by cover, find the exact pressing you own and pick tonight’s record. It all runs on your computer.

**[Download Discographic.zip](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** · [First-time setup](docs/getting-started.md) · [Leer en español](README.es.md)

Windows, macOS and Linux · Requires [Docker](https://docs.docker.com/get-started/get-docker/)

[**New in 0.5**](https://github.com/SimonBlancoE/discographic/releases/tag/v0.5.0) · Rate records right under the covers. Turn your five-star picks into a poster.

<img src="docs/screenshots/collection.webp" alt="Discographic showing album covers, condition labels and star ratings across a collection of 12,037 records" width="920" />

</div>

## Quick start

Already running Discographic? [Update your existing installation](#updating) to keep your data.

1. **Open [Docker Desktop](https://www.docker.com/products/docker-desktop/)** and wait for it to start. On Linux, Docker Engine with Compose also works.
2. **[Download the ZIP](https://github.com/SimonBlancoE/discographic/releases/download/v0.5.0/Discographic.zip)** and extract the whole folder. Open the launcher for your computer.

   | Computer | What to open |
   | --- | --- |
   | Windows | Double-click `Discographic-Windows.cmd` |
   | Mac | Open `Discographic-Mac-Linux.command` |
   | Linux | Run `sh ./Discographic-Mac-Linux.command` in the extracted folder |

3. **Connect your collection.** In the browser, create a local account. In **Settings**, enter your Discogs username and [personal token](https://www.discogs.com/settings/developers). Save, then select **Sync with Discogs** on the dashboard.

Bookmark [Discographic on this computer](http://127.0.0.1:3800). On Apple silicon and other ARM64 computers, the first start takes a few minutes and needs internet.

[Follow the illustrated guide](docs/getting-started.md) · [Get help starting the app](docs/getting-started.md#troubleshooting)

## What will you play tonight?

- **Remember the label but not the title?** Mix artist, title, label and catalog number in one search. Accents are optional. Type `#` followed by a Discogs release ID to find every copy.
- **Before you buy another copy**, check your Wantlist for matches on your shelves. Set priorities, a target price and private notes.
- **Find a forgotten favorite.** Open a decade or star rating from the dashboard, or let Discographic suggest a random record.
- **Make it yours.** Save a wall of covers as a JPG, print a filtered catalog or export it to Excel or CSV.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/dashboard.webp" alt="Collection value, personal ratings and Wantlist totals" /><br /><strong>Your collection at a glance.</strong> Follow its growth, value and ratings.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/release.webp" alt="A pressing with tracklist, community figures and copy details" /><br /><strong>Each copy has a story.</strong> Keep track of its condition, folder and notes.</td>
  </tr>
</table>

[See the mobile view](docs/screenshots/mobile.webp) · [See rarity and demand](docs/screenshots/insights.webp) · [All changes](CHANGELOG.en.md)

**What stays private?** Your collection is stored locally. Edits to ratings, notes, condition and folders are sent to Discogs. Wantlist buying decisions stay in Discographic. Each user has a separate account.

## Updating

[Back up, update and roll back](docs/getting-started.md#updating). Use your existing data volume. The desktop ZIP is for new installations and uses its own storage.

## For servers and developers

Prefer Docker Compose? For a new installation, run the following commands and open [Discographic](http://127.0.0.1:3800).

```bash
git clone --branch v0.5.0 https://github.com/SimonBlancoE/discographic.git
cd discographic
docker compose up -d --build
```

[Ports and configuration](docs/getting-started.md#configuration) · [Development with Node.js](docs/getting-started.md#development) · [Contributing and tests](CONTRIBUTING.md) · [MIT license](LICENSE)

Screenshots use a fictional collection. Discographic is an independent project.
