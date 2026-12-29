import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readRelease, digest } from './manifest.mjs';
import { rehearse, verifyRoutes } from './verify-routes.mjs';
import { verifyRelease } from './retain.mjs';
import baseline from './production-baseline.json';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(root, 'dist');
const check = join(root, '.checks/manifest.json');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const save = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const run = (...args) => execFileSync(process.execPath, args, {
  cwd: root, stdio: 'inherit', env: { ...process.env, UPDATE_ASSET_VERSIONS: '0', SITE_DIST: dist },
});

export function verifySnapshot(dir, manifest, commit) {
  if (commit !== manifest.commit) throw Error('Snapshot commit mismatch');
  const actual = readRelease(dir, commit, manifest.versions);
  if (!isDeepStrictEqual(actual, manifest)) throw Error('Artifact changed after build');
  verifyRelease(dir);
}

export function seal(parent, dir, manifest, evidence) {
  mkdirSync(parent, { recursive: true });
  const dest = join(parent, manifest.commit);
  if (existsSync(dest)) {
    if (!isDeepStrictEqual(read(join(dest, 'manifest.json')), manifest)) throw Error('Conflicting snapshot for commit');
    verifySnapshot(join(dest, 'dist'), manifest, manifest.commit);
    return dest;
  }
  const stage = mkdtempSync(join(parent, '.candidate-'));
  try {
    cpSync(dir, join(stage, 'dist'), { recursive: true });
    verifySnapshot(join(stage, 'dist'), manifest, manifest.commit);
    save(join(stage, 'manifest.json'), manifest);
    save(join(stage, 'checks.json'), evidence);
    renameSync(stage, dest);
  } finally { rmSync(stage, { recursive: true, force: true }); }
  return dest;
}

function clean(commit) {
  if (git('rev-parse', 'HEAD') !== commit || git('status', '--porcelain')) {
    throw Error('Use a clean checkout of the exact commit for release checks');
  }
}

async function main([mode, id, previous]) {
  const commit = git('rev-parse', 'HEAD');
  clean(commit);
  if (mode === 'prepare') {
    mkdirSync(dirname(check), { recursive: true });
    rmSync(check, { force: true });
    run('run', 'build');
    const versions = Object.fromEntries(Object.entries(read(join(root, 'tests/asset-versions.json')))
      .map(([file, entry]) => [file, entry.version]));
    const manifest = readRelease(dist, commit, versions);
    run('run', 'check:built');
    run('scripts/check-content.mjs', process.env.SITE_BASE || baseline.commit);
    clean(commit);
    verifySnapshot(dist, manifest, commit);
    save(check, manifest);
    console.log('Built and verified', commit, digest(readFileSync(check)));
    return;
  }
  if (mode === 'certify') {
    const manifest = read(check);
    verifySnapshot(dist, manifest, commit);
    const routes = await rehearse(dist);
    run('run', 'test:browser');
    clean(commit);
    verifySnapshot(dist, manifest, commit);
    const path = seal(resolve(root, '.releases'), dist, manifest, {
      commit, routeChecks: routes.length, status: 'verified-candidate', previousCommit: baseline.commit, deployment: null,
      verifiedAt: new Date().toISOString(), manifestSHA256: digest(readFileSync(check)),
      runId: process.env.GITHUB_RUN_ID || null, bun: Bun.version,
    });
    console.log('Candidate verified. No deployment performed.', path);
    return;
  }
  if (!['verify', 'record'].includes(mode)) throw Error('Expected prepare, certify, verify or record');
  const path = join(root, '.releases', commit);
  const meta = read(join(path, 'checks.json'));
  const source = join(path, 'manifest.json');
  if (meta.commit !== commit || meta.manifestSHA256 !== digest(readFileSync(source))) throw Error('Unverified candidate');
  verifySnapshot(join(path, 'dist'), read(source), commit);
  if (mode === 'record') {
    // Receipt from a separately approved manual deployment. Never call a deploy API.
    if (![id, previous].every(value => /^[\w-]+$/.test(value || '')) || id === previous) {
      throw Error('Supply the actual deployment ID and previous deployment ID');
    }
    const domains = {};
    for (const origin of ['https://hogrush.cc', 'https://hogrush.pages.dev']) {
      domains[origin] = await verifyRoutes(join(path, 'dist'), origin);
    }
    save(join(path, 'deployment-' + id + '.json'), {
      domains,
      commit, manifestSHA256: meta.manifestSHA256, deployment: id, previousDeployment: previous,
      recordedAt: new Date().toISOString(),
    });
  }
  console.log('Verified snapshot', join(path, 'dist'));
}

if (import.meta.main) await main(process.argv.slice(2));
