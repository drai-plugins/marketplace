// scripts/check.mjs on copies of this repository, each with one fault: a check that never turns red shows nothing.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const base = mkdtempSync(join(tmpdir(), 'check-test-'));
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
writeFileSync(join(base, 'gitconfig'), '[user]\n\tname = Dev\n\temail = dev@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n');
const env = { ...process.env, GIT_CONFIG_GLOBAL: join(base, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };

let count = 0;
function copy() {
  const repo = join(base, `c${count += 1}`);
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  mkdirSync(repo);
  for (const one of ['.claude-plugin', '.agents', 'plugins', 'scripts', 'docs', 'README.md', 'CONTRIBUTING.md', 'LICENSE']) if (existsSync(join(ROOT, one))) cpSync(join(ROOT, one), join(repo, one), { recursive: true });
  git('init', '-q');
  const change = (path, from, to) => {
    const text = readFileSync(join(repo, path), 'utf8');
    assert.ok(text.includes(from), `${path} has no ${from}`);
    writeFileSync(join(repo, path), text.replace(from, to));
  };
  const check = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/check.mjs', ...args], { cwd: repo, env, encoding: 'utf8', timeout: 60_000 });
    return { status, said: stdout + stderr };
  };
  const write = (path, text) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); };
  return { repo, git, change, write, check };
}
const CLAUDE = '.claude-plugin/marketplace.json', CODEX = '.agents/plugins/marketplace.json';

test('check: the repository as it stands is whole', () => {
  const { status, said } = copy().check('lists', 'pages', 'messages');
  assert.equal(status, 0, said);
});

for (const [what, path, from, to, words] of [
  ['a list with another name', CODEX, '"name": "drai-plugins"', '"name": "drai"', /the list for Codex is called drai/],
  ['a plugin that one list alone has', CODEX, '"name": "dagents"', '"name": "dagent"', /not the same plugins in the same order/],
  ['a list that points to main in one app', CODEX, '"ref": "stable"', '"ref": "main"', /dforge: the lists name two places/],
  ['no branch at all', CLAUDE, ',\n        "ref": "stable"', '', /dforge: lies at .* not .*"ref":"stable"/],
  ['a wrong address', CLAUDE, 'drai-plugins/dagents.git', 'drai-plugins/dagent.git', /dagents: lies at /],
  ['a kind of source that installs an empty plugin', CLAUDE, '"source": "git-subdir"', '"source": "url"', /dforge: lies at /],
  ['a folder that is not there', CLAUDE, './plugins/darkraise-ui', './plugins/darkraise-uix', /darkraise-ui: lies in plugins\/darkraise-uix/],
  ['a description that only the list has', CLAUDE, 'Teaches coding agents to write darkraise-ui', 'Writes darkraise-ui', /darkraise-ui: the list and both manifests have not the same description/],
  ['two versions of one plugin', 'plugins/darkraise-ui/.codex-plugin/plugin.json', '"version": "', '"version": "9', /darkraise-ui: not one version/],
  ['a manifest with an old address', 'plugins/darkraise-win32ui/.claude-plugin/plugin.json', 'github.com/drai-plugins/marketplace"', 'github.com/example/plugins"', /darkraise-win32ui: homepage or repository/],
  ['a plugin that README.md does not name', 'README.md', '| [dagents]', '| [agents]', /the table in README\.md/],
]) test(`check: finds ${what}`, () => {
  const one = copy();
  one.change(path, from, to);
  const { status, said } = one.check('lists');
  assert.deepEqual([status, words.test(said)], [1, true], said);
});

test('check: finds a plugin folder that no list names', () => {
  const one = copy();
  one.write('plugins/forgotten/README.md', '# Forgotten\n');
  assert.match(one.check('lists').said, /plugins\/forgotten stands in no list/);
});

test('check: finds a dead link, a dead anchor, a picture that is not there or has no words, and an install line for nothing', () => {
  const one = copy();
  one.write('page.md', ['[a](gone.md)', '[b](README.md#gone)', '[c](README.md#install)', '![d](LICENSE)', '![](LICENSE)', '<picture><source srcset="gone-dark.png"><img src="gone.png" alt="e"></picture>', '[f](https://github.com/drai-plugins/dforg)', '```', '/plugin install dforg@drai-plugins', 'codex plugin add dforge@drai', '[g](in-code.md)', '```', '`[h](in-code.md)`'].join('\n'));
  const { status, said } = one.check('pages');
  assert.equal(status, 1);
  assert.deepEqual(said.split('\n').filter(line => line.startsWith('  page.md')).map(line => line.slice(11)).sort(), [
    '"plugin add dforge@drai" names no plugin that can be had here',
    '"plugin install dforg@drai-plugins" names no plugin that can be had here',
    'README.md has no heading #gone',
    'gone-dark.png is not there',
    'gone.md is not there',
    'gone.png is not there',
    'https://github.com/drai-plugins/dforg is no repository of ours',
    'the picture LICENSE has no words (alt) for whoever does not see it',
  ].sort());
});

test('check: finds a commit message without a type, one that is too long, and AI attribution, and reads only what it is asked for', () => {
  const one = copy();
  one.git('add', '-A');
  const commit = (...args) => { one.git('commit', '-q', '--allow-empty', ...args); return one.git('rev-parse', 'HEAD'); };
  commit('-m', 'feat(lists): a thing (#12)');
  assert.equal(one.check('messages').status, 0);
  commit('-m', 'A thing');
  commit('-m', `fix: ${'x'.repeat(68)}`);
  commit('-m', 'fix: one', '-m', 'Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>');
  commit('-m', 'fix: two', '-m', 'Claude-Session: https://claude.ai/code/x');
  commit('-m', 'fix: three', '-m', 'Generated with Claude Code');
  const last = commit('-m', 'fix: four', '--author', 'Claude <noreply@anthropic.com>');
  commit('-m', 'fix: five', '-m', 'Co-Authored-By: Claudia Example <claudia@example.com>');
  const { status, said } = one.check('messages');
  const found = [/"A thing" begins with no type/, /has a subject of 73 characters/, /"fix: one" names an AI as co-author/, /"fix: two" links a session/, /"fix: three" says that an AI wrote it/, /"fix: four" has an AI as author/];
  assert.deepEqual([status, found.filter(form => !form.test(said)), said.match(/^ {2}\w/gm).length], [1, [], 6], said);
  assert.equal(one.check('messages', '--since', last).status, 0);
  assert.equal(one.check('messages', '--since', '0'.repeat(40)).status, 1);
});

const isThere = program => spawnSync(process.platform === 'win32' ? 'where' : 'which', [program], { timeout: 10_000, stdio: 'ignore' }).status === 0;
test('check: installs in both apps, and finds a plugin without its branch and a folder without a skill', { skip: ![process.env.CLAUDE || 'claude', process.env.CODEX || 'codex'].every(isThere) && 'needs claude and codex' }, () => {
  const one = copy();
  const from = join(base, 'repositories');
  /** A repository as GitHub would have it: the plugin on the branch, with a skill or without. */
  const make = (name, branch, hasSkill) => {
    const repo = join(from, `${name}.git`), folder = join(repo, 'plugins', name);
    for (const dir of ['.claude-plugin', '.codex-plugin']) { mkdirSync(join(folder, dir), { recursive: true }); writeFileSync(join(folder, dir, 'plugin.json'), JSON.stringify({ name, version: '1.2.3', description: 'A toy.' })); }
    if (hasSkill) { mkdirSync(join(folder, 'skills/toy'), { recursive: true }); writeFileSync(join(folder, 'skills/toy/SKILL.md'), '---\nname: toy\ndescription: A toy.\n---\n\n# Toy\n'); }
    rmSync(join(repo, '.git'), { recursive: true, force: true });
    for (const args of [['init', '-q', '-b', branch], ['add', '-A'], ['commit', '-qm', 'feat: toy']]) execFileSync('git', args, { cwd: repo, env, timeout: 30_000 });
  };
  make('dforge', 'stable', true);
  make('dagents', 'stable', true);
  const whole = one.check('installs', '--from', from);
  assert.deepEqual([whole.status, /8 of 8 installed: dagents 1\.2\.3, .*dforge 1\.2\.3/.test(whole.said)], [0, true], whole.said);
  rmSync(from, { recursive: true, force: true });
  make('dforge', 'main', true);
  make('dagents', 'stable', false);
  const { status, said } = one.check('installs', '--from', from);
  assert.deepEqual([status, said.match(/^ {2}\w[\w ]*: (?:plugin \w+ dforge@drai-plugins|dagents installed, but no)/gm)?.length, /4 of 8 installed/.test(said)], [1, 4, true], said);
});

test('check: refuses a part that it does not know', () => {
  const { status, said } = copy().check('list');
  assert.deepEqual([status, /no part is called list: lists, /.test(said)], [2, true], said);
});
