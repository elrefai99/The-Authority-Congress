// Claude Code plugin adapter: core/ -> installable plugin directory.
import fs from 'node:fs';
import path from 'node:path';

const q = (s) => JSON.stringify(s);
export const target = 'claude-code';

export function build({ coreDir, adapterDir, outDir }) {
  const pluginRoot = path.join(outDir, 'lx-congress');
  const reg = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();

  for (const dir of ['.claude-plugin', 'agents', 'skills/run', 'references', 'templates', 'scripts']) {
    fs.mkdirSync(path.join(pluginRoot, dir), { recursive: true });
  }

  const manifest = {
    name: 'lx-congress',
    displayName: 'LX Congress',
    description: 'Multi-agent software engineering governance: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
    version: '1.0.0',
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
    '- `/lx-congress:run init` — initialize the current project after reviewing the proposed write.',
    '- `/lx-congress:run <idea>` — start a proposal.',
    '- `/lx-congress:run status [ID]` — inspect workflow state.', '',
    'The plugin installs its own skill and namespaced agents. Project records are stored under `.lx-congress/`.', ''
  ].join('\n'));
  fs.copyFileSync(path.join(adapterDir, 'SKILL.md'), path.join(pluginRoot, 'skills', 'run', 'SKILL.md'));

  for (const f of fs.readdirSync(path.join(coreDir, 'workflow'))) fs.copyFileSync(path.join(coreDir, 'workflow', f), path.join(pluginRoot, 'references', f));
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
    fs.writeFileSync(file, `${fm}${body}\n\n${contract}\n`);
    written.push(path.relative(outDir, file));
  }

  return { pluginRoot, agents: written.length };
}
