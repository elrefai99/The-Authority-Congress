#!/usr/bin/env node
// LX Congress write guard. Runs as a PreToolUse hook (matcher: Write|Edit|NotebookEdit)
// declared in each agent's frontmatter. Exit 2 blocks the tool call.
//   guard.mjs records    analysts, reviewers, manager, QA: may only CREATE new files under .lx-congress/records/proposals/
//   guard.mjs developer  developers: may edit project files; protected zones below are blocked
// Fails closed: if the hook input cannot be understood, the write is blocked.
import fs from 'node:fs';
import path from 'node:path';

const profile = process.argv[2] || 'records';
const developerProfile = /^developer-[1-4]$/.test(profile);
function block(msg) {
  process.stderr.write(`LX guard: ${msg}\n`);
  process.exit(2);
}

let input;
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
} catch {
  block('could not parse hook input; blocking write');
}

const tool = input.tool_name || '';
const ti = input.tool_input || {};
const target = ti.file_path || ti.notebook_path || ti.path;
if (!target) process.exit(0); // not a file write we understand (e.g. other tool); nothing to guard

const root = fs.realpathSync(path.resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()));
let abs = path.resolve(root, target);
const within = (child, parent) => {
  const r = path.relative(parent, child);
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
};
const containsSymlink = (targetPath) => {
  const relative = path.relative(root, targetPath);
  let current = root;
  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) return true;
    } catch {
      break;
    }
  }
  return false;
};

let existing = abs;
while (!fs.existsSync(existing)) {
  const parent = path.dirname(existing);
  if (parent === existing) block('could not resolve target path; blocking write');
  existing = parent;
}
abs = path.resolve(fs.realpathSync(existing), path.relative(existing, abs));
if (!within(abs, root)) block('target resolves outside the project root; blocking write');

const lx = path.join(root, '.lx-congress');
const records = path.join(lx, 'records', 'proposals');
const keys = path.join(lx, 'keys');
const orchestratorOnly = (p) => /(^|[\\/])(state\.json|history\.md)$/.test(p) || /[\\/]presidential[\\/]/.test(p);

if (within(abs, keys)) block('TAC integrity keys are protected from agent writes');

if (within(abs, lx)) {
  if (!within(abs, records))
    block(`writes under .lx-congress/ are limited to records/proposals/ (${path.relative(root, abs)})`);
  if (orchestratorOnly(abs))
    block(`${path.basename(abs)} is orchestrator-owned; agents must not write state, history or presidential records`);
  if (tool === 'Edit' || tool === 'NotebookEdit')
    block('existing records are immutable; create a new file instead of editing');
  if (fs.existsSync(abs)) block(`record already exists and must not be overwritten: ${path.relative(root, abs)}`);
  if (developerProfile && !/[\\/]authority[\\/]/.test(abs))
    block('developers may only create records under the proposal authority/ directory');
  process.exit(0);
}

if (within(abs, path.join(root, '.claude', 'agents')) || within(abs, path.join(root, '.claude', 'lx-congress'))) {
  block('LX Congress agent definitions and runtime are protected from agent edits');
}

if (developerProfile) {
  if (containsSymlink(path.resolve(root, target))) block('developers may not write through symbolic links');
  const proposals = path.join(lx, 'records', 'proposals');
  let assignments = [];
  if (fs.existsSync(proposals)) {
    for (const name of fs.readdirSync(proposals)) {
      const stateFile = path.join(proposals, name, 'state.json');
      try {
        const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        assignments.push(...(state.tasks || []).filter((task) => task.owner === profile && task.status === 'IN_PROGRESS').map((task) => ({ id: name, files: task.files })));
      } catch {
        continue;
      }
    }
  }
  if (assignments.length !== 1) block(`${profile} needs exactly one active task assignment`);
  const owned = assignments[0].files.map((file) => {
    let resolved = path.resolve(root, file);
    if (containsSymlink(resolved)) block('assigned paths may not contain symbolic links');
    let parent = resolved;
    while (!fs.existsSync(parent)) {
      const next = path.dirname(parent);
      if (next === parent) block('could not resolve assigned file path');
      parent = next;
    }
    resolved = path.resolve(fs.realpathSync(parent), path.relative(parent, resolved));
    if (!within(resolved, root)) block('assigned file resolves outside the project root');
    return resolved;
  });
  if (!owned.some((file) => within(abs, file))) block(`${profile} cannot write outside its assigned files: ${path.relative(root, abs)}`);
  process.exit(0);
}

if (profile === 'records')
  block(
    `this role may not modify project files (${path.relative(root, abs)}); it may only create findings under .lx-congress/records/proposals/`
  );
process.exit(0);
