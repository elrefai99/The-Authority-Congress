import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const exists = (file) => assert.ok(fs.existsSync(file), `Missing: ${file}`);
const registry = readJson(path.join(root, 'core', 'roles.json'));
const count = (authority) => registry.roles.filter((role) => role.authority === authority).length;
const skills = ['lx-congress', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto'];
const pluginRoot = path.join(root, 'plugins', 'codex', 'lx-congress');

assert.equal(count('congress'), 5);
assert.equal(count('shoura'), 4);
assert.equal(count('authority'), 3);
assert.equal(registry.roles.filter((role) => role.id === 'developer').length, 1);

for (const role of registry.roles) exists(path.join(root, 'core', 'roles', `${role.id}.md`));

for (const target of ['claude-code', 'codex']) {
  const distRoot = path.join(root, 'dist', target, 'lx-congress');
  exists(distRoot);
  const skillsRoot = path.join(distRoot, 'skills');
  for (const skill of target === 'codex' ? skills : ['run', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto']) {
    exists(path.join(skillsRoot, skill, 'SKILL.md'));
  }
  assert.equal(fs.readdirSync(path.join(distRoot, 'agents')).filter((file) => file.endsWith('.md')).length, 12);
}

const manifest = readJson(path.join(pluginRoot, 'plugin.json'));
assert.equal(manifest.name, 'lx-congress');
assert.equal(manifest.version, packageVersion);
assert.equal(manifest.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
assert.equal(fs.readdirSync(path.join(pluginRoot, 'agents')).filter((file) => file.endsWith('.md')).length, 12);

const marketplace = readJson(path.join(root, '.agents', 'plugins', 'marketplace.json'));
const listing = marketplace.plugins.find((plugin) => plugin.name === manifest.name);
assert.equal(listing.source.path, './plugins/codex/lx-congress');

for (const skill of skills) exists(path.join(pluginRoot, 'skills', skill, 'SKILL.md'));
const codexTacSkill = fs.readFileSync(path.join(root, 'adapters', 'codex', 'skills', 'tac', 'SKILL.md'), 'utf8');
assert.match(codexTacSkill, /Keep proposals, findings, votes, reviews, and delivery summaries in the conversation/);
assert.match(codexTacSkill, /Do not create or require `\.lx-congress\/records\/` or any other project file/);
assert.match(codexTacSkill, /Do not pause or request permission just because records are unavailable/);
assert.match(codexTacSkill, /reply exactly .start./);
assert.match(codexTacSkill, /read the exact Congress/);
assert.match(codexTacSkill, /Other replies do not start a stage/);
for (const file of ['agent-roster.md', 'dispatch-protocol.md', 'presidential.md', 'state-machine.md', 'tiers.md', 'voting-and-revision.md']) {
  exists(path.join(pluginRoot, 'references', file));
}
for (const file of ['lx.mjs', 'guard.mjs']) exists(path.join(pluginRoot, 'scripts', file));
for (const role of registry.roles) {
  const prompt = fs.readFileSync(path.join(pluginRoot, 'agents', `${role.id}.md`), 'utf8');
  assert.match(prompt, /## Codex in-memory mode/);
  assert.match(prompt, /Only write files when the President explicitly authorizes file creation/);
  assert.match(prompt, /This rule applies to every MODE/);
}
assert.equal(fs.existsSync(path.join(pluginRoot, 'codex-agents')), false);

const packagedRuntime = fs.readFileSync(path.join(pluginRoot, 'scripts', 'lx.mjs'), 'utf8');
assert.match(packagedRuntime, /function uuidV7\(\)/);
assert.match(packagedRuntime, /function writeStateRecord\(/);
assert.match(packagedRuntime, /kind === 'dispatch'/);
assert.match(packagedRuntime, /dispatches/);
assert.match(packagedRuntime, /State ended:/);
assert.match(packagedRuntime, /Review count:/);
assert.match(packagedRuntime, /voteRecords\.push\(resultRecord\)/);
assert.match(packagedRuntime, /stateRecord: record/);
assert.match(packagedRuntime, /stateRecord \}/);
assert.match(packagedRuntime, /'close' : \(st\.stageVisits\[group\] === 1 \? 'new' : 'rereview'\)/);

const distRoot = path.join(root, 'dist', 'codex', 'lx-congress');
const listFiles = (directory, base = directory) => fs.readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory()
    ? listFiles(path.join(directory, entry.name), base)
    : [path.relative(base, path.join(directory, entry.name))])
  .sort();
const packageFiles = listFiles(pluginRoot);
assert.deepEqual(packageFiles, listFiles(distRoot));
for (const file of packageFiles) {
  assert.deepEqual(fs.readFileSync(path.join(pluginRoot, file)), fs.readFileSync(path.join(distRoot, file)));
}

for (const skill of skills) {
  const text = fs.readFileSync(path.join(pluginRoot, 'skills', skill, 'SKILL.md'), 'utf8');
  assert.doesNotMatch(text, /\.codex\/agents|\.agents\/skills|\.lx-congress\/runtime|install-codex\.ps1/);
}

console.log('TAC smoke tests passed: role model, installed plugin package, bundled resources, and platform manifests.');
