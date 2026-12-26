import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Package only committed build inputs. Never walk the working directory for a public download.
const root = fileURLToPath(new URL('../', import.meta.url));
const stage = mkdtempSync(join(tmpdir(), 'discographic-desktop-'));
const desktop = join(stage, 'Discographic');
const app = join(desktop, 'app');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const commit = git('rev-parse', 'HEAD');
const run = (command: string, ...args: string[]) => execFileSync(command, args, { cwd: stage, stdio: 'inherit' });

function extract(tree: string, directory: string, paths: string[] = []) {
  git('archive', '--format=tar', '--output', join(stage, 'source.tar'), '--prefix=' + directory + '/', tree, ...paths);
  run('tar', '-xf', 'source.tar');
}

try {
  extract(commit + ':packaging/desktop', 'Discographic');
  extract(commit, 'Discographic/app', [
    'LICENSE', 'Dockerfile', '.dockerignore', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
    'tsconfig.json', 'tsconfig.server.json', 'vite.config.ts', 'index.html', 'src', 'server', 'shared', 'types', 'public',
  ]);
  const { version } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')) as { version: string };
  const image = 'discographic-desktop:' + version;
  const images = execFileSync('docker', ['compose', '-f', 'compose.yaml', 'config', '--images'], { cwd: app, encoding: 'utf8' });
  if (images.trim() !== image) throw new Error('Match the desktop image tag to package.json before packaging.');

  const windows = join(desktop, 'Discographic-Windows.cmd');
  writeFileSync(windows, readFileSync(windows, 'utf8').replace(/\r?\n/g, '\r\n'));
  run('docker', 'build', '--platform', 'linux/amd64', '--tag', image,
    '--label', 'org.opencontainers.image.source=https://github.com/SimonBlancoE/discographic',
    '--label', 'org.opencontainers.image.version=' + version,
    '--label', 'org.opencontainers.image.revision=' + commit, app);
  run('docker', 'image', 'save', '--output', join(app, 'discographic.tar'), image);

  const filename = 'Discographic.zip';
  const output = join(root, filename);
  // A fresh archive avoids retaining files from a previous release.
  run('zip', '-q', '-X', '-r', filename, 'Discographic');
  const hash = createHash('sha256');
  copyFileSync(join(stage, filename), output);
  for await (const chunk of createReadStream(output)) hash.update(chunk);
  writeFileSync(output + '.sha256', hash.digest('hex') + '  ' + filename + '\n');
  console.log(`Prepared ${filename} and its SHA-256 for ${commit}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
