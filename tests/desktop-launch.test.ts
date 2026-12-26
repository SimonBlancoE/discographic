import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const folder = 'packaging/desktop';
const file = (name: string) => readFileSync(join(folder, name), 'utf8');

it('ships the current version on loopback with persistent data, independent of the extraction folder', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  const compose = file('app/compose.yaml');
  expect(compose).toContain('image: discographic-desktop:' + version);
  expect(compose).toContain('127.0.0.1:${DISCOGRAPHIC_PORT:-3800}:3800');
  expect(compose).toContain('collection:/app/data');
  expect(file('START HERE.txt')).toContain('/blob/v' + version + '/');
  for (const script of ['Discographic-Windows.cmd', 'Discographic-Mac-Linux.command']) {
    expect(file(script)).toContain('-p discographic-desktop -f compose.yaml');
    expect(file(script)).toContain('up --detach --no-build --wait');
    expect(file(script)).not.toMatch(/\b(?:down|prune|rm)\b/);
  }
});

// Check the launcher without access to the host Docker engine or desktop.
it.skipIf(process.platform === 'win32')('loads once on x64, builds on ARM, and opens a browser only after a healthy start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'discographic launch '));
  try {
    cpSync(folder, dir, { recursive: true });
    writeFileSync(join(dir, 'app/Dockerfile'), '');
    const fake = (name: string, body: string) => writeFileSync(join(dir, name), '#!/bin/sh\n' + body, { mode: 0o700 });
    fake('docker', `echo "$*" >> "$LOG"
case "$*" in
  version*) echo "$PLATFORM" ;;
  "image inspect"*) echo "$CACHED" ;;
  *"config --images") echo discographic-desktop:fixture ;;
  *"up --detach"*) exit "$RESULT" ;;
  *"port discographic 3800") echo 127.0.0.1:4567 ;;
esac`);
    fake('uname', 'echo Darwin');
    fake('open', 'echo "open $*" >> "$LOG"');
    function launch(platform: string, cached = '', result = 0) {
      const log = join(dir, 'calls');
      writeFileSync(log, '');
      const child = spawnSync('sh', [join(dir, 'Discographic-Mac-Linux.command')], {
        env: { PATH: dir + ':/usr/bin:/bin', LOG: log, PLATFORM: platform, CACHED: cached, RESULT: String(result) },
      });
      expect(child.status).toBe(result);
      return readFileSync(log, 'utf8');
    }
    const first = launch('linux/amd64');
    expect(first).toContain('load --input discographic.tar');
    expect(first).toContain('open http://127.0.0.1:4567');
    expect(launch('linux/amd64', 'linux/amd64')).not.toMatch(/load --input|yaml build/);
    expect(launch('linux/arm64')).toContain('yaml build');
    expect(launch('linux/amd64', '', 1)).not.toContain('open http');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
