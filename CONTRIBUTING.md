# Contributing

Discographic uses GitHub as its public repository. Direct contributions are not accepted as a standing policy, but feedback, issues, and pull requests are welcome and appreciated.

## Repository history maintenance

The repository history and existing release tags were rewritten on 2026-09-30 to remove retired development tooling and internal work documents. Release version numbers and application behavior are unchanged, but commit and tag identifiers differ.

For a clone created before this cleanup, start from a fresh clone of the public repository. Preserve any uncommitted work separately, then reapply only the changes you still need. Do not merge or push branches from the old history into the cleaned repository: that would restore the removed content.

## TypeScript-only policy

- All project-owned source, tests, and supported configuration are TypeScript-only.
- Do not add new versioned `.js`, `.jsx`, `.mjs`, or `.cjs` files.
- Generated build output and dependency code are not maintained source.
- `tsconfig.json` is the strict, no-emit typecheck baseline. `tsconfig.server.json` emits the production server entry under `dist/server`.

## Normalize untrusted boundary data once

Normalize and validate data at the first untrusted boundary, then keep the internal shape stable. This rule applies to HTTP request bodies, query params, Discogs API payloads, environment variables, database rows, imported files, browser storage, and any other untrusted boundary. Do not re-normalize the same data deeper in the call stack unless a new boundary is crossed.

## Verification

- Required before review: `pnpm run typecheck`, `pnpm run test`, and `pnpm run build`.
- Full verification: `pnpm run verify`.
- Standalone upgrade check: `pnpm run test:upgrade-smoke`.
- Docker-enforced self-hosted upgrade gate: `pnpm run test:upgrade-smoke:docker`.
- Full Docker-capable upgrade-path verification: `pnpm run verify:upgrade-path`.
- `pnpm run verify` chains the tracked-file JavaScript source scan, typecheck, tests, build, and upgrade smoke in one command.
- `pnpm run verify:upgrade-path` verifies existing-installation upgrades in both the compiled runtime and Docker.
- `pnpm run verify` and `pnpm run test:upgrade-smoke` will skip the Docker half automatically when `docker` is unavailable on PATH or the Docker daemon is unreachable.
- Use `pnpm run test:upgrade-smoke:docker` when Docker verification is required; it clears the skip flag and treats Docker as mandatory, including a reachable Docker daemon.
- Set `DISCOGRAPHIC_UPGRADE_SMOKE_SKIP_DOCKER=true` only when you need to force the non-Docker path even on a machine that has Docker.
- The JavaScript scan is expected to pass once the tracked source tree is TypeScript-only; treat any reported project-owned `.js`, `.jsx`, `.mjs`, or `.cjs` file as a regression.

### Large collection check

Run the following command from a Git checkout with Node 24 and the locked dependencies installed. The same test runs as part of the full suite.

```bash
DISCOGRAPHIC_MEASURE=1 pnpm exec vitest run tests/large-collection.test.ts --reporter=verbose --silent=false
```

[The fixture](tests/fixtures/largeCollection.ts) generates 12,037 copies and 2,603 wanted releases, including duplicate pressings and short final pages. The [test](tests/large-collection.test.ts) uses a temporary SQLite directory and a loopback Express server. It simulates Discogs and exchange rates, fails on unexpected upstream requests and checks two complete syncs, filtering, sorting, deep pages, covers, export, statistics, local decisions and database integrity. It requires no account.

The optional timings include local HTTP and JSON transfer. The simulated upstream skips network latency and rate-limit waits. [Deadline and rate-limit tests](tests/discogs-deadlines.test.ts) exercise the production limiter with a controlled clock. Compare the same fixture and query order on the same host, including whether the filter cache is warm.

### Desktop release package

On a Linux x64 build host with Docker Compose, Git, tar and zip, run `pnpm run package:desktop` after verification. The command packages **committed HEAD** and writes `Discographic.zip` and `Discographic.zip.sha256` in the repository root. It builds and tags the local image `discographic-desktop:<version>`. Keep the version in the desktop Compose file and guide links in sync with `package.json`.

Test the extracted ZIP on a clean Docker installation. Confirm first-user setup on loopback, stop the app, move the folder and reopen it. The same account must still be there. For ARM64 the launcher builds from the included sources. Attach both files to the GitHub release for the exact commit used to build the ZIP.

## Documentation

- `README.md` is the canonical README. Mirror any content change in `README.es.md` within the same PR. Keep [Getting started](docs/getting-started.md) and its [Spanish version](docs/getting-started.es.md) aligned.
- README screenshots live in `docs/screenshots/` (`name.webp` in English, `name.es.webp` in Spanish).
- Keep local agent runners, credentials, raw review reports and execution plans outside the published source tree. Public documentation should describe the product, its supported workflows and architectural decisions. Git and Docker exclusions protect local work artifacts from accidental publication.

## Manual test instance

A throwaway, in-memory instance for QA. It does not keep any data.

```bash
pnpm run test:instance:start -- --host 127.0.0.1 --port 3801
```

It comes with two users: `admin-demo` / `demo12345` (admin) and `user-demo` / `demo12345`. Destroy it with:

```bash
pnpm run test:instance:stop -- --host 127.0.0.1 --port 3801
```

## Radar v1 guardrails

Radar (the Wantlist manager) is a local workspace, not a Marketplace automation layer.

- It uses release-level Marketplace stats and local decisions only.
- It does not implement seller recommendations, combined purchasing, shipping logic, listing-level availability, exact condition filtering, scheduled jobs, automatic alerts, price history, or complex scoring.
- It does not write Radar decisions, notes, or Wantlist membership back to Discogs.
- Minimum condition is stored as a future-facing preference and is informational only.
- Future Marketplace automation requires an explicit product decision before implementation.
