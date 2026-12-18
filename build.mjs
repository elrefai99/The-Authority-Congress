#!/usr/bin/env node
// LX Congress generator: core/ + adapters/<target>/ -> dist/<target>/ (native plugin)
// Usage: node build.mjs [--target claude-code|codex|antigravity|cursor]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const coreDir = path.join(here, 'core');
const version = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version;

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, ent.name);
    const to = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

const argv = process.argv.slice(2);
const ti = argv.indexOf('--target');
const available = fs
  .readdirSync(path.join(here, 'adapters'))
  .filter((n) => fs.existsSync(path.join(here, 'adapters', n, 'adapter.mjs')));
const targets = ti >= 0 ? [argv[ti + 1]] : available;

// Validate the registry against the role files so drift is caught at build time.
const reg = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
const ids = new Set(reg.roles.map((r) => r.id));
for (const f of fs.readdirSync(path.join(coreDir, 'roles'))) {
  const id = f.replace(/\.md$/, '');
  if (!ids.has(id)) throw new Error(`core/roles/${f} has no entry in roles.json`);
}
for (const id of ids)
  if (!fs.existsSync(path.join(coreDir, 'roles', `${id}.md`)))
    throw new Error(`roles.json lists ${id} but core/roles/${id}.md is missing`);

for (const t of targets) {
  if (!available.includes(t)) throw new Error(`no adapter for "${t}". Available: ${available.join(', ')}`);
  const mod = await import(pathToFileURL(path.join(here, 'adapters', t, 'adapter.mjs')).href);
  const outDir = path.join(here, 'dist', t);
  fs.rmSync(outDir, { recursive: true, force: true }); // only our own generated output
  const res = mod.build({ coreDir, adapterDir: path.join(here, 'adapters', t), outDir, version });
  fs.copyFileSync(path.join(here, 'LICENSE'), path.join(res.pluginRoot, 'LICENSE'));
  fs.copyFileSync(
    path.join(coreDir, 'shared', 'adapter-capabilities.json'),
    path.join(res.pluginRoot, 'references', 'adapter-capabilities.json')
  );
  fs.copyFileSync(path.join(coreDir, 'governance.json'), path.join(res.pluginRoot, 'references', 'governance.json'));
  if (t !== 'claude-code') {
    const roles = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8')).roles;
    const skillRoles = {
      tac: roles.map((role) => role.id),
      'tac-congress': roles.filter((role) => role.authority === 'congress').map((role) => role.id),
      'tac-shoura': roles.filter((role) => role.authority === 'shoura').map((role) => role.id),
      'tac-authority': ['authority-manager'],
    };
    for (const [name, roleIds] of Object.entries(skillRoles)) {
      const skillRoot = path.join(res.pluginRoot, 'skills', name);
      copyDir(path.join(res.pluginRoot, 'references'), path.join(skillRoot, 'references'));
      copyDir(path.join(res.pluginRoot, 'templates'), path.join(skillRoot, 'templates'));
      copyDir(path.join(res.pluginRoot, 'scripts'), path.join(skillRoot, 'scripts'));
      const roleRoot = path.join(skillRoot, 'references', 'roles');
      fs.mkdirSync(roleRoot, { recursive: true });
      for (const roleId of roleIds) {
        fs.copyFileSync(path.join(res.pluginRoot, 'agents', `${roleId}.md`), path.join(roleRoot, `${roleId}.md`));
      }
    }
  }
  const packageDir = path.join(here, 'plugins', t, 'lx-congress');
  fs.rmSync(packageDir, { recursive: true, force: true });
  fs.cpSync(res.pluginRoot, packageDir, { recursive: true });
  console.log(`built ${t}: ${res.agents} agents -> ${path.relative(here, res.pluginRoot)}`);
}
