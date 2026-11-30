// Claude Code plugin adapter: core/ -> installable plugin directory.
import fs from 'node:fs';
import path from 'node:path';

const q = (s) => JSON.stringify(s);
export const target = 'claude-code';

export function build({ coreDir, adapterDir, outDir, version }) {
  const pluginRoot = path.join(outDir, 'lx-congress');
  const reg = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();

  for (const dir of [
    '.claude-plugin',
    'agents',
    'skills/run',
    'skills/tac',
    'skills/tac-congress',
    'skills/tac-shoura',
    'skills/tac-authority',
    'skills/tac-veto',
    'references',
    'templates',
    'scripts',
  ]) {
    fs.mkdirSync(path.join(pluginRoot, dir), { recursive: true });
  }

  const manifest = {
    name: 'lx-congress',
    displayName: 'LX Congress',
    description:
      'Multi-agent software engineering governance: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
    version,
    author: { name: 'Mohammed Elrefai' },
  };
  fs.writeFileSync(path.join(pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(
    path.join(pluginRoot, 'README.md'),
    [
      '# LX Congress',
      '',
      'A native Claude Code plugin for multi-agent software engineering governance.',
      '',
      '## Load locally',
      '',
      '```bash',
      'claude --plugin-dir ./lx-congress  # when extracted from the plugin ZIP',
      '# or: claude --plugin-dir ./dist/claude-code/lx-congress  # from the source repository',
      '```',
      '',
      '## Invoke',
      '',
      '- `/lx-congress:tac <idea>` — primary full workflow.',
      '- `/lx-congress:run <idea>` — backward-compatible full workflow alias.',
      '- `/lx-congress:tac-congress` — advisory Congress consultation only.',
      '- `/lx-congress:tac-shoura` — advisory Shoura consultation only.',
      '- `/lx-congress:tac-authority` — consult Authority Manager only.',
      '- `/lx-congress:tac-veto <ID> ...` — explicit Presidential override.',
      '',
      'The plugin bundles skills, role prompts, references, templates, and runtime. Read-only work stays in chat. Project records require explicit authorization.',
      '',
    ].join('\n')
  );
  const mainSkill = fs.readFileSync(path.join(adapterDir, 'SKILL.md'), 'utf8');
  fs.writeFileSync(path.join(pluginRoot, 'skills', 'run', 'SKILL.md'), mainSkill);
  fs.writeFileSync(
    path.join(pluginRoot, 'skills', 'tac', 'SKILL.md'),
    mainSkill.replace('name: run', 'name: tac', 1).replace('# LX Congress', '# TAC — The Authority Congress', 1)
  );
  const directSkills = {
    'tac-congress': [
      'Congress consultation',
      'Keep one Congress discussion active across chat turns. Ask probing questions and collect answers until the President asks to finalize. Dispatch the five Congress agents independently. Require evidence, assumption checks, alternatives, concrete failure paths, and what would change each view. Ask before sharing peer reports; `start` approves cross-review only. Challenge disagreements without forcing consensus. Discuss and revise the recommendation with the President. Do not call Shoura or Authority. At finalization, save one Markdown report with the request, Q&A, opinions, evidence, assumptions, alternatives, disagreements, risks, and recommendation; show its path and contents. Never implement.',
    ],
    'tac-shoura': [
      'Shoura consultation',
      'Keep one Shoura review active across chat turns. Ask probing questions and collect answers until the President asks to finalize. Dispatch the four Shoura agents independently. Require evidence, assumption checks, alternatives, threat paths, failure behavior, and reversibility. Ask before sharing peer reports; `start` approves cross-review only. Preserve dissent. Discuss and revise findings with the President. Do not call Congress or Authority. At finalization, save one Markdown report with the proposal, Q&A, reviews, evidence, blockers, dissent, and outcome; show its path and contents. Never implement.',
    ],
    'tac-authority': [
      'Authority Manager consultation',
      'Keep the advice discussion active across chat turns. Ask probing questions and collect answers until the President asks to finalize. Consult only lx-authority-manager. Assess alternatives, critical path, dependencies, recovery, staffing, and validation evidence. Discuss and revise the execution advice with the President. At finalization, save one Markdown report with the request, Q&A, strategy, decomposition, ownership, risks, and sequencing. Do not spawn Developers or QA, implement, or change state.',
    ],
    'tac-veto': [
      'Presidential veto',
      'Discuss the exact override and reason across chat turns until the President confirms. Then save one Markdown veto report and show its path and contents. Never infer approval or change implementation files.',
    ],
  };
  for (const [name, [title, body]] of Object.entries(directSkills)) {
    fs.writeFileSync(
      path.join(pluginRoot, 'skills', name, 'SKILL.md'),
      `---\nname: ${name}\ndescription: ${title}.\n---\n\n# ${title}\n\n${body}\n`
    );
  }

  for (const f of fs.readdirSync(path.join(coreDir, 'workflow')))
    fs.copyFileSync(path.join(coreDir, 'workflow', f), path.join(pluginRoot, 'references', f));
  fs.copyFileSync(
    path.join(coreDir, 'shared', 'agent-roster.md'),
    path.join(pluginRoot, 'references', 'agent-roster.md')
  );
  for (const f of fs.readdirSync(path.join(coreDir, 'templates')))
    fs.copyFileSync(path.join(coreDir, 'templates', f), path.join(pluginRoot, 'templates', f));
  for (const f of ['lx.mjs', 'guard.mjs'])
    fs.copyFileSync(path.join(coreDir, 'runtime', f), path.join(pluginRoot, 'scripts', f));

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
      '---',
      '',
    ].join('\n');
    const file = path.join(pluginRoot, 'agents', `lx-${r.id}.md`);
    fs.writeFileSync(
      file,
      `${fm}${body}\n\n${contract}\n\n## Claude file authorization\n\nOnly write project files after explicit Presidential authorization. This rule applies to every mode and overrides output-file requirements. Without authorization, return the report in your response and continue without records.\n\n## Claude in-memory mode\n\nFor READ_ONLY work, do not require OUTPUT_FILE. Return the report directly in your response using the required decision and findings structure.\n`
    );
    written.push(path.relative(outDir, file));
  }

  return { pluginRoot, agents: written.length };
}
