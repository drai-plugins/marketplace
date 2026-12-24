// The one check of this repository, the same for whoever changes it and for CI:
//   node scripts/check.mjs              before a commit: the first three parts, a second, no network
//   node scripts/check.mjs --all        all of it, under a minute: needs `claude` and `codex`
//   node scripts/check.mjs <part>...    only these parts
//     lists     both lists name the same plugins at the same places, and the plugins kept here fit their entries
//     pages     links, anchors and pictures are there, and an install line names a plugin that can be had
//     messages  the form of each commit message, and no AI attribution; --since <commit> says from where
//     tests     the tests of these scripts
//     installs  both apps install every plugin from this checkout, each in an empty home; no model is asked.
//               --from <folder> takes the repositories from a folder of this disk instead of GitHub:
//               one called dforge.git, and so on, each with the branch that its entry names
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKETPLACE = 'drai-plugins';
const ACCOUNT = 'https://github.com/drai-plugins';
const HERE = `${ACCOUNT}/marketplace`;
const BRANCH = 'stable';
const TYPES = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'ci', 'chore', 'style', 'revert'];
const SUBJECT = 72;

const has = rel => existsSync(join(ROOT, rel));
const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const json = rel => JSON.parse(read(rel));
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 30_000, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitSays = (...args) => { try { return git(...args); } catch { return null; } };

// ---- The lists ----

/** An entry's place in one form for both lists: Claude Code writes a folder of this repository as a bare path, Codex as an object. */
function placeOf(source) {
  const { source: kind, ...rest } = typeof source === 'string' ? { source: 'local', path: source } : source ?? {};
  return { kind, ...rest, path: posix.normalize(rest.path ?? '') };
}
const claudeList = () => json('.claude-plugin/marketplace.json');
const codexList = () => json('.agents/plugins/marketplace.json');
const listed = () => claudeList().plugins.map(({ name, source }) => ({ name, ...placeOf(source) }));

function lists() {
  const faults = [];
  const must = (isSo, words) => { if (!isSo) faults.push(words); };
  const [claude, codex] = [claudeList(), codexList()];
  for (const [app, list] of [['Claude Code', claude], ['Codex', codex]]) must(list.name === MARKETPLACE, `the list for ${app} is called ${list.name}, not ${MARKETPLACE}`);
  const [ours, theirs] = [claude, codex].map(list => list.plugins.map(one => one.name));
  must(isDeepStrictEqual(ours, theirs), `the lists have not the same plugins in the same order: ${ours.join(', ')} | ${theirs.join(', ')}`);
  must(new Set(ours).size === ours.length, `a plugin stands twice in the list: ${ours.join(', ')}`);
  for (const { name, category, policy, source } of codex.plugins) {
    must(category && policy?.installation === 'AVAILABLE' && policy?.authentication === 'ON_USE', `${name}: the entry for Codex has no category, or not the policy AVAILABLE and ON_USE`);
    const [here, there] = [placeOf(claude.plugins.find(one => one.name === name)?.source), placeOf(source)];
    must(isDeepStrictEqual(here, there), `${name}: the lists name two places: ${JSON.stringify(here)} | ${JSON.stringify(there)}`);
  }
  for (const { name, description, source } of claude.plugins) {
    must(description?.trim(), `${name}: no description`);
    const folder = `plugins/${name}`;
    const place = placeOf(source);
    if (place.kind !== 'local') {
      // Another branch, or none, would hand people commits that are not released.
      const wanted = { kind: 'git-subdir', url: `${ACCOUNT}/${name}.git`, path: folder, ref: BRANCH };
      must(isDeepStrictEqual(place, wanted), `${name}: lies at ${JSON.stringify(place)}, not ${JSON.stringify(wanted)}`);
      continue;
    }
    must(place.path === folder, `${name}: lies in ${place.path}, not ${folder}`);
    const paths = ['.claude-plugin', '.codex-plugin'].map(dir => `${folder}/${dir}/plugin.json`);
    if (!paths.every(has)) { faults.push(`${name}: ${paths.filter(path => !has(path)).join(' and ')} not there`); continue; }
    const [own, its] = paths.map(json);
    must(own.name === name && its.name === name, `${name}: its manifests call it ${own.name} and ${its.name}`);
    must(/^\d+\.\d+\.\d+$/.test(own.version) && own.version === its.version, `${name}: not one version of three numbers: ${own.version} | ${its.version}`);
    must(own.description === description && its.description === description, `${name}: the list and both manifests have not the same description`);
    must(own.homepage === `${HERE}/tree/main/${folder}` && own.repository === HERE, `${name}: homepage or repository is not at ${HERE}`);
    must(has(`${folder}/${its.skills}`), `${name}: ${its.skills} is not there`);
  }
  for (const name of readdirSync(join(ROOT, 'plugins'))) must(ours.includes(name), `plugins/${name} stands in no list`);
  const rows = [...read('README.md').matchAll(/^\| \[([\w-]+)\]\(([^)]+)\)/gm)].map(([, name, target]) => [name, target]);
  const wanted = listed().map(({ name, kind }) => [name, kind === 'local' ? `plugins/${name}/README.md` : `${ACCOUNT}/${name}`]);
  must(isDeepStrictEqual(rows, wanted), `the table in README.md has not the plugins of the lists, each with its page: ${rows.join(' ') || 'no row'}`);
  return { faults, saw: `${ours.length} plugins` };
}

// ---- The pages ----

const pagesOf = () => git('ls-files', '--cached', '--others', '--exclude-standard', '--', '*.md').split('\n').filter(rel => rel && has(rel));
const withoutBlocks = text => text.replace(/^( *)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\2`*~* *$/gm, '');
const withoutCode = text => withoutBlocks(text).replace(/(`+)[^`]([\s\S]*?[^`])??\1(?!`)/g, code => code.replace(/[^\n]/g, 'x'));
/** The anchors of a page as GitHub makes them of its headings; a second heading of the same words gets a number. */
function anchorsOf(text) {
  const seen = new Map();
  return new Set([...withoutBlocks(text).matchAll(/^ {0,3}#{1,6} +(.+?)(?: +#+)? *$/gm)].map(([, words]) => {
    const slug = words.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  }));
}
function pages() {
  const faults = [];
  const names = new Set(listed().map(one => one.name));
  const repositories = new Set(['marketplace', '.github', ...listed().filter(one => one.kind !== 'local').map(one => one.name)]);
  const all = pagesOf();
  for (const page of all) {
    const whole = read(page);
    for (const [line, name, from] of whole.matchAll(/\bplugin (?:install|add|update|uninstall|remove) ([\w-]+)@([\w-]+)/g)) {
      if (from !== MARKETPLACE || !names.has(name)) faults.push(`${page}: "${line}" names no plugin that can be had here`);
    }
    for (const [url, name] of whole.matchAll(/https:\/\/github\.com\/drai-plugins\/([\w.-]*\w)/g)) {
      if (!repositories.has(name.replace(/\.git$/, ''))) faults.push(`${page}: ${url} is no repository of ours`);
    }
    const text = withoutCode(whole);
    const tags = [...text.matchAll(/<(img|a|source)\b([^>]*)>/g)].map(([, tag, rest]) => ({ tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])) }));
    const pictures = [...text.matchAll(/!\[([^\]]*)\]\(\s*<?([^)>\s]+)/g)].map(([, alt, src]) => ({ alt, src })).concat(tags.filter(one => one.tag === 'img'));
    for (const { alt, src } of pictures) if (!alt?.trim()) faults.push(`${page}: the picture ${src} has no words (alt) for whoever does not see it`);
    const written = [...text.matchAll(/\]\(\s*<?([^)>\s]+)/g), ...text.matchAll(/^ {0,3}\[[^\]]+\]:\s*<?([^>\s]+)/gm)].map(([, target]) => target);
    const targets = [...written, ...tags.flatMap(({ src, href, srcset }) => [src, href, ...(srcset ?? '').split(',').map(one => one.trim().split(/\s+/)[0])]).filter(Boolean)];
    for (const target of new Set(targets)) {
      if (/^(?:[a-z][a-z+.-]*:|\/\/)/i.test(target)) continue;
      const [path, anchor] = target.split('#');
      const to = path === '' ? page : posix.normalize(posix.join(path.startsWith('/') ? '' : posix.dirname(page), decodeURIComponent(path)));
      if (to.startsWith('../') || !has(to)) faults.push(`${page}: ${target} is not there`);
      else if (anchor && to.endsWith('.md') && !anchorsOf(read(to)).has(decodeURIComponent(anchor))) faults.push(`${page}: ${to} has no heading #${anchor}`);
    }
  }
  return { faults, saw: `${all.length} pages` };
}

// ---- The commit messages ----

const AI = String.raw`(?:claude(?: (?:code|opus|sonnet|haiku|fable|\d)[^<\n]*)?|(?:openai )?codex|chatgpt|gpt-[^<\n]*|(?:github )?copilot|cursor(?: agent)?|gemini[^<\n]*|devin[^<\n]*)`;
const AI_ADDRESS = String.raw`[^\s<>]*@(?:[\w-]+\.)?(?:anthropic|openai|cursor)\.com|[^\s<>]*copilot[^\s<>]*@users\.noreply\.github\.com`;
const AI_PERSON = String.raw`(?:${AI}\s*<|.*<(?:${AI_ADDRESS})>)`;
const ATTRIBUTION = [
  [new RegExp(String.raw`^co-authored-by:\s*${AI_PERSON}`, 'im'), 'names an AI as co-author'],
  [/^claude-session:|\bclaude\.ai\/(?:code|chat|share)\b/im, 'links a session'],
  [/🤖|\bgenerated (?:with|by)\b.*\b(?:claude|codex|copilot|chatgpt|cursor|gemini|AI)\b/i, 'says that an AI wrote it'],
];
/** The first commit not to read: the one asked for, or main as GitHub has it; null, and so every commit, where there is none. */
function startOf(since = 'refs/remotes/origin/main') {
  // GitHub names no commit for a run started by hand, zeros for the first push of a branch, and one that is gone after a forced push.
  return since === '' || /^0+$/.test(since) ? null : gitSays('rev-parse', '--verify', '--quiet', '--end-of-options', `${since}^{commit}`);
}
function messages({ since }) {
  if (gitSays('rev-parse', '--verify', 'HEAD') === null) return { faults: [], saw: 'no commit yet' };
  if (git('rev-parse', '--is-shallow-repository') === 'true') return { faults: ['this checkout has only a part of the commits: fetch them all (fetch-depth: 0)'] };
  const start = startOf(since);
  const commits = git('log', '--format=%h%x1f%P%x1f%an <%ae>%x1f%cn <%ce>%x1f%s%x1f%B%x1e', ...(start === null ? [] : [`${start}..HEAD`]), '--').split('\x1e').map(one => one.trim()).filter(Boolean).map(one => one.split('\x1f'));
  const faults = commits.flatMap(([hash, parents, author, committer, subject, body]) => {
    const wrong = [];
    // Git and GitHub write the subject of a merge and of a revert, and a squash gets the pull request's number behind it.
    if (!parents.includes(' ') && !subject.startsWith('Revert "')) {
      const own = subject.replace(/ \(#\d+\)$/, '');
      if (!new RegExp(`^(?:${TYPES.join('|')})(?:\\([^()]+\\))?!?: \\S`).test(own)) wrong.push(`begins with no type, as "fix(lists): …" does (${TYPES.join(', ')})`);
      if ([...own].length > SUBJECT) wrong.push(`has a subject of ${[...own].length} characters, over ${SUBJECT}`);
    }
    for (const [form, words] of ATTRIBUTION) if (form.test(body)) wrong.push(words);
    if ([author, committer].some(one => new RegExp(`^${AI_PERSON}`, 'i').test(one))) wrong.push('has an AI as author or committer');
    return wrong.map(words => `${hash} "${subject}" ${words}`);
  });
  return { faults, saw: `${commits.length} commits` };
}

// ---- The programs ----

const onWindows = process.platform === 'win32';
/** Runs a program to its end, or for `limit` seconds, and then ends what it started. */
function run(command, args, { limit, env = process.env }) {
  return new Promise(done => {
    let said = '';
    // On Windows npm's programs are .cmd files, which start only through a shell.
    const child = onWindows && command !== process.execPath
      ? spawn([command, ...args].map(one => (/^[\w.@:/\\-]+$/.test(one) ? one : `"${one}"`)).join(' '), { cwd: ROOT, env, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn(command, args, { cwd: ROOT, env, detached: !onWindows, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      said += `\nended after its limit of ${limit} s`;
      if (onWindows) spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { timeout: 10_000, stdio: 'ignore', windowsHide: true });
      else try { process.kill(-child.pid, 'SIGKILL'); } catch {}
    }, limit * 1000);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { said += chunk; });
    child.on('error', error => { clearTimeout(timer); done({ code: 1, said: error.message }); });
    child.on('close', code => { clearTimeout(timer); done({ code: code ?? 1, said }); });
  });
}

async function tests() {
  const files = readdirSync(join(ROOT, 'tests')).filter(one => one.endsWith('.test.mjs')).map(one => `tests/${one}`);
  const { code, said } = await run(process.execPath, ['--test', '--test-reporter=spec', ...files], { limit: 200 });
  const end = said.indexOf('failing tests:');
  return { faults: code === 0 ? [] : [end < 0 ? said : said.slice(end)], saw: `${/^\D*tests (\d+)$/m.exec(said)?.[1] ?? 'no'} tests` };
}

async function installs({ from }) {
  const plugins = listed();
  const kept = plugins.filter(one => one.kind === 'local');
  const apps = [
    { name: 'Claude Code', program: process.env.CLAUDE || 'claude', install: 'install', first: [['validate', '.'], ...kept.map(one => ['validate', one.path])], cache: '.claude/plugins/cache', manifest: '.claude-plugin' },
    { name: 'Codex', program: process.env.CODEX || 'codex', install: 'add', first: [], cache: '.codex/plugins/cache', manifest: '.codex-plugin' },
  ];
  const came = [];
  const each = await Promise.all(apps.map(async ({ name, program, install, first, cache, manifest }) => {
    const home = mkdtempSync(join(tmpdir(), 'marketplace-check-'));
    try {
      for (const one of ['.claude', '.codex']) mkdirSync(join(home, one));
      // As a stranger gets them: without the key of whoever runs this, and without a window that asks for one.
      const here = from === undefined ? '' : `[url "${resolve(from).replaceAll('\\', '/')}/"]\n\tinsteadOf = ${ACCOUNT}/\n`;
      writeFileSync(join(home, '.gitconfig'), `[credential]\n\thelper =\n${here}`);
      const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', DISABLE_AUTOUPDATER: '1' };
      const faults = [];
      const plugin = async (...args) => {
        const { code, said } = await run(program, ['plugin', ...args], { limit: 120, env });
        if (code !== 0) faults.push(`${name}: plugin ${args.join(' ')}: ${said.trim() || `ended with ${code}`}`);
        return code === 0;
      };
      for (const args of first) await plugin(...args);
      if (!await plugin('marketplace', 'add', ROOT)) return faults;
      for (const one of plugins) {
        if (!await plugin(install, `${one.name}@${MARKETPLACE}`)) continue;
        // An app calls it a success when the folder it fetched holds no plugin, so look at what came.
        const folder = join(home, cache, MARKETPLACE, one.name);
        const [version] = existsSync(folder) ? readdirSync(folder) : [];
        const own = join(folder, version ?? '', manifest, 'plugin.json');
        const its = version !== undefined && existsSync(own) ? JSON.parse(readFileSync(own, 'utf8')) : {};
        const skills = join(folder, version ?? '', 'skills');
        const count = version !== undefined && existsSync(skills) ? readdirSync(skills).filter(skill => existsSync(join(skills, skill, 'SKILL.md'))).length : 0;
        if (its.name !== one.name || count === 0) faults.push(`${name}: ${one.name} installed, but no such plugin with a skill came`);
        else if (one.kind === 'local' && its.version !== json(`${one.path}/${manifest}/plugin.json`).version) faults.push(`${name}: ${one.name} ${its.version} came, which is not the one here`);
        else came.push(`${one.name} ${its.version}`);
      }
      return faults;
    } finally { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  }));
  return { faults: each.flat(), saw: `${came.length} of ${plugins.length * apps.length} installed: ${[...new Set(came)].sort().join(', ')}` };
}

// ---- What was asked ----

const PARTS = { lists, pages, messages, tests, installs };
function fail(words) {
  console.error(`check: ${words}`);
  process.exit(2);
}
let asked;
try {
  asked = parseArgs({ allowPositionals: true, options: { all: { type: 'boolean', default: false }, since: { type: 'string' }, from: { type: 'string' } } });
} catch (error) { fail(error.message); }
const { values: { all, since, from }, positionals } = asked;
const unknown = positionals.filter(one => !Object.hasOwn(PARTS, one));
if (unknown.length > 0) fail(`no part is called ${unknown.join(', ')}: ${Object.keys(PARTS).join(', ')}`);
const names = positionals.length > 0 ? positionals : Object.keys(PARTS).filter(one => all || !['tests', 'installs'].includes(one));
if (from !== undefined && !names.includes('installs')) fail('--from belongs to the installs: add --all, or the part installs');

const bad = [];
await Promise.all(names.map(async name => {
  const { faults, saw } = await Promise.resolve().then(() => PARTS[name]({ since, from })).catch(error => ({ faults: [error.stack ?? String(error)] }));
  console.log(`${name}: ${faults.length > 0 ? 'FAILED' : 'ok'}${saw === undefined ? '' : `, ${saw}`}${faults.map(one => `\n  ${one.trim().replace(/\n/g, '\n  ')}`).join('')}`);
  if (faults.length > 0) bad.push(name);
}));
if (positionals.length === 0 && !all) console.log('not checked: the tests of scripts/, and whether both apps can install every plugin: node scripts/check.mjs --all');
if (bad.length > 0) console.log(`Failed: ${bad.join(', ')}`);
process.exitCode = bad.length > 0 ? 1 : 0;
