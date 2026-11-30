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
    fs.writeFileSync(
      path.join(pluginRoot, 'agents', `${role.id}.md`),
      `${source}\n\n${contract}\n\n## Codex file authorization\n\nOnly write files when the President explicitly authorizes file creation. This rule applies to every MODE and overrides the Output file, Reply, and Scope requirements above. Without authorization, do not create project files or require OUTPUT_FILE; return the role report in your response and continue when records are missing.\n\n## Codex in-memory mode\n\nWhen MODE is READ_ONLY, return the role report directly in your response using the same decision and findings structure. Do not create project files or require OUTPUT_FILE.\n`
    );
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
      'Full workflow: 5 Congress + 4 Shoura + 6 The Authority = 15 role instances. Approval thresholds remain 3/5 and 3/4. The President retains final authority and veto.',
      '',
      'See the repository README for platform-specific legacy cleanup commands.',
      '',
    ].join('\n')
  );
  return { pluginRoot, agents: registry.roles.length };
}
