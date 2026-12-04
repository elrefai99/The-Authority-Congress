import fs from 'node:fs';
import path from 'node:path';
export const target = 'codex';

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, ent.name),
      to = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

export function build({ coreDir, adapterDir, outDir, version }) {
  const pluginRoot = path.join(outDir, 'lx-congress');
  const registry = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();
  const skillRoles = {
    tac: registry.roles.map((role) => role.id),
    'tac-congress': registry.roles.filter((role) => role.authority === 'congress').map((role) => role.id),
    'tac-shoura': registry.roles.filter((role) => role.authority === 'shoura').map((role) => role.id),
    'tac-authority': ['authority-manager'],
  };
  const manifest = {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: 'lx-congress',
    version,
    description:
      'Multi-agent engineering governance: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
    author: { name: 'Mohammed Elrefai' },
    repository: 'https://github.com/OWNER/REPO',
    license: 'MIT',
    keywords: ['codex', 'multi-agent', 'software-engineering', 'governance'],
  };
  fs.mkdirSync(path.join(pluginRoot, '.codex-plugin'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'skills'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'references'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(pluginRoot, 'agents'), { recursive: true });
  fs.writeFileSync(path.join(pluginRoot, 'plugin.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(
    path.join(pluginRoot, '.codex-plugin', 'plugin.json'),
    `${JSON.stringify(
      {
        name: manifest.name,
        version,
        description: manifest.description,
        skills: './skills/',
      },
      null,
      2
    )}\n`
  );

  for (const skill of fs.readdirSync(path.join(adapterDir, 'skills'))) {
    copyDir(path.join(adapterDir, 'skills', skill), path.join(pluginRoot, 'skills', skill));
  }
  fs.copyFileSync(
    path.join(coreDir, 'shared', 'agent-roster.md'),
    path.join(pluginRoot, 'references', 'agent-roster.md')
  );
  fs.copyFileSync(
    path.join(coreDir, 'shared', 'output-contract.md'),
    path.join(pluginRoot, 'references', 'output-contract.md')
  );
  fs.copyFileSync(
    path.join(coreDir, 'governance.json'),
    path.join(pluginRoot, 'references', 'governance.json')
  );
  for (const folder of ['workflow']) {
    for (const file of fs.readdirSync(path.join(coreDir, folder))) {
      fs.copyFileSync(path.join(coreDir, folder, file), path.join(pluginRoot, 'references', file));
    }
  }
  for (const file of fs.readdirSync(path.join(coreDir, 'templates'))) {
    fs.copyFileSync(path.join(coreDir, 'templates', file), path.join(pluginRoot, 'templates', file));
  }
  for (const file of fs.readdirSync(path.join(coreDir, 'runtime'))) {
    fs.copyFileSync(path.join(coreDir, 'runtime', file), path.join(pluginRoot, 'scripts', file));
  }
  for (const role of registry.roles) {
    const source = fs.readFileSync(path.join(coreDir, 'roles', `${role.id}.md`), 'utf8').trim();
    const prompt = `${source}\n\n${contract}\n`;
    fs.writeFileSync(path.join(pluginRoot, 'agents', `${role.id}.md`), prompt);
  }
  for (const [skill, roleIds] of Object.entries(skillRoles)) {
    const skillRoot = path.join(pluginRoot, 'skills', skill);
    copyDir(path.join(pluginRoot, 'references'), path.join(skillRoot, 'references'));
    copyDir(path.join(pluginRoot, 'templates'), path.join(skillRoot, 'templates'));
    copyDir(path.join(pluginRoot, 'scripts'), path.join(skillRoot, 'scripts'));
    fs.mkdirSync(path.join(skillRoot, 'references', 'roles'), { recursive: true });
    for (const roleId of roleIds) {
      fs.copyFileSync(
        path.join(pluginRoot, 'agents', `${roleId}.md`),
        path.join(skillRoot, 'references', 'roles', `${roleId}.md`)
      );
    }
  }
  fs.writeFileSync(
    path.join(pluginRoot, 'README.md'),
    [
      '# TAC for Codex',
      '',
      'Install this plugin from the LX Congress marketplace. TAC bundles its skills, role prompts, governance references, templates, and runtime. It does not require project-local agent or skill installation.',
      '',
      'Read-only workflows stay in the conversation and do not create or require project-local records. For persistent reports, get explicit authorization before creating files.',
      '',
      'Full workflow: 5 Congress + 4 Shoura + 6 The Authority = 15 role instances. Approval thresholds are 3/5 for Congress and unanimous 4/4 for Shoura. The President retains final authority and veto.',
      '',
      'See the repository README for platform-specific legacy cleanup commands.',
      '',
    ].join('\n')
  );
  return { pluginRoot, agents: registry.roles.length };
}
