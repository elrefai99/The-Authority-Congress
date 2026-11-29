
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const readJson = (file) =>
  JSON.parse(fs.readFileSync(file, 'utf8'));

const exists = (file, message) => {
  assert.ok(fs.existsSync(file), message || `Missing: ${file}`);
};

const registry = readJson(
  path.join(root, 'core', 'roles.json')
);

const count = (authority) =>
  registry.roles.filter((role) => role.authority === authority).length;

assert.equal(count('congress'), 5);
assert.equal(count('shoura'), 4);
assert.equal(count('authority'), 3);

assert.equal(
  registry.roles.filter((role) => role.id === 'developer').length,
  1
);

for (const role of registry.roles) {
  exists(
    path.join(root, 'core', 'roles', `${role.id}.md`),
    `Missing role instructions: ${role.id}`
  );
}

const expectedSkills = [
  'lx-congress',
  'tac',
  'tac-congress',
  'tac-shoura',
  'tac-authority',
  'tac-veto',
];

for (const target of ['claude-code', 'codex']) {
  const pluginRoot = path.join(
    root,
    'dist',
    target,
    'lx-congress'
  );

  exists(pluginRoot, `${target} build output missing`);

  if (target === 'claude-code') {
    exists(
      path.join(pluginRoot, '.claude-plugin', 'plugin.json')
    );

    for (const skill of [
      'run',
      'tac',
      'tac-congress',
      'tac-shoura',
      'tac-authority',
      'tac-veto',
    ]) {
      exists(
        path.join(pluginRoot, 'skills', skill, 'SKILL.md'),
        `Claude skill missing: ${skill}`
      );
    }

    assert.equal(
      fs.readdirSync(path.join(pluginRoot, 'agents'))
        .filter((file) => file.endsWith('.md')).length,
      12
    );

    continue;
  }

  const manifest = readJson(
    path.join(pluginRoot, '.codex-plugin', 'plugin.json')
  );

  assert.equal(manifest.name, 'lx-congress');

  for (const skill of expectedSkills) {
    exists(
      path.join(pluginRoot, 'skills', skill, 'SKILL.md'),
      `Codex skill missing: ${skill}`
    );
  }

  assert.equal(
    fs.readdirSync(path.join(pluginRoot, 'codex-agents'))
      .filter((file) => file.endsWith('.toml')).length,
    12
  );

  exists(
    path.join(pluginRoot, 'references', 'agent-roster.md')
  );
}

console.log(
  'TAC smoke tests passed: roles, skills, manifests, and both plugin adapters.'
);
