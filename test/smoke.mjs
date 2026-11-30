import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const exists = (file) => assert.ok(fs.existsSync(file), `Missing: ${file}`);
const roles = readJson(path.join(root, 'core', 'roles.json')).roles;
const skills = ['lx-congress', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto'];
const targets = ['claude-code', 'codex', 'antigravity', 'cursor'];
const skillsByTarget = {
  'claude-code': ['run', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto'],
  codex: skills,
  antigravity: skills,
  cursor: skills,
};
const manifestByTarget = {
  'claude-code': '.claude-plugin/plugin.json',
  codex: 'plugin.json',
  antigravity: '.antigravity-plugin/plugin.json',
  cursor: '.cursor-plugin/plugin.json',
};
const listFiles = (directory, base = directory) => fs.readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory()
    ? listFiles(path.join(directory, entry.name), base)
    : [path.relative(base, path.join(directory, entry.name))])
  .sort();

assert.equal(roles.filter((role) => role.authority === 'congress').length, 5);
assert.equal(roles.filter((role) => role.authority === 'shoura').length, 4);
assert.equal(roles.filter((role) => role.authority === 'authority').length, 3);
assert.equal(roles.filter((role) => role.id === 'developer').length, 1);
for (const role of roles) exists(path.join(root, 'core', 'roles', `${role.id}.md`));

for (const target of targets) {
  const pluginRoot = path.join(root, 'plugins', target, 'lx-congress');
  const distRoot = path.join(root, 'dist', target, 'lx-congress');
  const manifest = readJson(path.join(pluginRoot, manifestByTarget[target]));
  exists(distRoot);
  assert.equal(manifest.name, 'lx-congress');
  assert.equal(manifest.version, version);
  assert.equal(fs.readdirSync(path.join(pluginRoot, 'agents')).filter((file) => file.endsWith('.md')).length, roles.length);
  for (const skill of skillsByTarget[target]) {
    const skillFile = path.join(pluginRoot, 'skills', skill, 'SKILL.md');
    exists(skillFile);
    assert.equal(fs.readFileSync(skillFile, 'utf8').match(/^name:\s*(.+)$/m)?.[1], skill);
  }
  for (const file of ['references/agent-roster.md', 'references/dispatch-protocol.md', 'references/state-machine.md', 'scripts/lx.mjs', 'scripts/guard.mjs']) exists(path.join(pluginRoot, file));
  const files = listFiles(pluginRoot);
  assert.deepEqual(files, listFiles(distRoot));
  for (const file of files) assert.deepEqual(fs.readFileSync(path.join(pluginRoot, file)), fs.readFileSync(path.join(distRoot, file)));
}

const claudeTac = fs.readFileSync(path.join(root, 'plugins', 'claude-code', 'lx-congress', 'skills', 'tac', 'SKILL.md'), 'utf8');
assert.equal(claudeTac.match(/^name:\s*(.+)$/m)?.[1], 'tac');
const claudeMarket = readJson(path.join(root, '.claude-plugin', 'marketplace.json'));
assert.equal(claudeMarket.metadata.version, version);
assert.equal(claudeMarket.plugins[0].version, version);
const cursorMarket = readJson(path.join(root, '.cursor-plugin', 'marketplace.json'));
assert.equal(cursorMarket.plugins[0].source, './plugins/cursor/lx-congress');
const codexMarket = readJson(path.join(root, '.agents', 'plugins', 'marketplace.json'));
assert.equal(codexMarket.plugins.find((item) => item.name === 'lx-congress').source.path, './plugins/codex/lx-congress');
const antigravity = readJson(path.join(root, 'plugins', 'antigravity', 'lx-congress', '.antigravity-plugin', 'plugin.json'));
assert.equal(antigravity.$schema, 'https://antigravity.google/schemas/v1/plugin.json');
exists(path.join(root, 'plugins', 'antigravity', 'lx-congress', antigravity.logo));

const codexSkill = fs.readFileSync(path.join(root, 'adapters', 'codex', 'skills', 'tac', 'SKILL.md'), 'utf8');
assert.match(codexSkill, /Do not create or require `\.lx-congress\/records\//);
assert.match(codexSkill, /replies exactly `start`/i);
assert.match(codexSkill, /Do not call `lx.mjs state --to <next state>` or dispatch/);
assert.match(codexSkill, /In every Congress round, each of its five members asks exactly two distinct, task-specific questions/);
assert.match(codexSkill, /discuss disagreements, and vote separately/);
assert.match(codexSkill, /At any stage, ask the President relevant questions/);
const claudeSkill = fs.readFileSync(path.join(root, 'adapters', 'claude-code', 'SKILL.md'), 'utf8');
assert.doesNotMatch(claudeSkill, /init --check|init --yes/);
assert.match(claudeSkill, /replies exactly `start`/i);
assert.match(claudeSkill, /Do not call `lx.mjs state --to <next state>`/);
assert.match(claudeSkill, /In every Congress round, each of its five members asks exactly two distinct, task-specific questions/);
assert.match(claudeSkill, /discuss disagreements, and vote separately/);
assert.match(claudeSkill, /Any stage may ask the President relevant questions/);
const dispatch = fs.readFileSync(path.join(root, 'core', 'workflow', 'dispatch-protocol.md'), 'utf8');
assert.match(dispatch, /exactly two distinct, task-specific questions/);
assert.match(dispatch, /waits for the President's answers/);
assert.match(fs.readFileSync(path.join(root, 'core', 'templates', 'congress-report.md'), 'utf8'), /Questions and President's answers/);
for (const target of ['antigravity', 'cursor']) {
  const skill = fs.readFileSync(path.join(root, 'plugins', target, 'lx-congress', 'skills', 'tac', 'SKILL.md'), 'utf8');
  assert.match(skill, /replies exactly `start`/i);
  assert.match(skill, /Only write project files or persistent reports after the President explicitly authorizes file creation/);
}

console.log('TAC smoke tests passed: Claude, Codex, Antigravity, Cursor packages, governance, and synchronized artifacts.');
