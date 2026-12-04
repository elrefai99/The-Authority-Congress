import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const exists = (file) => assert.ok(fs.existsSync(file), `Missing: ${file}`);

const roles = readJson(path.join(root, 'core', 'roles.json')).roles;
const capabilities = readJson(path.join(root, 'core', 'shared', 'adapter-capabilities.json'));
const governance = readJson(path.join(root, 'core', 'governance.json'));
const skills = ['lx-congress', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto'];
const targets = ['claude-code', 'codex', 'antigravity', 'cursor'];
assert.deepEqual(Object.keys(capabilities.adapters).sort(), [...targets].sort());
for (const adapter of Object.values(capabilities.adapters)) {
  for (const key of ['perAgentToolAllowlist', 'preToolWriteGuard', 'declaredExecutionSandbox', 'agentIdentity', 'governanceAuthorization', 'filesystemIsolation', 'executionIsolation', 'verificationStatus'])
    assert.ok([...capabilities.verificationStatuses, 'SUPPORTED'].includes(adapter[key]), `Invalid capability status: ${key}`);
}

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

const listFiles = (directory, base = directory) =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFiles(path.join(directory, entry.name), base)
        : [path.relative(base, path.join(directory, entry.name))]
    )
    .sort();

assert.equal(roles.filter((role) => role.authority === 'congress').length, 5);
assert.equal(roles.filter((role) => role.authority === 'shoura').length, 4);
assert.equal(roles.filter((role) => role.authority === 'authority').length, 6);
assert.deepEqual(roles.filter((role) => /^developer-[1-4]$/.test(role.id)).map((role) => role.id).sort(), ['developer-1', 'developer-2', 'developer-3', 'developer-4']);
assert.equal(roles.filter((role) => role.authority === 'authority' && role.id === 'authority-manager').length, 1);
assert.equal(roles.filter((role) => role.authority === 'authority' && role.id === 'qa-engineer').length, 1);
assert.deepEqual(Object.values(governance.tiers).map((tier) => tier.developers), [1, 2, 4]);
assert.equal(governance.tiers.simple.congress.length, 3);
assert.equal(governance.tiers.simple.congressThreshold, 2);
assert.equal(governance.tiers.simple.shoura.length, 2);
assert.equal(governance.tiers.simple.shouraThreshold, 2);
assert.equal(governance.tiers.medium.congress.length, 4);
assert.equal(governance.tiers.medium.congressThreshold, 3);
assert.equal(governance.tiers.medium.shoura.length, 3);
assert.equal(governance.tiers.medium.shouraThreshold, 3);
assert.equal(governance.tiers.complex.congress.length, 5);
assert.equal(governance.tiers.complex.congressThreshold, 3);
assert.equal(governance.tiers.complex.shoura.length, 4);
assert.equal(governance.tiers.complex.shouraThreshold, 4);

for (const role of roles) exists(path.join(root, 'core', 'roles', `${role.id}.md`));

for (const target of targets) {
  const pluginRoot = path.join(root, 'plugins', target, 'lx-congress');
  const distRoot = path.join(root, 'dist', target, 'lx-congress');
  const manifest = readJson(path.join(pluginRoot, manifestByTarget[target]));

  exists(distRoot);

  assert.equal(manifest.name, 'lx-congress');
  assert.equal(manifest.version, version);
  assert.equal(manifest.license, 'Apache-2.0');
  assert.equal(manifest.repository, 'https://github.com/elrefai99/The-Authority-Congress');
  assert.equal(
    fs.readdirSync(path.join(pluginRoot, 'agents')).filter((file) => file.endsWith('.md')).length,
    roles.length
  );
  for (const skill of skillsByTarget[target]) {
    const skillFile = path.join(pluginRoot, 'skills', skill, 'SKILL.md');
    exists(skillFile);
    assert.equal(fs.readFileSync(skillFile, 'utf8').match(/^name:\s*(.+)$/m)?.[1], skill);
  }
  for (const file of [
    'references/agent-roster.md',
    'references/adapter-capabilities.json',
    'references/dispatch-protocol.md',
    'references/governance.json',
    'references/state-machine.md',
    'scripts/lx.mjs',
    'scripts/guard.mjs',
    'scripts/compliance.mjs',
  ])
    exists(path.join(pluginRoot, file));
  assert.deepEqual(readJson(path.join(pluginRoot, 'references/adapter-capabilities.json')), capabilities);
  assert.deepEqual(readJson(path.join(pluginRoot, 'references/governance.json')), governance);
  assert.equal(capabilities.adapters[target].verificationStatus, 'UNVERIFIED');
  const files = listFiles(pluginRoot);
  assert.deepEqual(files, listFiles(distRoot));
  for (const file of files)
    assert.deepEqual(fs.readFileSync(path.join(pluginRoot, file)), fs.readFileSync(path.join(distRoot, file)));
}

const claudeTac = fs.readFileSync(
  path.join(root, 'plugins', 'claude-code', 'lx-congress', 'skills', 'tac', 'SKILL.md'),
  'utf8'
);
assert.equal(claudeTac.match(/^name:\s*(.+)$/m)?.[1], 'tac');
const claudeMarket = readJson(path.join(root, '.claude-plugin', 'marketplace.json'));
assert.equal(claudeMarket.metadata.version, version);
assert.equal(claudeMarket.plugins[0].version, version);
const cursorMarket = readJson(path.join(root, '.cursor-plugin', 'marketplace.json'));
assert.equal(cursorMarket.name, 'lx-congress');
assert.equal(cursorMarket.plugins[0].version, version);
assert.equal(cursorMarket.plugins[0].source, './plugins/cursor/lx-congress');
const codexMarket = readJson(path.join(root, '.agents', 'plugins', 'marketplace.json'));
assert.equal(codexMarket.plugins.find((item) => item.name === 'lx-congress').version, version);
assert.equal(
  codexMarket.plugins.find((item) => item.name === 'lx-congress').source.path,
  './plugins/codex/lx-congress'
);
const antigravity = readJson(
  path.join(root, 'plugins', 'antigravity', 'lx-congress', '.antigravity-plugin', 'plugin.json')
);
assert.equal(antigravity.$schema, 'https://antigravity.google/schemas/v1/plugin.json');
exists(path.join(root, 'plugins', 'antigravity', 'lx-congress', antigravity.logo));

const codexSkill = fs.readFileSync(path.join(root, 'adapters', 'codex', 'skills', 'tac', 'SKILL.md'), 'utf8');
assert.match(codexSkill, /Standalone audits, reviews, and advice stay in chat/);
assert.match(codexSkill, /replies exactly `start`/i);
assert.match(codexSkill, /snapshot <ID> --next <STATE>/);
assert.match(codexSkill, /Congress members ask exactly three distinct, task-specific, challenging questions each/);
assert.match(codexSkill, /challenge evidence, failure paths, and alternatives/);
assert.match(codexSkill, /Keep reports private until the President replies exactly `start`/);
assert.match(codexSkill, /standing authorization covers TAC records only/);
for (const name of ['tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto']) {
  const skill = fs.readFileSync(path.join(root, 'adapters', 'codex', 'skills', name, 'SKILL.md'), 'utf8');
  assert.match(skill, /active .*across chat turns|across chat turns/);
  assert.match(skill, /Markdown.*report/);
}
const claudeSkill = fs.readFileSync(path.join(root, 'adapters', 'claude-code', 'SKILL.md'), 'utf8');
assert.doesNotMatch(claudeSkill, /init --check|init --yes/);
assert.match(claudeSkill, /replies exactly `start`/i);
assert.match(claudeSkill, /run `scripts\/lx\.mjs snapshot <ID> --next <STATE>`/);
assert.match(claudeSkill, /Each Congress member asks exactly three distinct, task-specific, challenging questions/);
assert.match(claudeSkill, /test alternatives and failure paths/);
assert.match(claudeSkill, /Never share reports before asking the President/);
assert.match(claudeSkill, /Any stage may ask questions/);
const dispatch = fs.readFileSync(path.join(root, 'core', 'workflow', 'dispatch-protocol.md'), 'utf8');
assert.match(dispatch, /exactly three distinct, task-specific, challenging questions/);
assert.match(dispatch, /strongest alternative/);
assert.match(dispatch, /waits for the President's answers/);
assert.match(
  fs.readFileSync(path.join(root, 'core', 'templates', 'congress-report.md'), 'utf8'),
  /Questions and President's answers/
);
assert.match(
  fs.readFileSync(path.join(root, 'core', 'shared', 'output-contract.md'), 'utf8'),
  /Separate verified facts, assumptions, and unknowns/
);
assert.match(dispatch, /Before sharing any agent's report or draft with another agent in any stage/);
assert.match(
  fs.readFileSync(path.join(root, 'core', 'workflow', 'state-machine.md'), 'utf8'),
  /At the end of every stage, run `lx\.mjs snapshot <ID> --next <STATE>`/
);
const example = fs.readFileSync(path.join(root, 'examples', 'stage-snapshot.md'), 'utf8');
assert.match(example, /Task ID: [0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
assert.match(example, /## Vote total and record/);
const runtime = fs.readFileSync(path.join(root, 'core', 'runtime', 'lx.mjs'), 'utf8');
assert.match(runtime, /commands\.snapshot/);
assert.match(runtime, /pendingSnapshot\?\.state === from/);
assert.match(runtime, /President's original request/);
assert.match(runtime, /commands\.run/);
assert.match(runtime, /proposalVersion: st\.version/);
assert.match(example, /## President's original request/);
for (const target of ['codex', 'antigravity', 'cursor']) {
  const skill = fs.readFileSync(path.join(root, 'plugins', target, 'lx-congress', 'skills', 'tac', 'SKILL.md'), 'utf8');
  assert.match(skill, /replies exactly `start`/i);
  assert.match(skill, /snapshot <ID> --next <STATE>/);
  assert.match(skill, /Keep reports private until the President replies exactly `start`/);
}

console.log(
  'TAC smoke tests passed: Claude, Codex, Antigravity, Cursor packages, governance, and synchronized artifacts.'
);
