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

for (const target of ['claude-code', 'codex']) {
  const pluginRoot = path.join(root, 'dist', target, 'lx-congress');
  assert.ok(fs.existsSync(pluginRoot), `${target} output missing; run npm run build`);

  if (target === 'claude-code') {
    assert.ok(fs.existsSync(path.join(pluginRoot, '.claude-plugin/plugin.json')));
    assert.ok(fs.existsSync(path.join(pluginRoot, 'skills/run/SKILL.md')));
    assert.equal(fs.readdirSync(path.join(pluginRoot, 'agents')).filter((n) => n.endsWith('.md')).length, 12);
  } else {
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, '.codex-plugin/plugin.json'), 'utf8'));

    assert.equal(manifest.name, 'lx-congress');
    assert.ok(fs.existsSync(path.join(pluginRoot, 'skills/lx-congress/SKILL.md')));
    assert.equal(fs.readdirSync(path.join(pluginRoot, 'codex-agents')).filter((n) => n.endsWith('.toml')).length, 12);
    assert.ok(fs.existsSync(path.join(pluginRoot, 'references/agent-roster.md')));
  }
}
console.log('LX Congress smoke tests passed: 5 Congress roles, 4 Shoura roles, 12 definitions, both adapters built.');
