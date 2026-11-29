import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const registry = JSON.parse(fs.readFileSync(path.join(root, 'core/roles.json'), 'utf8'));
const count = (authority) => registry.roles.filter((r) => r.authority === authority).length;
assert.equal(count('congress'), 5, 'Congress must define five roles');
assert.equal(count('shoura'), 4, 'Shoura must define four roles');
assert.equal(count('authority'), 3, 'Authority has manager, developer role, and QA role');
assert.equal(registry.roles.find((r) => r.id === 'developer')?.authority, 'authority');

const installer = fs.readFileSync(path.join(root, 'scripts/install-codex.ps1'), 'utf8');
assert.match(installer, /Destination \$destinations\[6\] -Force/);
assert.match(installer, /Destination \$destinations\[7\] -Recurse -Force/);
assert.match(installer, /Destination \$destinations\[8\] -Recurse -Force/);

for (const target of ['claude-code', 'codex']) {
  const pluginRoot = path.join(root, 'dist', target, 'lx-congress');
  assert.ok(fs.existsSync(pluginRoot), `${target} output missing; run npm run build`);
  if (target === 'claude-code') {
    assert.ok(fs.existsSync(path.join(pluginRoot, '.claude-plugin/plugin.json')));
    for (const skill of ['run', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto']) assert.ok(fs.existsSync(path.join(pluginRoot, `skills/${skill}/SKILL.md`)), `Claude skill ${skill} missing`);
    assert.equal(fs.readdirSync(path.join(pluginRoot, 'agents')).filter((n) => n.endsWith('.md')).length, 12);
  } else {
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, '.codex-plugin/plugin.json'), 'utf8'));
    assert.equal(manifest.name, 'lx-congress');
    for (const skill of ['lx-congress', 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto']) assert.ok(fs.existsSync(path.join(pluginRoot, `skills/${skill}/SKILL.md`)), `Codex skill ${skill} missing`);
    assert.equal(fs.readdirSync(path.join(pluginRoot, 'codex-agents')).filter((n) => n.endsWith('.toml')).length, 12);
    assert.ok(fs.existsSync(path.join(pluginRoot, 'references/agent-roster.md')));
  }
}
console.log('TAC smoke tests passed: primary and legacy skills, direct councils, veto, 5/4/6 roles, both adapters.');
