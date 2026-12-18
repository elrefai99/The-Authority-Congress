import fs from 'node:fs';
import path from 'node:path';
export const target = 'antigravity';
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const item of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, item.name),
      to = path.join(dst, item.name);
    if (item.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}
export function build({ coreDir, adapterDir, outDir, version }) {
  const root = path.resolve(adapterDir, '../..');
  const pluginRoot = path.join(outDir, 'lx-congress');
  const roles = JSON.parse(fs.readFileSync(path.join(coreDir, 'roles.json'), 'utf8'));
  for (const dir of ['.antigravity-plugin', 'agents', 'references', 'scripts', 'skills', 'templates', 'assets'])
    fs.mkdirSync(path.join(pluginRoot, dir), { recursive: true });
  fs.writeFileSync(
    path.join(pluginRoot, '.antigravity-plugin', 'plugin.json'),
    JSON.stringify(
      {
        $schema: 'https://antigravity.google/schemas/v1/plugin.json',
        name: 'lx-congress',
        displayName: 'TAC',
        version,
        repository: 'https://github.com/elrefai99/The-Authority-Congress',
        description:
          'Self-contained governance workflow: Congress proposes, Shoura reviews, The Authority executes, and the President decides.',
        logo: 'assets/authority-congress-horizontal-2400.png',
        suggestedPrompts: [
          '/tac review this proposal',
          '/tac-congress analyze this plan',
          '/tac-shoura review this plan',
        ],
        author: { name: 'Mohammed Elrefai' },
        license: 'Apache-2.0',
      },
      null,
      2
    ) + '\n'
  );
  const sourceSkills = path.join(root, 'adapters', 'codex', 'skills');
  for (const name of fs.readdirSync(sourceSkills))
    copyDir(path.join(sourceSkills, name), path.join(pluginRoot, 'skills', name));
  for (const name of fs.readdirSync(path.join(pluginRoot, 'skills'))) {
    const skill = path.join(pluginRoot, 'skills', name, 'SKILL.md');
    let text = fs.readFileSync(skill, 'utf8').replaceAll('TAC for Codex', 'TAC for Antigravity');
    text = text.replace(
      "Use native Codex subagents when available. Read each role prompt from the plugin package and include it in that subagent's task. Spawn a separate subagent for each role. If subagents are unavailable, report the limitation; never simulate roles or votes.",
      "Use Antigravity plugin agents as native subagents. Read each bundled role prompt and include it in that agent's task. Spawn a separate agent for each role. If subagents are unavailable, report the limitation; never simulate roles or votes."
    );
    text = text.replaceAll('native subagent', 'Antigravity subagent');
    fs.writeFileSync(skill, text);
  }
  for (const folder of ['workflow'])
    for (const name of fs.readdirSync(path.join(coreDir, folder)))
      fs.copyFileSync(path.join(coreDir, folder, name), path.join(pluginRoot, 'references', name));
  fs.copyFileSync(
    path.join(coreDir, 'shared', 'agent-roster.md'),
    path.join(pluginRoot, 'references', 'agent-roster.md')
  );
  for (const name of fs.readdirSync(path.join(coreDir, 'templates')))
    fs.copyFileSync(path.join(coreDir, 'templates', name), path.join(pluginRoot, 'templates', name));
  for (const name of ['lx.mjs', 'guard.mjs', 'compliance.mjs'])
    fs.copyFileSync(path.join(coreDir, 'runtime', name), path.join(pluginRoot, 'scripts', name));
  const contract = fs.readFileSync(path.join(coreDir, 'shared', 'output-contract.md'), 'utf8').trim();
  for (const role of roles.roles) {
    const model = role.model === 'opus' ? 'pro' : role.model === 'sonnet' ? 'flash' : 'inherit';
    const prompt = fs.readFileSync(path.join(coreDir, 'roles', `${role.id}.md`), 'utf8').trim();
    const meta = [
      `name: ${role.id}`,
      `description: ${JSON.stringify(role.description)}`,
      `model: ${model}`,
      'mainAgent: false',
      'subagent: true',
      'commandExecutionPolicy: sandbox',
    ].join('\n');
    fs.writeFileSync(
      path.join(pluginRoot, 'agents', `${role.id}.md`),
      `---\n${meta}\n---\n\n${prompt}\n\n${contract}\n\n## File authorization and read-only mode\n\nCreate project files only after the President explicitly authorizes file creation. This rule applies in every mode and overrides OUTPUT_FILE. In READ_ONLY mode, or without authorization, return the role report in your response, do not create files or require OUTPUT_FILE, and continue when records are unavailable.\n`
    );
  }
  fs.copyFileSync(
    path.join(root, 'assets', 'authority-congress-horizontal-2400.png'),
    path.join(pluginRoot, 'assets', 'authority-congress-horizontal-2400.png')
  );
  fs.writeFileSync(
    path.join(pluginRoot, 'README.md'),
    '# TAC for Antigravity\n\nSelf-contained skills, subagents, references, templates, and runtime. Read-only work stays in chat; file records require explicit authorization.\n'
  );
  return { pluginRoot, agents: roles.roles.length };
}
