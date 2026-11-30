// Claude Code plugin adapter: core/ -> installable plugin directory.
import fs from 'node:fs';
import path from 'node:path';

const q = (s) => JSON.stringify(s);
export const target = 'claude-code';

export function build({ coreDir, adapterDir, outDir, version }) {
  const pluginRoot = path.join(outDir, 'lx-congress');
  const reg = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();

  for (const dir of ['.claude-plugin', 'agents', 'skills/run', 'skills/tac', 'skills/tac-congress', 'skills/tac-shoura', 'skills/tac-authority', 'skills/tac-veto', 'references', 'templates', 'scripts']) {
    fs.mkdirSync(path.join(pluginRoot, dir), { recursive: true });
  }

  const manifest = {
    name: 'lx-congress',
    displayName: 'LX Congress',
    description: 'Multi-agent software engineering governance: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
    version,
    author: { name: 'Mohammed Elrefai' },
  };
  fs.writeFileSync(path.join(pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(path.join(pluginRoot, 'README.md'), [
    '# LX Congress', '',
    'A native Claude Code plugin for multi-agent software engineering governance.', '',
    '## Load locally', '',
    '```bash',
    'claude --plugin-dir ./lx-congress  # when extracted from the plugin ZIP',
    '# or: claude --plugin-dir ./dist/claude-code/lx-congress  # from the source repository',
    '```', '',
    '## Invoke', '',
    '- `/lx-congress:tac <idea>` — primary full workflow.',
    '- `/lx-congress:run <idea>` — backward-compatible full workflow alias.',
    '- `/lx-congress:tac-congress` — advisory Congress consultation only.',
    '- `/lx-congress:tac-shoura` — advisory Shoura consultation only.',
    '- `/lx-congress:tac-authority` — consult Authority Manager only.',
    '- `/lx-congress:tac-veto <ID> ...` — explicit Presidential override.', '',
    'The plugin bundles skills, role prompts, references, templates, and runtime. Read-only work stays in chat. Project records require explicit authorization.', ''
  ].join('\n'));
  const mainSkill = fs.readFileSync(path.join(adapterDir, 'SKILL.md'), 'utf8');
  fs.writeFileSync(path.join(pluginRoot, 'skills', 'run', 'SKILL.md'), mainSkill);
  fs.writeFileSync(path.join(pluginRoot, 'skills', 'tac', 'SKILL.md'), mainSkill.replace('name: run', 'name: tac', 1).replace('# LX Congress', '# TAC — The Authority Congress', 1));
  const directSkills = {
    'tac-congress': ['Congress consultation', 'Consult the five Congress agents only: lx-product-analyst, lx-software-architect, lx-senior-engineer, lx-security-reliability, and lx-devils-advocate. Return independent opinions and synthesize them. Advisory only: no proposal, formal round, vote, tally, state transition, Shoura, Authority, or implementation.'],
    'tac-shoura': ['Shoura consultation', 'Consult the four Shoura agents only: lx-architecture-reviewer, lx-code-quality-reviewer, lx-security-reviewer, and lx-feasibility-reviewer. Return findings and blockers. Advisory only: no formal round, vote, tally, state transition, Congress, Authority, or implementation.'],
    'tac-authority': ['Authority Manager consultation', 'Consult only lx-authority-manager for execution strategy, task decomposition, ownership, risks, and sequencing. Advisory only: do not spawn Developers or QA, edit files, implement, or change workflow state.'],
    'tac-veto': ['Presidential veto', 'Only on explicit Presidential instruction, record the override in chat. Run the packaged runtime only if the President also authorizes file creation. Never create or require project files, guess missing values, or use a project-local runtime.']
  };
  for (const [name, [title, body]] of Object.entries(directSkills)) {
    fs.writeFileSync(path.join(pluginRoot, 'skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${title}.\n---\n\n# ${title}\n\n${body}\n`);
  }

  for (const f of fs.readdirSync(path.join(coreDir, 'workflow'))) fs.copyFileSync(path.join(coreDir, 'workflow', f), path.join(pluginRoot, 'references', f));
  fs.copyFileSync(path.join(coreDir, 'shared', 'agent-roster.md'), path.join(pluginRoot, 'references', 'agent-roster.md'));
  for (const f of fs.readdirSync(path.join(coreDir, 'templates'))) fs.copyFileSync(path.join(coreDir, 'templates', f), path.join(pluginRoot, 'templates', f));
  for (const f of ['lx.mjs', 'guard.mjs']) fs.copyFileSync(path.join(coreDir, 'runtime', f), path.join(pluginRoot, 'scripts', f));

  const written = [];
  for (const r of reg.roles) {
    const acc = reg.access[r.access];
    if (!acc) throw new Error(`role ${r.id}: unknown access profile ${r.access}`);
    const body = fs.readFileSync(path.join(coreDir, 'roles', `${r.id}.md`), 'utf8').trim();
    const hookCmd = `node "${'${CLAUDE_PLUGIN_ROOT}'}/scripts/guard.mjs" ${acc.guard}`;
    const fm = [
      '---',
      `name: lx-${r.id}`,
      `description: ${q(r.description)}`,
      `tools: ${acc.tools}`,
      `model: ${r.model}`,
      `maxTurns: ${r.maxTurns}`,
      'hooks:',
      '  PreToolUse:',
      '    - matcher: "Write|Edit|NotebookEdit"',
      '      hooks:',
      '        - type: command',
      `          command: ${q(hookCmd)}`,
      '---', ''
    ].join('\n');
    const file = path.join(pluginRoot, 'agents', `lx-${r.id}.md`);
    fs.writeFileSync(file, `${fm}${body}\n\n${contract}\n\n## Claude file authorization\n\nOnly write project files after explicit Presidential authorization. This rule applies to every mode and overrides output-file requirements. Without authorization, return the report in your response and continue without records.\n\n## Claude in-memory mode\n\nFor READ_ONLY work, do not require OUTPUT_FILE. Return the report directly in your response using the required decision and findings structure.\n`);
    written.push(path.relative(outDir, file));
  }

  return { pluginRoot, agents: written.length };
}
