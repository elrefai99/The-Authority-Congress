#!/usr/bin/env node
// LX Congress runtime helper. Zero dependencies, Node 18+.
// Deterministic jobs only: real timestamps, numbering, state machine, vote tally, evidence checks.
// Judgment stays with the agents; this script never decides what a finding means.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const SELF_DIR = path.dirname(SELF);

// ---------- helpers ----------
function die(msg, code = 1) {
  process.stderr.write(`lx: ${msg}\n`);
  process.exit(code);
}
function out(obj) {
  process.stdout.write((typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2)) + '\n');
}

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || (next.startsWith('--') && next !== '-')) flags[key] = true;
      else {
        flags[key] = next;
        i++;
      }
    } else pos.push(a);
  }
  return { pos, flags };
}

function findRoot() {
  if (process.env.LX_ROOT) return path.resolve(process.env.LX_ROOT);
  if (process.env.CLAUDE_PROJECT_DIR) return path.resolve(process.env.CLAUDE_PROJECT_DIR);
  let dir = process.cwd();
  for (; ;) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return process.cwd();
    dir = up;
  }
}
const ROOT = findRoot();
const LX_DIR = path.join(ROOT, '.lx-congress');
const PROPOSALS = path.join(LX_DIR, 'records', 'proposals');
const ROLE_PROMPTS = path.resolve(SELF_DIR, '..', 'agents');

const pad = (n, w = 2) => String(n).padStart(w, '0');

function isoNow() {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  const offStr = `${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  let tz = 'unknown';

  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  } catch {
    /* keep unknown */
  }
  return {
    iso: local + offStr,
    tz: `${tz} (UTC${offStr})`,
  };
}

function uuidV7() {
  const bytes = randomBytes(16);
  let ms = BigInt(Date.now());
  for (let i = 5; i >= 0; i--) {
    bytes[i] = Number(ms & 0xffn);
    ms >>= 8n;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const CONGRESS = [
  'product-analyst',
  'software-architect',
  'senior-engineer',
  'security-reliability',
  'devils-advocate',
];
const SHOURA = ['architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer'];
const TIERS = {
  simple: { congress: [], shoura: [], developers: 1 },
  medium: {
    congress: ['software-architect', 'senior-engineer', 'devils-advocate'],
    shoura: ['architecture-reviewer', 'code-quality-reviewer'],
    developers: 2,
  },
  complex: { congress: CONGRESS, shoura: SHOURA, developers: 4 },
};
const VOTES = {
  congress: ['APPROVE', 'REJECT'],
  shoura: ['APPROVE', 'REQUEST_REVISION', 'REJECT'],
};

const TRANSITIONS = {
  DRAFT: ['CONGRESS_DELIBERATION'],
  CONGRESS_DELIBERATION: ['CONGRESS_VOTING'],
  CONGRESS_VOTING: ['CONGRESS_REJECTED', 'SHOURA_REVIEW'],
  CONGRESS_REJECTED: ['CONGRESS_DELIBERATION'],
  SHOURA_REVIEW: ['SHOURA_VOTING'],
  SHOURA_VOTING: ['SHOURA_APPROVED', 'SHOURA_REJECTED'],
  SHOURA_REJECTED: ['REVISION_REQUIRED'],
  REVISION_REQUIRED: ['CONGRESS_DELIBERATION'],
  SHOURA_APPROVED: ['AUTHORITY'],
  AUTHORITY: ['QA_VALIDATION'],
  QA_VALIDATION: ['AUTHORITY_REVIEW', 'QA_FAILED'],
  QA_FAILED: ['AUTHORITY'],
  AUTHORITY_REVIEW: ['PRESIDENT_ACCEPTANCE', 'AUTHORITY'],
  PRESIDENT_ACCEPTANCE: ['COMPLETED', 'PRESIDENT_REJECTED', 'AUTHORITY', 'QA_VALIDATION'],
  PRESIDENT_REJECTED: ['EXECUTION_CANCELLED'],
  PRESIDENTIAL_OVERRIDE: [],
  EXECUTION_PAUSED: [],
  COMPLETED: [],
  EXECUTION_CANCELLED: [],
};
const TERMINAL = new Set(['COMPLETED', 'EXECUTION_CANCELLED']);
const ALL_STATES = Object.keys(TRANSITIONS);

function propDir(id) {
  if (!/^LX-\d{4}-\d{3}$/.test(id || '')) die(`invalid proposal id "${id}" (expected LX-YYYY-NNN)`);
  const d = path.join(PROPOSALS, id);
  if (!fs.existsSync(d)) die(`proposal ${id} not found under ${PROPOSALS}`);
  return d;
}
const readState = (id) => JSON.parse(fs.readFileSync(path.join(propDir(id), 'state.json'), 'utf8'));
function writeState(id, st) {
  const f = path.join(propDir(id), 'state.json');
  st.updatedAt = isoNow().iso;
  fs.writeFileSync(f + '.tmp', JSON.stringify(st, null, 2) + '\n');
  fs.renameSync(f + '.tmp', f);
}
function appendHistory(id, actor, event) {
  const f = path.join(propDir(id), 'history.md');
  fs.appendFileSync(f, `- ${isoNow().iso} | ${actor} | ${event}\n`);
}
function stateGroup(state) {
  if (state.startsWith('CONGRESS')) return 'Congress';
  if (state.startsWith('SHOURA') || state === 'REVISION_REQUIRED') return 'Shoura';
  if (['AUTHORITY', 'QA_VALIDATION', 'QA_FAILED', 'AUTHORITY_REVIEW'].includes(state)) return 'Authority';
  return 'President';
}
function collectMarkdown(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'states' ? [] : collectMarkdown(file);
    return entry.isFile() && entry.name.endsWith('.md')
      ? [{ file, name: rel(file), text: fs.readFileSync(file, 'utf8') }]
      : [];
  });
}
function writeStateRecord(id, st, ended, next) {
  const dir = path.join(propDir(id), 'states');
  fs.mkdirSync(dir, { recursive: true });
  st.taskId ||= uuidV7();
  st.stageVisits ||= {};
  st.voteRecords ||= [];
  st.reviewCount ||= 0;
  st.stateRecordCount ||= 0;
  const now = isoNow();
  const group = stateGroup(ended);
  st.stateRecordCount++;
  if (st.lastRecordGroup !== group) st.stageVisits[group] = (st.stageVisits[group] || 0) + 1;
  st.lastRecordGroup = group;
  if (['CONGRESS_VOTING', 'SHOURA_VOTING', 'AUTHORITY_REVIEW'].includes(ended)) st.reviewCount++;
  const status = st.reviewCount >= 5 ? 'close' : st.stageVisits[group] === 1 ? 'new' : 'rereview';
  const safeState = ended.toLowerCase().replaceAll('_', '-');
  const file = path.join(
    dir,
    `${now.iso.slice(0, 10)}-${st.taskId}-${String(st.stateRecordCount).padStart(3, '0')}-${safeState}-${status}.md`
  );
  const docs = collectMarkdown(propDir(id));
  const originalRequest = docs.find((doc) => /(^|\/)idea\.md$/.test(doc.name));
  const plan = docs.filter((doc) => /(^|\/)proposal-v\d+\.md$/.test(doc.name));
  const agentDocs = docs.filter((doc) => /\/(congress|shoura|revisions|authority|dispatches)\//.test(`/${doc.name}`));
  const voteRecord = JSON.stringify(st.voteRecords || [], null, 2);
  const section = (title, items) =>
    `## ${title}\n\n${items.length ? items.map((item) => `### ${item.name}\n\n${item.text.trim()}`).join('\n\n') : 'No records yet.'}\n`;
  const rolePrompts = new Map();
  for (const doc of agentDocs) {
    const role =
      doc.text
        .match(/^participants: \[([^\]]+)\]/m)?.[1]
        .split(',')[0]
        .trim() || path.basename(doc.name, '.md');
    const prompt = path.join(ROLE_PROMPTS, `${role}.md`);
    if (!rolePrompts.has(role) && fs.existsSync(prompt))
      rolePrompts.set(role, { name: `agents/${role}.md`, text: fs.readFileSync(prompt, 'utf8') });
  }
  const body = [
    `# State record: ${group}`,
    '',
    `- Date: ${now.iso} (${now.tz})`,
    `- Task ID: ${st.taskId}`,
    `- Proposal ID: ${id}`,
    `- State ended: ${ended}`,
    `- Next state: ${next}`,
    `- Status: ${status}`,
    `- Review count: ${st.reviewCount}`,
    '',
    section(
      "President's original request",
      originalRequest ? [originalRequest] : [{ name: 'Task title', text: st.title }]
    ),
    section('Full plan', plan),
    section('Agent vision and reports', [...rolePrompts.values(), ...agentDocs]),
    '## Vote total and record',
    '',
    `\`\`\`json\n${voteRecord}\n\`\`\``,
    '',
  ].join('\n');
  writeNew(file, body);
  return { file: rel(file), content: body, status };
}
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const listOf = (v) =>
  v === undefined || v === true || v === ''
    ? []
    : String(v)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

function writeNew(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, content, { flag: 'wx' });
  } catch (e) {
    if (e.code === 'EEXIST') die(`refusing to overwrite existing record: ${rel(file)}`);
    throw e;
  }
}

// ---------- commands ----------
const commands = {};

commands.now = () => out(isoNow().iso);

commands.new = ({ pos, flags }) => {
  const title = pos.join(' ').trim();
  if (!title)
    die('usage: new "<title>" [--tier simple|medium|complex] [--congress a,b] [--shoura a,b] [--developers N]');
  const tier = flags.tier === 'full' ? 'complex' : flags.tier || 'complex';
  if (!TIERS[tier]) die(`unknown tier "${tier}"`);
  const congress = flags.congress ? listOf(flags.congress) : TIERS[tier].congress;
  const shoura = flags.shoura ? listOf(flags.shoura) : TIERS[tier].shoura;
  for (const a of congress) if (!CONGRESS.includes(a)) die(`unknown congress agent "${a}"`);
  for (const a of shoura) if (!SHOURA.includes(a)) die(`unknown shoura agent "${a}"`);
  const developers = Number(flags.developers || TIERS[tier].developers);
  if (!Number.isInteger(developers) || developers < 1 || developers > 4) die('developers must be 1..4');

  const year = new Date().getFullYear();
  fs.mkdirSync(PROPOSALS, { recursive: true });
  const existing = fs
    .readdirSync(PROPOSALS)
    .filter((n) => n.startsWith(`LX-${year}-`))
    .map((n) => Number(n.slice(-3)))
    .filter(Number.isFinite);
  const id = `LX-${year}-${pad((existing.length ? Math.max(...existing) : 0) + 1, 3)}`;
  const dir = path.join(PROPOSALS, id);
  for (const sub of ['congress', 'shoura', 'revisions', 'authority', 'presidential'])
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const now = isoNow();
  const st = {
    id,
    taskId: uuidV7(),
    title,
    tier,
    state: 'DRAFT',
    version: 0,
    counters: { congress: 0, shoura: 0, revision: 0, progress: 0, overrides: 0 },
    panels: { congress, shoura, developers },
    stageVisits: {},
    reviewCount: 0,
    stateRecordCount: 0,
    voteRecords: [],
    createdAt: now.iso,
    updatedAt: now.iso,
    timezone: now.tz,
  };
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(st, null, 2) + '\n');
  fs.writeFileSync(
    path.join(dir, 'history.md'),
    `# Decision history: ${id}\n\nAppend-only. One line per state transition, override or milestone.\n\n- ${now.iso} | orchestrator | created "${title}" tier=${tier}\n`
  );
  out({ id, taskId: st.taskId, dir: rel(dir), tier, panels: st.panels });
};

commands.state = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  if (!flags.to) return out(st);
  const to = String(flags.to);
  const actor = String(flags.actor || 'orchestrator');
  const reason = flags.reason ? ` | ${flags.reason}` : '';
  if (!ALL_STATES.includes(to)) die(`unknown state ${to}`);
  const from = st.state;
  if (TERMINAL.has(from)) die(`${id} is ${from}; no further transitions`);
  let ok = (TRANSITIONS[from] || []).includes(to);
  if (from === 'DRAFT' && to === 'AUTHORITY' && st.tier === 'simple') ok = true;
  const latestVote = (panel) => [...(st.voteRecords || [])].reverse().find((record) => record.panel === panel);
  if (from === 'CONGRESS_VOTING' && to === 'SHOURA_REVIEW' && latestVote('congress')?.result !== 'PASS')
    die('Congress cannot advance without a complete passing tally');
  if (from === 'CONGRESS_VOTING' && to === 'CONGRESS_REJECTED' && latestVote('congress')?.result !== 'FAIL')
    die('Congress rejection requires a complete failing tally');
  if (from === 'SHOURA_VOTING' && to === 'SHOURA_APPROVED' && latestVote('shoura')?.result !== 'PASS')
    die('Shoura cannot approve without a complete passing tally');
  if (
    from === 'SHOURA_VOTING' &&
    to === 'SHOURA_REJECTED' &&
    !['FAIL', 'BLOCKED'].includes(latestVote('shoura')?.result)
  )
    die('Shoura revision or rejection requires a complete non-passing tally');
  if (from === 'QA_VALIDATION' && ['AUTHORITY_REVIEW', 'QA_FAILED'].includes(to)) {
    const result = st.qaRecords?.at(-1)?.result;
    if (result !== (to === 'AUTHORITY_REVIEW' ? 'PASS' : 'FAIL'))
      die(`QA transition requires a recorded ${to === 'QA_FAILED' ? 'FAIL' : 'PASS'} result`);
  }
  if (from === 'PRESIDENT_ACCEPTANCE' && to === 'COMPLETED' && flags.acceptance !== 'ACCEPT')
    die('COMPLETED requires --acceptance ACCEPT from the President');
  if (to === 'EXECUTION_PAUSED') {
    if (from === 'EXECUTION_PAUSED') die(`${id} is already paused`);
    ok = true;
    st.pausedFrom = from;
  }
  if (to === 'EXECUTION_CANCELLED') ok = true;
  if (from === 'EXECUTION_PAUSED') ok = to === st.pausedFrom || to === 'EXECUTION_CANCELLED';
  if (!ok)
    die(
      `illegal transition ${from} -> ${to}. Allowed: ${[...(TRANSITIONS[from] || []), 'EXECUTION_PAUSED', 'EXECUTION_CANCELLED'].join(', ')}. Use "override" only on explicit Presidential instruction.`
    );
  st.state = to;
  if (from === 'EXECUTION_PAUSED') delete st.pausedFrom;
  const record =
    st.pendingSnapshot?.state === from
      ? { file: st.pendingSnapshot.file, reused: true }
      : writeStateRecord(id, st, from, to);
  delete st.pendingSnapshot;
  writeState(id, st);
  appendHistory(id, actor, `${from} -> ${to}${reason}`);
  out({ ...st, stateRecord: record });
};

commands.snapshot = ({ pos, flags }) => {
  const id = pos[0];
  if (!id) die('usage: snapshot <id> [--next <state>]');
  const st = readState(id);
  const next = String(flags.next || st.state);
  if (!ALL_STATES.includes(next)) die(`unknown state ${next}`);
  const record = writeStateRecord(id, st, st.state, next);
  st.pendingSnapshot = { state: st.state, file: record.file };
  writeState(id, st);
  appendHistory(id, 'orchestrator', `stage snapshot written: ${record.file}`);
  out(record);
};

commands.round = ({ pos }) => {
  const [id, kind] = pos;
  const st = readState(id);
  const dir = propDir(id);
  const map = {
    congress: ['congress', 'round', ['analysis', 'challenge', 'revise', 'vote']],
    shoura: ['shoura', 'review', []],
    revision: ['revisions', 'revision', []],
    progress: ['authority', 'progress', null],
  };
  if (!map[kind]) die('usage: round <id> congress|shoura|revision|progress');
  const [folder, prefix, subs] = map[kind];
  st.counters[kind] = (st.counters[kind] || 0) + 1;
  const n = pad(st.counters[kind]);
  let workdir = null;
  if (subs !== null) {
    workdir = path.join(dir, folder, `${prefix}-${n}`);
    fs.mkdirSync(workdir, { recursive: true });
    for (const s of subs) fs.mkdirSync(path.join(workdir, s), { recursive: true });
  }
  writeState(id, st);
  appendHistory(id, 'orchestrator', `${kind} round ${n} opened`);
  out({ kind, number: st.counters[kind], workdir: workdir ? rel(workdir) : null });
};

function header(st, kind, f, fileRel) {
  const now = isoNow();
  const agents = listOf(f.agents);
  const refs = listOf(f.refs);
  const version = f.version !== undefined ? f.version : st.version;
  const round =
    f.round !== undefined
      ? f.round
      : ({
        congress: st.counters.congress,
        shoura: st.counters.shoura,
        revision: st.counters.revision,
        progress: st.counters.progress,
      }[kind] ?? '');
  return [
    '---',
    `proposal_id: ${st.id}`,
    `proposal_version: ${version}`,
    `stage: ${f.stage || st.state}`,
    `kind: ${kind}`,
    `round: ${round === '' ? 'n/a' : round}`,
    `created_at: ${now.iso}`,
    `timezone: ${now.tz}`,
    `workflow_status: ${f.status || st.state}`,
    `participants: [${agents.join(', ')}]`,
    `references: [${refs.join(', ')}]`,
    `file: ${fileRel}`,
    '---',
    '',
  ].join('\n');
}

commands.report = async ({ pos, flags }) => {
  const id = pos[0];
  const kind = flags.kind;
  const st = readState(id);
  const dir = propDir(id);
  if (!kind)
    die(
      'usage: report <id> --kind idea|proposal|dispatch|congress|shoura|revision|progress|plan|qa|delivery --body-file <file|-> [--agents a,b] [--refs p1,p2] [--stage S] [--status S]'
    );
  if (!flags['body-file']) die('--body-file is required (use - for stdin)');
  const body =
    flags['body-file'] === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(String(flags['body-file']), 'utf8');
  const N = (n) => pad(n);
  const singleton = (folder, base) => {
    let i = 1;
    let name = `${base}.md`;
    while (fs.existsSync(path.join(dir, folder, name))) {
      i++;
      name = `${base}-${pad(i)}.md`;
    }
    return path.join(dir, folder, name);
  };
  let file;
  if (kind === 'idea') file = path.join(dir, 'idea.md');
  else if (kind === 'proposal') {
    st.version += 1;
    file = path.join(dir, `proposal-v${st.version}.md`);
  } else if (kind === 'dispatch') {
    const agents = listOf(flags.agents);
    if (agents.length !== 1 || !flags.stage || flags.stage === true)
      die('dispatch reports require --stage and exactly one --agents role');
    const slug = (value) =>
      String(value)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '');
    file = path.join(dir, 'dispatches', `${slug(flags.stage)}-${slug(flags.round || '01')}-${slug(agents[0])}.md`);
  } else if (kind === 'congress') {
    if (!st.counters.congress) die('run "round <id> congress" first');
    file = path.join(dir, 'congress', `round-${N(st.counters.congress)}.md`);
  } else if (kind === 'shoura') {
    if (!st.counters.shoura) die('run "round <id> shoura" first');
    file = path.join(dir, 'shoura', `review-${N(st.counters.shoura)}.md`);
  } else if (kind === 'revision') {
    if (!st.counters.revision) die('run "round <id> revision" first');
    file = path.join(dir, 'revisions', `revision-${N(st.counters.revision)}.md`);
  } else if (kind === 'progress') {
    if (!st.counters.progress) die('run "round <id> progress" first');
    file = path.join(dir, 'authority', `progress-${N(st.counters.progress)}.md`);
  } else if (kind === 'plan') file = singleton('authority', 'execution-plan');
  else if (kind === 'qa') file = singleton('authority', 'qa-report');
  else if (kind === 'delivery') file = singleton('authority', 'delivery-report');
  else die(`unknown kind "${kind}"`);
  writeNew(file, header(st, kind, flags, rel(file)) + body.replace(/^\s*\n/, ''));
  if (kind === 'proposal') writeState(id, st);
  appendHistory(id, 'orchestrator', `report written: ${rel(file)}`);
  out({ file: rel(file), version: st.version });
};

function parseDecision(text) {
  const m = text.match(/^\s*DECISION:\s*([A-Z_]+)/m);
  return m ? m[1] : null;
}
function meaningful(text = '', min = 20) {
  const value = text.replace(/^\s*(?:JUSTIFICATION|EVIDENCE|OBJECTIONS_ADDRESSED):\s*/i, '').trim();
  return value.length >= min && !/^(?:none|n\/a|tbd|todo|because i think so)[.! ]*$/i.test(value);
}
function questionTokens(value) {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (word) =>
          word.length > 3 &&
          ![
            'what',
            'when',
            'where',
            'which',
            'would',
            'could',
            'should',
            'does',
            'this',
            'that',
            'with',
            'from',
            'into',
            'about',
          ].includes(word)
      )
  );
}
function checkQuestions(text, context) {
  const questions = [...text.matchAll(/^QUESTION\s+[12]:\s*(.+\?)\s*$/gim)].map((match) => match[1].trim());
  const numbered = [...text.matchAll(/^QUESTION\s+\d+:/gim)];
  const problems = [];
  if (questions.length !== 2 || numbered.length !== 2) return ['expected exactly QUESTION 1 and QUESTION 2'];
  const tokens = questions.map(questionTokens);
  if (tokens.some((set) => set.size < 5)) problems.push('question is too shallow or generic');
  if (questions.some((question) => (question.match(/\?/g) || []).length !== 1))
    problems.push('each question must contain one question');
  const interrogatives = questions.map((question) =>
    [...question.matchAll(/\b(?:what|when|where|which|who|why|how)\b/gi)].length
  );
  if (interrogatives.some((count) => count > 1)) problems.push('question contains multiple interrogatives');
  const challenge = /\b(?:assumption|alternative|trade.?off|risk|failure|fail|rollback|recover|prove|evidence|measure|impact|boundary|limit|under what|if)\b/i;
  if (questions.some((question) => !challenge.test(question)))
    problems.push('question does not challenge an assumption, risk, trade-off, or failure path');
  const overlap =
    [...tokens[0]].filter((word) => tokens[1].has(word)).length / Math.max(1, Math.min(tokens[0].size, tokens[1].size));
  if (overlap >= 0.6) problems.push('questions overlap substantially');
  if (questions.some((question) => /^(?:what do you think|any thoughts|any concerns|is this okay|do you agree)\??$/i.test(question)))
    problems.push('question is generic');
  const contextTokens = questionTokens(context);
  if (
    contextTokens.size &&
    questions.some((question) => [...questionTokens(question)].filter((word) => contextTokens.has(word)).length < 2)
  )
    problems.push('question has too few terms tied to task context');
  return problems;
}
const SECTIONS = ['DECISION:', 'FINDINGS:', 'RISKS:', 'RECOMMENDATIONS:', 'REQUIRED_ACTIONS:'];

commands.tally = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  const panel = flags.panel;
  if (!VOTES[panel]) die('--panel congress|shoura required');
  if (!flags.dir) die('--dir <directory holding <agent>.md files> required');
  if (flags.objections === undefined || flags.objections === true)
    die('--objections <comma-separated IDs|none> is required');
  const expect = flags.expect ? listOf(flags.expect) : st.panels[panel];
  if (!expect.length) die(`panel "${panel}" is empty for tier ${st.tier}`);
  const threshold = flags.threshold ? Number(flags.threshold) : Math.floor(expect.length / 2) + 1;
  const dirAbs = path.resolve(ROOT, String(flags.dir));
  const votes = {};
  const missing = [];
  const invalid = [];
  const blockers = [];
  const objections = /^none$/i.test(String(flags.objections).trim()) ? [] : listOf(flags.objections);
  for (const agent of expect) {
    const f = path.join(dirAbs, `${agent}.md`);
    if (!fs.existsSync(f) || fs.statSync(f).size === 0) {
      missing.push(agent);
      continue;
    }
    const text = fs.readFileSync(f, 'utf8');
    const d = parseDecision(text);
    if (!d || !VOTES[panel].includes(d)) {
      invalid.push({ agent, found: d });
      continue;
    }
    const justification = text.match(/^JUSTIFICATION:\s*(.+(?:\n(?![A-Z_]+:).+)*)/im)?.[1] || '';
    const evidence = text.match(/^EVIDENCE:\s*(.+(?:\n(?![A-Z_]+:).+)*)/im)?.[1] || '';
    const evidenceRef = text.match(/^EVIDENCE_REF:\s*(.+)$/im)?.[1] || '';
    const addressed = text.match(/^OBJECTIONS_ADDRESSED:\s*(.*)$/im)?.[1] || '';
    const resolutions = [...text.matchAll(/^OBJECTION_RESOLUTION:\s*([A-Z]+-\d+)\s*[-:]\s*RESOLVED:\s*(.+?)\s*\|\s*EVIDENCE_REF:\s*(\S+)\s*$/gim)];
    const voteProblems = [];
    if (!meaningful(justification) || !/\b(?:because|since|therefore|so that|based on)\b/i.test(justification))
      voteProblems.push('JUSTIFICATION needs explicit reasoning');
    if (!meaningful(evidence)) voteProblems.push('missing meaningful EVIDENCE');
    if (!meaningful(evidenceRef, 5) || !/[\/.#:]|\b(?:test|command|criterion|finding)\b/i.test(evidenceRef))
      voteProblems.push('EVIDENCE_REF needs a verifiable artifact, test, command, criterion, or finding');
    const addressedIds = listOf(addressed.replace(/\bnone\b/i, ''));
    const unaddressed = objections.filter((id) => !addressedIds.includes(id));
    if ((objections.length && unaddressed.length) || (!objections.length && !/^none$/i.test(addressed.trim())))
      voteProblems.push(`unaddressed objections: ${unaddressed.length ? unaddressed.join(', ') : 'declare none'}`);
    for (const id of objections) {
      const resolution = resolutions.find(([, found]) => found === id) || [];
      if (!meaningful(resolution[2]) || !meaningful(resolution[3], 5) || !/[\/.#:]|\b(?:test|command|criterion|finding)\b/i.test(resolution[3] || ''))
        voteProblems.push(`missing resolved disposition with evidence reference for ${id}`);
    }
    if (voteProblems.length) {
      invalid.push({ agent, found: d, problems: voteProblems });
      continue;
    }
    votes[agent] = d;
    for (const line of text.split('\n'))
      if (/^\s*BLOCKER\[(security|data-loss)\]:/.test(line)) blockers.push({ agent, line: line.trim() });
  }
  const counts = {};
  for (const v of VOTES[panel]) counts[v] = 0;
  for (const v of Object.values(votes)) counts[v]++;
  let result;
  if (missing.length || invalid.length) result = 'INCOMPLETE';
  else if (panel === 'shoura' && blockers.length) result = 'BLOCKED';
  else result = counts.APPROVE >= threshold ? 'PASS' : 'FAIL';
  const resultRecord = {
    panel,
    round: panel === 'congress' ? st.counters.congress : st.counters.shoura,
    size: expect.length,
    threshold,
    counts,
    votes,
    missing,
    invalid,
    blockers,
    objections,
    result,
    recordedAt: isoNow().iso,
  };
  st.voteRecords.push(resultRecord);
  writeState(id, st);
  appendHistory(id, 'orchestrator', `${panel} vote tally: ${result} (${counts.APPROVE || 0}/${expect.length})`);
  out(resultRecord);
};

commands.check = ({ pos, flags }) => {
  const targets = [];
  if (flags.expect)
    for (const a of listOf(flags.expect)) targets.push(path.resolve(ROOT, String(flags.dir || '.'), `${a}.md`));
  for (const p of pos) targets.push(path.resolve(ROOT, p));
  if (!targets.length)
    die('usage: check <files...> | --dir D --expect a,b [--decision X,Y] [--qa|--questions --context-file FILE]');
  const allowed = listOf(flags.decision);
  const results = [];
  let bad = false;
  for (const f of targets) {
    const r = { file: rel(f), ok: true, problems: [] };
    if (!fs.existsSync(f) || fs.statSync(f).size === 0) {
      r.ok = false;
      r.problems.push('missing or empty');
      results.push(r);
      bad = true;
      continue;
    }
    const text = fs.readFileSync(f, 'utf8');
    if (flags.questions) {
      const context = flags['context-file']
        ? fs.readFileSync(path.resolve(ROOT, String(flags['context-file'])), 'utf8')
        : '';
      r.problems.push(...checkQuestions(text, context));
    }
    if (!flags.questions) {
      const first = text.split('\n').find((l) => l.trim());
      if (!first || !/^DECISION:/.test(first.trim())) {
        r.ok = false;
        r.problems.push('DECISION: is not the first line');
      }
      for (const s of SECTIONS)
        if (!text.includes(s)) {
          r.ok = false;
          r.problems.push(`missing section ${s}`);
        }
      r.decision = parseDecision(text);
      if (allowed.length && !allowed.includes(r.decision)) {
        r.ok = false;
        r.problems.push(`decision "${r.decision}" not in ${allowed.join('|')}`);
      }
    }
    if (flags.qa && !flags.questions) {
      const commandLines = text.split('\n').filter((line) => /^CMD:/i.test(line.trim()));
      const cmds = [...text.matchAll(/^CMD:\s*(.+?)\s*\|\s*EXIT:\s*(-?\d+)\s*\|\s*LOG:\s*(\S+)\s*$/gm)];
      r.commands = cmds.length;
      if (commandLines.length !== cmds.length) r.problems.push('malformed CMD evidence line');
      if (!cmds.length) r.problems.push('no CMD evidence lines');
      let allZero = cmds.length > 0;
      for (const [, , exit, log] of cmds) {
        if (exit !== '0') {
          allZero = false;
          r.problems.push(`command exited ${exit}`);
        }
        if (!fs.existsSync(path.resolve(ROOT, log))) {
          r.ok = false;
          r.problems.push(`LOG file missing: ${log}`);
        }
      }
      const criteria = [...text.matchAll(/^\|\s*([^|]+?)\s*\|\s*(PASS|FAIL|NOT RUN)\s*\|\s*([^|]+?)\s*\|\s*$/gim)];
      r.criteria = criteria.length;
      if (!criteria.length) r.problems.push('no acceptance criteria results');
      for (const [, criterion, result, evidence] of criteria) {
        if (/^criterion$/i.test(criterion.trim())) continue;
        if (result.toUpperCase() !== 'PASS')
          r.problems.push(`acceptance criterion not passed: ${criterion.trim()} (${result.toUpperCase()})`);
        if (!meaningful(evidence, 2) || evidence.trim() === '-')
          r.problems.push(`acceptance criterion lacks evidence: ${criterion.trim()}`);
      }
      if (r.decision !== 'PASS') r.problems.push(`QA decision is ${r.decision || 'missing'}, not PASS`);
      if (!allZero) r.problems.push('every mandatory command must exit 0');
    }
    if (r.problems.length) r.ok = false;
    if (!r.ok) bad = true;
    results.push(r);
  }
  out({ ok: !bad, results });
  if (flags.qa && flags.id) {
    const st = readState(String(flags.id));
    st.qaRecords ||= [];
    st.qaRecords.push({
      result: !bad && results.every((result) => result.decision === 'PASS') ? 'PASS' : 'FAIL',
      files: results.map(({ file, ok }) => ({ file, ok })),
      recordedAt: isoNow().iso,
    });
    writeState(String(flags.id), st);
    appendHistory(String(flags.id), 'qa-engineer', `QA validation: ${st.qaRecords.at(-1).result}`);
  }
  if (bad) process.exitCode = 1;
};

commands.override = ({ flags, pos }) => {
  const id = pos[0];
  const st = readState(id);
  const dir = propDir(id);
  for (const k of ['stage', 'original', 'instruction', 'to'])
    if (!flags[k] || flags[k] === true) die(`--${k} is required`);
  const to = String(flags.to);
  if (!ALL_STATES.includes(to)) die(`unknown state ${to}`);
  const now = isoNow();
  const n = (st.counters.overrides || 0) + 1;
  const file = path.join(dir, 'presidential', 'decisions.md');
  if (!fs.existsSync(file))
    fs.writeFileSync(file, `# Presidential decisions: ${id}\n\nAppend-only record of every PRESIDENTIAL_OVERRIDE.\n`);
  fs.appendFileSync(
    file,
    `\n## PRESIDENTIAL_OVERRIDE ${n}\n\n- Date and time: ${now.iso} (${now.tz})\n- Stage being overridden: ${flags.stage}\n- Original decision: ${flags.original}\n- Presidential instruction: ${flags.instruction}\n- Reason (if provided): ${flags.reason && flags.reason !== true ? flags.reason : 'not provided'}\n- Next authorized action: ${flags.next && flags.next !== true ? flags.next : `Continue at ${to}`}\n`
  );
  const from = st.state;
  st.counters.overrides = n;
  st.state = to;
  delete st.pausedFrom;
  const stateRecord = writeStateRecord(id, st, from, to);
  delete st.pendingSnapshot;
  writeState(id, st);
  appendHistory(
    id,
    'PRESIDENT',
    `PRESIDENTIAL_OVERRIDE ${n}: ${from} -> PRESIDENTIAL_OVERRIDE -> ${to} (${flags.instruction})`
  );
  out({ override: n, from, to, record: rel(file), stateRecord });
};

commands.status = ({ pos }) => {
  if (pos[0]) {
    const st = readState(pos[0]);
    const h = fs
      .readFileSync(path.join(propDir(pos[0]), 'history.md'), 'utf8')
      .trim()
      .split('\n')
      .slice(-10);
    return out({ state: st, recentHistory: h });
  }
  if (!fs.existsSync(PROPOSALS)) return out([]);
  out(
    fs
      .readdirSync(PROPOSALS)
      .filter((n) => /^LX-\d{4}-\d{3}$/.test(n))
      .sort()
      .map((n) => {
        const s = readState(n);
        return { id: n, title: s.title, tier: s.tier, state: s.state, version: s.version, updatedAt: s.updatedAt };
      })
  );
};

// ---------- project initialization ----------
commands.init = ({ flags }) => {
  const cfg = path.join(LX_DIR, 'config.json');
  const initialized = fs.existsSync(cfg);
  if (flags.check) {
    out({ status: initialized ? 'initialized' : 'not-initialized', root: ROOT, config: rel(cfg) });
    if (!initialized) process.exitCode = 10;
    return;
  }
  if (!flags.yes) {
    out({
      status: initialized ? 'initialized' : 'not-initialized',
      dryRun: true,
      wouldWrite: initialized ? [] : ['.lx-congress/config.json'],
      note: 'Re-run with --yes after the President consents.',
    });
    return;
  }
  fs.mkdirSync(LX_DIR, { recursive: true });
  if (!fs.existsSync(cfg)) {
    fs.writeFileSync(
      cfg,
      JSON.stringify(
        { schema: 1, records: 'records/proposals', commitPolicy: flags.gitignore ? 'ignored' : 'tracked' },
        null,
        2
      ) + '\n'
    );
  }
  if (flags.gitignore) {
    const gi = path.join(ROOT, '.gitignore');
    const cur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
    if (!/^\.lx-congress\/?$/m.test(cur))
      fs.appendFileSync(gi, (cur && !cur.endsWith('\n') ? '\n' : '') + '.lx-congress/\n');
  }
  out({ status: 'initialized', config: rel(cfg), records: rel(PROPOSALS) });
};

// ---------- dispatch ----------
const { pos, flags } = parseArgs(process.argv.slice(2));
const cmd = pos.shift();
if (!cmd || !commands[cmd]) {
  die(`usage: lx.mjs <${Object.keys(commands).join('|')}> ...`, 2);
}
Promise.resolve(commands[cmd]({ pos, flags })).catch((e) => die(e.stack || String(e)));
