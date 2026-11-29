// Codex adapter: generates a Codex-compatible plugin plus project agent templates.
import fs from 'node:fs';
import path from 'node:path';
export const target = 'codex';

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, ent.name), b = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}

export function build({ coreDir, adapterDir, outDir }) {
  const pluginRoot = path.join(outDir, 'lx-congress');
  const reg = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();
  const roster = fs.readFileSync(path.join(coreDir, 'shared', 'agent-roster.md'), 'utf8');
  fs.mkdirSync(path.join(pluginRoot, '.codex-plugin'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'references'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'codex-agents'), { recursive: true });

  const manifest = {
    name: 'lx-congress', version: '1.0.0',
    description: 'Multi-agent engineering governance: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
    skills: './skills/'
  };
  fs.writeFileSync(path.join(pluginRoot, '.codex-plugin', 'plugin.json'), JSON.stringify(manifest, null, 2) + '\n');
  for (const skill of fs.readdirSync(path.join(adapterDir, 'skills'))) copyDir(path.join(adapterDir, 'skills', skill), path.join(pluginRoot, 'skills', skill));
  fs.writeFileSync(path.join(pluginRoot, 'references', 'agent-roster.md'), roster);
  for (const f of fs.readdirSync(path.join(coreDir, 'workflow'))) fs.copyFileSync(path.join(coreDir, 'workflow', f), path.join(pluginRoot, 'references', f));
  for (const f of fs.readdirSync(path.join(coreDir, 'templates'))) fs.copyFileSync(path.join(coreDir, 'templates', f), path.join(pluginRoot, 'templates', f));
  for (const f of ['lx.mjs', 'guard.mjs']) fs.copyFileSync(path.join(coreDir, 'runtime', f), path.join(pluginRoot, 'scripts', f));

  for (const role of reg.roles) {
    const body = fs.readFileSync(path.join(coreDir, 'roles', `${role.id}.md`), 'utf8').trim();
    const instructions = `${body}\n\n${contract}\n\n${role.authority === 'congress' ? 'You are a Congress member. Analyze and vote independently.' : role.authority === 'shoura' ? 'You are a Shoura reviewer. Review independently and identify blockers.' : role.id === 'authority-manager' ? 'You are the Authority Manager. Coordinate exactly four separate Developer instances in the full workflow and one independent QA Engineer.' : role.id === 'developer' ? 'You are one of four separate Developer instances in the full workflow. Implement only your assigned, non-overlapping workstream.' : 'You are the independent QA Engineer. Run real tests and record evidence.'}`;
    const toml = [
      `name = ${JSON.stringify(`lx-${role.id}`)}`,
      `description = ${JSON.stringify(role.description)}`,
      `developer_instructions = ${JSON.stringify(instructions)}`,
      ''
    ].join('\n');
    fs.writeFileSync(path.join(pluginRoot, 'codex-agents', `${role.id}.toml`), toml);
  }

  fs.writeFileSync(path.join(pluginRoot, 'README.md'), [
    '# LX Congress for Codex', '',
    'This package includes the Codex skill. Install the project-scoped named agents and runtime with the repository installer before using the complete 5/4/6 workflow.', '',
    '```powershell', '.\scripts\install-codex.ps1 -TargetPath .', '```', '',
    'Then start Codex in the target project and invoke `$tac`. `$lx-congress` remains as a backward-compatible alias. Direct advisory commands: `$tac-congress`, `$tac-shoura`, `$tac-authority`; explicit Presidential override: `$tac-veto`.', '',
    'The plugin manifest registers the skill; the installer places the 12 custom agent definitions under `.codex/agents/` because Codex discovers project-scoped custom agents there.', '',
    'Full workflow: 5 Congress + 4 Shoura + 6 The Authority = 15 subagent instances. Peak concurrent subagents: 6.', ''
  ].join('\n'));
  return { pluginRoot, agents: reg.roles.length };
}
