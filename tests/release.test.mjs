// scripts/release.mjs on a small repository whose remote is a folder of this disk. GitHub's `gh` is a stand-in that writes
// down what it is told, or refuses. Nothing here reaches a network or a real repository.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';

const SCRIPT = fileURLToPath(new URL('../scripts/release.mjs', import.meta.url));
const PLUGINS = ['darkraise-ui', 'darkraise-win32ui'];
const WINDOWS = process.platform === 'win32';
const base = mkdtempSync(join(tmpdir(), 'release-test-'));
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

// `gh release …` is node running the file named release that stands in the repository's folder.
const bin = join(base, 'bin');
mkdirSync(bin);
if (WINDOWS) copyFileSync(process.execPath, join(bin, 'gh.exe'));
else symlinkSync(process.execPath, join(bin, 'gh'));
const GH = `const fs = require('fs'), log = process.env.GH_LOG, args = process.argv.slice(2);
const told = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\\n').filter(Boolean).map(one => JSON.parse(one)) : [];
if (args[0] === 'list') console.log(told.map(one => one[1]).join('\\n'));
else if (process.env.GH_FAILS) { console.error('gh: refused'); process.exit(1); }
else fs.appendFileSync(log, JSON.stringify(args) + '\\n');
`;
writeFileSync(join(base, 'gitconfig'), '[user]\n\tname = Dev\n\temail = dev@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n');
const env = { ...process.env, GIT_CONFIG_GLOBAL: join(base, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1', GH_TOKEN: '', PATH: `${bin}${delimiter}${process.env.PATH}` };

let count = 0;
function world() {
  const dir = join(base, `w${count += 1}`), repo = join(dir, 'repo'), log = join(dir, 'gh.log');
  mkdirSync(repo, { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (path, text) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); };
  /** A commit with one new file, in the plugin unless it says where, and pushed as a merge would be. */
  const commit = (message, path = `plugins/darkraise-ui/${count += 1}`) => { write(path, message); git('add', '-A'); git('commit', '-qm', message); git('push', '-q', 'origin', 'HEAD:main'); return git('rev-parse', 'HEAD'); };
  git('init', '-q', '--bare', '../remote.git');
  git('init', '-q');
  git('remote', 'add', 'origin', '../remote.git');
  write('.gitignore', '/release\n');
  write('release', GH);
  write('scripts/release.mjs', readFileSync(SCRIPT, 'utf8'));
  for (const name of PLUGINS) for (const one of ['.claude-plugin', '.codex-plugin']) write(`plugins/${name}/${one}/plugin.json`, `{\n  "name": "${name}",\n  "version": "1.0.0"\n}\n`);
  commit('feat: two plugins');
  /** One run, as CI's job makes it: on the newest commit unless it names the one that was checked. */
  const release = (more = {}, checked = git('rev-parse', 'HEAD'), args = []) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/release.mjs', ...PLUGINS, '--checked', checked, ...args], { cwd: repo, env: { ...env, GH_LOG: log, ...more }, encoding: 'utf8', timeout: 60_000 });
    return { status, out: stdout.trim(), said: stderr };
  };
  const remote = () => {
    git('fetch', '-q', '--prune', 'origin');
    const versions = PLUGINS.map(name => ['.claude-plugin', '.codex-plugin'].map(one => JSON.parse(git('show', `origin/main:plugins/${name}/${one}/plugin.json`)).version).join());
    return { main: git('log', '-1', '--format=%s', 'origin/main'), tags: git('ls-remote', '--tags', '--refs', 'origin').split('\n').map(one => one.split('/').pop()), versions };
  };
  /** The pages that gh was told to make. */
  const told = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map(one => JSON.parse(one)) : []);
  const again = () => { git('fetch', '-q', 'origin'); git('reset', '-q', '--hard', 'origin/main'); };
  return { repo, git, write, commit, release, remote, told, again };
}

const FIRST = ['darkraise-ui-v1.0.0', 'darkraise-win32ui-v1.0.0'];

test('release: the first one of each plugin goes out as the version in its manifest, in one run and without a commit', () => {
  const w = world();
  const { status, out, said } = w.release();
  assert.deepEqual([status, out], [0, 'released darkraise-ui 1.0.0\npublished darkraise-ui 1.0.0\nreleased darkraise-win32ui 1.0.0\npublished darkraise-win32ui 1.0.0'], said);
  assert.deepEqual(w.remote(), { main: 'feat: two plugins', tags: FIRST, versions: ['1.0.0,1.0.0', '1.0.0,1.0.0'] });
  assert.deepEqual(w.told().map(([command, tag, , , title, , notes]) => [command, tag, title, notes]), [
    ['create', FIRST[0], 'darkraise-ui 1.0.0', 'The first release of darkraise-ui.'],
    ['create', FIRST[1], 'darkraise-win32ui 1.0.0', 'The first release of darkraise-win32ui.'],
  ]);
});

test('release: a change of the lists or of a page releases nothing', () => {
  const w = world();
  w.release();
  w.commit('feat: a new entry', '.claude-plugin/marketplace.json');
  assert.equal(w.release().out, 'no commit since darkraise-ui-v1.0.0 changes darkraise-ui: nothing to release\nno commit since darkraise-win32ui-v1.0.0 changes darkraise-win32ui: nothing to release');
  assert.deepEqual([w.remote().tags, w.told().length], [FIRST, 2]);
});

test("release: the commits' words choose the version, and only the plugin they changed goes out", () => {
  const w = world();
  w.release();
  for (const [messages, version] of [
    [['fix(darkraise-ui): a thing'], '1.0.1'],
    [['fix: a thing', 'feat: a second thing', 'docs: a third'], '1.1.0'],
    [['feat: a thing', 'fix!: another way'], '2.0.0'],
    [['fix: a thing\n\nBREAKING CHANGE: the file has a new name.'], '3.0.0'],
  ]) {
    for (const message of messages) w.commit(message);
    assert.match(w.release().out, new RegExp(`^released darkraise-ui ${version.replaceAll('.', '\\.')}$`, 'm'), messages.join());
    const { main, tags, versions } = w.remote();
    assert.deepEqual([main, tags.includes(`darkraise-ui-v${version}`), versions], [`chore(darkraise-ui): release ${version}`, true, [`${version},${version}`, '1.0.0,1.0.0']]);
  }
});

test('release: two plugins that changed go out in one run, since the push of a release starts no other', () => {
  const w = world();
  w.release();
  w.commit('fix: a thing');
  w.commit('feat: another', 'plugins/darkraise-win32ui/new');
  assert.equal(w.release().status, 0);
  assert.deepEqual([w.remote().main, w.remote().versions], ['chore(darkraise-win32ui): release 1.1.0', ['1.0.1,1.0.1', '1.1.0,1.1.0']]);
  assert.match(w.told().at(-1).at(-1), /^### Added\n\n- Another \([0-9a-f]+\)$/);
});

test('release: a commit that main has moved on from is not released, whether before the release or during it', () => {
  const w = world();
  w.release();
  const older = w.commit('fix: a thing');
  const newer = w.commit('fix: a second thing');
  assert.equal(w.release({}, older).out, `main has moved on from ${older.slice(0, 7)}: the run of its newest commit releases it`);
  // Somebody pushes after this run has looked.
  w.git('push', '-q', 'origin', `${w.git('commit-tree', '-p', newer, '-m', 'fix: a third thing', `${newer}^{tree}`)}:refs/heads/main`);
  const { status, out } = w.release();
  assert.deepEqual([status, out], [0, `main has moved on from ${newer.slice(0, 7)}: the run of its newest commit releases it`]);
  assert.deepEqual([w.remote().main, w.remote().tags], ['fix: a third thing', FIRST]);
});

test('release: a page that GitHub refused fails the run after the push went through, and the next run makes it', () => {
  const w = world();
  w.release();
  w.commit('fix: a thing');
  assert.notEqual(w.release({ GH_FAILS: '1' }).status, 0);
  assert.deepEqual([w.remote().tags.includes('darkraise-ui-v1.0.1'), w.told().length], [true, 2]);
  w.again();
  assert.match(w.release().out, /^published darkraise-ui 1\.0\.1$/m);
});

test('release: a run that ended after its first plugin is run again on the same commit, and does the rest', () => {
  const w = world();
  w.release();
  w.commit('fix: a thing');
  const checked = w.commit('fix: another', 'plugins/darkraise-win32ui/new');
  assert.notEqual(w.release({ GH_FAILS: '1' }).status, 0);
  assert.deepEqual([w.remote().main, w.remote().versions], ['chore(darkraise-ui): release 1.0.1', ['1.0.1,1.0.1', '1.0.0,1.0.0']]);
  w.again();
  assert.match(w.release({}, checked).out, /^published darkraise-ui 1\.0\.1\nreleased darkraise-win32ui 1\.0\.1\npublished darkraise-win32ui 1\.0\.1$/m);
  assert.deepEqual([w.remote().versions, w.told().length], [['1.0.1,1.0.1', '1.0.1,1.0.1'], 4]);
});

test('release: --dry-run says what would go out and changes nothing', () => {
  const w = world();
  w.release();
  w.commit('feat: a thing');
  const before = [w.git('ls-remote', 'origin'), w.git('rev-parse', 'HEAD'), w.told().length];
  assert.match(w.release({}, undefined, ['--dry-run']).out, /^would release darkraise-ui 1\.1\.0\n### Added\n\n- A thing \([0-9a-f]+\)$/m);
  assert.deepEqual([w.git('ls-remote', 'origin'), w.git('rev-parse', 'HEAD'), w.told().length], before);
});
