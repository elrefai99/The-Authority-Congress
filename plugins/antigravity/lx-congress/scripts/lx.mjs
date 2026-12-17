#!/usr/bin/env node
// LX Congress runtime helper. Zero dependencies, Node 18+.
// Deterministic jobs only: real timestamps, numbering, state machine, vote tally, evidence checks.
// Judgment stays with the agents; this script never decides what a finding means.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluateCompliance } from './compliance.mjs';

const SELF = fileURLToPath(import.meta.url);
const SELF_DIR = path.dirname(SELF);

// ---------- helpers ----------
function die(msg, code = 1) {
  process.stderr.write(`lx: ${msg}\n`);
  process.exit(code);
}
function confirmConsolePhrase(phrase, purpose) {
  if (!process.stdin.isTTY) die(`${purpose} requires an interactive console; caller-supplied identity is not accepted`);
  process.stderr.write(`Type exactly "${phrase}" to continue: `);
  const input = [];
  const byte = Buffer.alloc(1);
  while (fs.readSync(0, byte, 0, 1, null) === 1 && byte[0] !== 10 && byte[0] !== 13) input.push(byte[0]);
  process.stderr.write('\n');
  if (Buffer.from(input).toString('utf8').trim() !== phrase) die(`${purpose} was not confirmed`);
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
const ROLE_PROMPTS = [path.resolve(SELF_DIR, '..', 'agents'), path.resolve(SELF_DIR, '..', 'roles')].find((dir) => fs.existsSync(dir)) || path.resolve(SELF_DIR, '..', 'roles');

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

const governancePath = [
  path.resolve(SELF_DIR, '..', 'governance.json'),
  path.resolve(SELF_DIR, '..', 'references', 'governance.json'),
].find((file) => fs.existsSync(file));
if (!governancePath) die('bundled governance.json is missing');
const GOVERNANCE = JSON.parse(fs.readFileSync(governancePath, 'utf8'));
if (GOVERNANCE.schemaVersion !== 1 || !Number.isInteger(GOVERNANCE.version) || GOVERNANCE.version < 1 || !GOVERNANCE.tiers)
  die('bundled governance.json has an unsupported schema');
const TIERS = GOVERNANCE.tiers;
for (const [name, tier] of Object.entries(TIERS))
  for (const panel of ['congress', 'shoura'])
    if (!Array.isArray(tier[panel]) || !Number.isInteger(tier[`${panel}Threshold`]) || tier[`${panel}Threshold`] < 1 || tier[`${panel}Threshold`] > tier[panel].length)
      die(`bundled governance tier ${name} has invalid ${panel} policy`);
for (const [name, tier] of Object.entries(TIERS)) {
  if (tier.congress.length < 3 || tier.congress.length > 5 || tier.shoura.length < 2 || tier.shoura.length > 4)
    die(`bundled governance tier ${name} has invalid council sizes`);
  if (tier.shouraThreshold !== tier.shoura.length)
    die(`bundled governance tier ${name} must require unanimous Shoura approval`);
  if (new Set(tier.congress).size !== tier.congress.length || new Set(tier.shoura).size !== tier.shoura.length)
    die(`bundled governance tier ${name} has duplicate council members`);
  if (!Number.isInteger(tier.developers) || tier.developers < 1 || tier.developers > 4)
    die(`bundled governance tier ${name} must assign 1 to 4 Authority developers`);
}
const CONGRESS = [...new Set(Object.values(TIERS).flatMap((tier) => tier.congress))];
const SHOURA = [...new Set(Object.values(TIERS).flatMap((tier) => tier.shoura))];
const AUTHORITY_DEVELOPERS = ['developer-1', 'developer-2', 'developer-3', 'developer-4'];
const VOTES = {
  congress: ['APPROVE', 'REJECT', 'ABSTAIN', 'UNANSWERED', 'FAILED_TO_RUN'],
  shoura: ['APPROVE', 'REQUEST_REVISION', 'REJECT', 'ABSTAIN', 'UNANSWERED', 'FAILED_TO_RUN'],
};
const EVIDENCE_CLASSIFICATIONS = ['VERIFIED_FACT', 'UNVERIFIED_ASSUMPTION', 'TECHNICAL_OPINION', 'RECOMMENDATION', 'RISK'];
const GOVERNANCE_VERSION = GOVERNANCE.version;

const TRANSITIONS = {
  DRAFT: ['CONGRESS_DELIBERATION'],
  CONGRESS_DELIBERATION: ['CONGRESS_VOTING'],
  CONGRESS_VOTING: ['CONGRESS_REJECTED', 'CONGRESS_DELIBERATION', 'SHOURA_REVIEW'],
  CONGRESS_REJECTED: ['CONGRESS_DELIBERATION'],
  SHOURA_REVIEW: ['SHOURA_VOTING'],
  SHOURA_VOTING: ['SHOURA_APPROVED', 'SHOURA_RETURNED', 'SHOURA_REJECTED', 'SHOURA_REVIEW'],
  SHOURA_RETURNED: ['REVISION_REQUIRED'],
  SHOURA_REJECTED: [],
  POSTPONED_SECURITY: ['CONGRESS_DELIBERATION'],
  REVISION_REQUIRED: ['CONGRESS_DELIBERATION'],
  SHOURA_APPROVED: ['AUTHORITY'],
  AUTHORITY: ['QA_VALIDATION'],
  QA_VALIDATION: ['AUTHORITY_REVIEW', 'QA_FAILED'],
  QA_FAILED: ['AUTHORITY'],
  AUTHORITY_REVIEW: ['IMPLEMENTATION_REVIEW', 'AUTHORITY'],
  IMPLEMENTATION_REVIEW: ['PRESIDENT_ACCEPTANCE'],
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
function proposalFile(id, version) {
  return path.join(propDir(id), 'report', `proposal-v${version}.md`);
}
function withinPath(child, parent) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}
function retrieveEvidence(reference, proposalId) {
  const [name, anchor] = String(reference || '').split('#', 2);
  if (!name || path.isAbsolute(name)) return { status: 'MISSING_SOURCE' };
  const candidates = [path.resolve(ROOT, name), path.resolve(propDir(proposalId), name)];
  let candidate;
  for (const item of candidates) {
    const relative = path.relative(ROOT, item);
    if (relative.startsWith('..') || path.isAbsolute(relative)) continue;
    try {
      if (fs.statSync(item).isFile()) {
        candidate = item;
        break;
      }
    } catch {
      if (fs.existsSync(item)) return { status: 'INACCESSIBLE_SOURCE' };
    }
  }
  if (!candidate) return { status: 'MISSING_SOURCE' };
  let file;
  let text;
  try {
    file = fs.realpathSync(candidate);
    if (!withinPath(file, fs.realpathSync(ROOT))) return { status: 'INACCESSIBLE_SOURCE' };
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { status: 'INACCESSIBLE_SOURCE' };
  }
  if (!anchor) return { status: 'RETRIEVED', file: rel(candidate), content: text };
  const lineRange = anchor.match(/^L(\d+)(?:-L?(\d+))?$/i);
  if (lineRange) {
    const lines = text.split(/\r?\n/);
    const start = Number(lineRange[1]);
    const end = Number(lineRange[2] || lineRange[1]);
    if (start < 1 || end < start || end > lines.length) return { status: 'MISSING_LOCATION', file: rel(candidate) };
    return { status: 'RETRIEVED', file: rel(candidate), content: lines.slice(start - 1, end).join('\n') };
  }
  const slug = (value) => value.toLowerCase().replace(/^#+\s*/, '').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const lines = text.split(/\r?\n/);
  const heading = lines.findIndex((line) => /^#{1,6}\s+/.test(line) && slug(line) === slug(anchor));
  if (heading < 0) return { status: 'MISSING_LOCATION', file: rel(candidate) };
  const level = (lines[heading].match(/^#+/)[0] || '').length;
  let end = heading + 1;
  while (end < lines.length && !new RegExp(`^#{1,${level}}\\s+`).test(lines[end])) end++;
  return { status: 'RETRIEVED', file: rel(candidate), content: lines.slice(heading, end).join('\n') };
}
function textSimilarity(a, b) {
  const words = (value) => String(value || '').toLocaleLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{2,}/gu) || [];
  const shingles = (list) => {
    if (list.length < 3) return new Set(list);
    const set = new Set();
    for (let i = 0; i <= list.length - 3; i++) set.add(`${list[i]} ${list[i + 1]} ${list[i + 2]}`);
    return set;
  };
  const sa = shingles(words(a));
  const sb = shingles(words(b));
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const item of sa) if (sb.has(item)) inter++;
  return inter / (sa.size + sb.size - inter);
}
function checkEvidence(claim, reference, quote, proposalId, classification = null) {
  const source = retrieveEvidence(reference, proposalId);
  if (source.status !== 'RETRIEVED') return { ...source, relevance: 'UNVERIFIED' };
  const normalized = (value) => value.replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  const excerpt = String(quote || '');
  if (!excerpt.trim()) return { status: 'MISSING_QUOTE', file: source.file, relevance: 'UNVERIFIED' };
  if (!normalized(source.content).includes(normalized(excerpt)))
    return { status: 'QUOTE_NOT_FOUND', file: source.file, relevance: 'UNVERIFIED' };
  const tokens = (value) => new Set(value.toLocaleLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{3,}/gu) || []);
  const stop = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was', 'were', 'can', 'has', 'have', 'will', 'not', 'does', 'but']);
  const claimTokens = [...tokens(claim)].filter((token) => !stop.has(token));
  const quoteTokens = tokens(excerpt);
  const overlap = claimTokens.filter((token) => quoteTokens.has(token)).length;
  const relevance = claimTokens.length ? overlap / claimTokens.length : 0;
  const polarity = (value) => /(?:\b(?:not|never|no|without|cannot|can't|doesn't|isn't|aren't|failed|fails|fail|false|rejects?|only if|unless)\b|\u0644\u0627|\u0644\u064A\u0633\u062A?|\u0644\u0645|\u0644\u0646|\u063A\u064A\u0631|\u0628\u062F\u0648\u0646|\u064A\u0641\u0634\u0644|\u0641\u0634\u0644|\u062A\u0631\u0641\u0636|\u064A\u0631\u0641\u0636)/iu.test(value);
  const contradiction = relevance >= 0.4 && polarity(claim) !== polarity(excerpt);
  if (contradiction) return { status: 'CONTRADICTED', file: source.file, relevance: 'SEMANTIC_AND_LEXICAL', overlap };
  const claimNumbers = (String(claim || '').match(/\b\d+(?:\.\d+)?\b/g) || []);
  const sourceNumbers = new Set(String(source.content || '').match(/\b\d+(?:\.\d+)?\b/g) || []);
  if (claimNumbers.some((num) => !sourceNumbers.has(num)))
    return { status: 'SEMANTIC_MISMATCH', file: source.file, relevance: 'SEMANTIC_AND_LEXICAL', overlap };
  if (classification === 'VERIFIED_FACT' && /\b(?:todo|tbd|unverified|speculative|mocked|placeholder)\b/i.test(excerpt))
    return { status: 'SEMANTIC_MISMATCH', file: source.file, relevance: 'SEMANTIC_AND_LEXICAL', overlap };
  if (overlap < 2 || relevance < 0.4)
    return { status: 'INSUFFICIENT_RELEVANCE', file: source.file, relevance: 'SEMANTIC_AND_LEXICAL', overlap };
  return { status: 'RELEVANT_QUOTE', file: source.file, relevance: 'SEMANTIC_AND_LEXICAL', overlap, semanticCorrectness: 'VERIFIED' };
}
function evidenceExists(reference, proposalId) {
  return retrieveEvidence(reference, proposalId).status === 'RETRIEVED';
}
function runtimeKeyPath(id) {
  return path.join(propDir(id), '.runtime-key');
}
function readRuntimeKey(id) {
  const file = runtimeKeyPath(id);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null;
}
function ensureRuntimeKey(id) {
  const file = runtimeKeyPath(id);
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const key = randomBytes(32).toString('hex');
  fs.writeFileSync(file, `${key}\n`, { mode: 0o600 });
  return key;
}
function statePayloadForSeal(st) {
  const { integrity: _integrity, ...payload } = st;
  return JSON.stringify(payload);
}
function computeStateSeal(st, key) {
  return createHmac('sha256', key).update(statePayloadForSeal(st)).digest('hex');
}
function verifyStateSeal(id, st) {
  const key = readRuntimeKey(id);
  if (!key) return;
  const expected = computeStateSeal(st, key);
  const actual = String(st.integrity?.digest || '');
  if (
    st.integrity?.algorithm !== 'HMAC-SHA256' ||
    actual.length !== expected.length ||
    !timingSafeEqual(Buffer.from(actual, 'utf8'), Buffer.from(expected, 'utf8'))
  )
    die(`state integrity verification failed for ${id}`);
}
function signAgentToken(id, key, agentId, roundScope, version, nonce) {
  return createHmac('sha256', key).update(`${id}|${agentId}|${roundScope}|${version}|${nonce}`).digest('hex');
}
function validPanelAgent(st, agentId) {
  const authority = st.panels?.authority || {};
  return (
    (st.panels?.congress || []).includes(agentId) ||
    (st.panels?.shoura || []).includes(agentId) ||
    authority.manager === agentId ||
    authority.qa === agentId ||
    (authority.developers || []).includes(agentId)
  );
}
function verifyAgentToken(id, st, rawToken, expectedAgent, expectedRound = null) {
  const token = String(rawToken || '').trim();
  if (!token) return { ok: false, reason: 'missing agent identity token' };
  const parts = token.split('.');
  if (parts.length !== 4) return { ok: false, reason: 'malformed agent identity token' };
  const [agentId, roundScope, nonce, sig] = parts;
  if (agentId !== expectedAgent) return { ok: false, reason: `token agent "${agentId}" does not match "${expectedAgent}"` };
  if (expectedRound && roundScope !== expectedRound && roundScope !== 'GLOBAL')
    return { ok: false, reason: `token round "${roundScope}" does not match "${expectedRound}"` };
  const session = (st.agentSessions || []).find(
    (item) => item.id === nonce && item.agentId === expectedAgent && item.roundId === roundScope && item.proposalVersion === st.version && !item.revoked
  );
  if (!session) return { ok: false, reason: 'agent session token is unknown, stale, or revoked' };
  const key = readRuntimeKey(id);
  if (!key) return { ok: false, reason: 'runtime key missing for proposal' };
  const expectedSig = signAgentToken(id, key, agentId, roundScope, st.version, nonce);
  if (sig.length !== expectedSig.length || !timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expectedSig, 'utf8')))
    return { ok: false, reason: 'agent identity signature verification failed' };
  return { ok: true, nonce, roundScope };
}
function extractToken(flags, body = '') {
  if (flags.token && flags.token !== true) return String(flags.token).trim();
  const headerToken = body.match(/^AGENT_TOKEN:\s*(\S+)\s*$/im)?.[1];
  if (headerToken) return headerToken.trim();
  if (process.env.LX_AGENT_TOKEN) return process.env.LX_AGENT_TOKEN.trim();
  return '';
}
function readState(id) {
  const st = JSON.parse(fs.readFileSync(path.join(propDir(id), 'state.json'), 'utf8'));
  if (!st.schemaVersion || st.schemaVersion < 2) {
    st.migration = {
      from: st.schemaVersion || 1,
      to: 2,
      previousPanels: st.panels,
      approvalsInvalidated: true,
    };
    st.schemaVersion = 2;
    st.governanceVersion = 0;
    if (TIERS[st.tier]) st.panels = { congress: [...TIERS[st.tier].congress], shoura: [...TIERS[st.tier].shoura], authority: { manager: 'authority-manager', developers: AUTHORITY_DEVELOPERS.slice(0, TIERS[st.tier].developers), qa: 'qa-engineer' } };
  } else {
    verifyStateSeal(id, st);
  }
  if (TIERS[st.tier])
    st.panels = {
      congress: [...TIERS[st.tier].congress],
      shoura: [...TIERS[st.tier].shoura],
      authority: { manager: 'authority-manager', developers: AUTHORITY_DEVELOPERS.slice(0, TIERS[st.tier].developers), qa: 'qa-engineer' },
    };
  st.objections ||= [];
  st.executionRecords ||= [];
  st.voteRecords ||= [];
  st.revision ||= 0;
  st.rounds ||= [];
  st.questions ||= [];
  st.analyses ||= [];
  st.approvals ||= {};
  st.overrideRecords ||= [];
  st.obligations ||= [];
  st.gateRecords ||= [];
  st.consultations ||= [];
  st.agentSessions ||= [];
  return st;
}
function validExecutionRecord(id, stored) {
  if (!stored?.id || !stored.digest || !withinPath(path.resolve(ROOT, stored.file || ''), propDir(id))) return false;
  const file = path.join(propDir(id), 'execution', `${stored.id}.json`);
  if (stored.file !== rel(file) || !fs.existsSync(file)) return false;
  try {
    const execution = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { digest, ...payload } = execution;
    const actualDigest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    return digest === stored.digest && actualDigest === stored.digest && execution.proposalId === id && execution.proposalVersion === stored.proposalVersion && execution.governanceVersion === GOVERNANCE_VERSION && execution.status === 'EXECUTED' && execution.exitCode === 0;
  } catch {
    return false;
  }
}
function writeState(id, st) {
  const f = path.join(propDir(id), 'state.json');
  const lock = `${f}.lock`;
  let lockFd;
  try {
    lockFd = fs.openSync(lock, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') die(`concurrent state update blocked for ${id}; retry after the active update finishes`);
    throw error;
  }
  try {
    const current = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (current.schemaVersion >= 2) verifyStateSeal(id, current);
    if ((current.revision || 0) !== (st.revision || 0))
      die(`stale state update blocked for ${id}; reload the current workflow state`);
    st.revision = (current.revision || 0) + 1;
    st.updatedAt = isoNow().iso;
    const key = ensureRuntimeKey(id);
    st.integrity = { algorithm: 'HMAC-SHA256', digest: computeStateSeal(st, key), sealedAt: st.updatedAt };
    const temp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(st, null, 2) + '\n');
    fs.renameSync(temp, f);
  } finally {
    if (lockFd !== undefined) fs.closeSync(lockFd);
    fs.rmSync(lock, { force: true });
  }
}
function appendHistory(id, actor, event) {
  const f = path.join(propDir(id), 'history.md');
  fs.appendFileSync(f, `- ${isoNow().iso} | ${actor} | ${event}\n`);
}
function taskReportPaths(id, task) {
  const number = pad(task.reportNumber || 1);
  return {
    manager: path.join(propDir(id), 'authority', 'manager', `task-${number}.md`),
    developer: path.join(propDir(id), 'authority', 'developers', task.owner, `task-${number}.md`),
  };
}
function writeTaskReports(id, task) {
  const files = taskReportPaths(id, task);
  const assignment = [
    `# Authority task ${task.id}`,
    '',
    `- Proposal version: ${task.proposalVersion}`,
    `- Owner: ${task.owner}`,
    `- Status: ${task.status}`,
    `- Summary: ${task.summary}`,
    `- Owned files: ${task.files.join(', ')}`,
    `- Reported at: ${isoNow().iso}`,
    '',
  ].join('\n');
  if (!fs.existsSync(files.manager)) writeNew(files.manager, `${assignment}\n## Manager assignment\n\nAssigned by authority-manager.\n`);
  if (!fs.existsSync(files.developer)) writeNew(files.developer, `${assignment}\n## Developer work log\n\nTask assigned.\n`);
  return files;
}
function appendTaskEvent(id, task, actor, event, details = '') {
  const files = taskReportPaths(id, task);
  const entry = `\n## ${event} — ${isoNow().iso}\n\n- Actor: ${actor}\n- Status: ${task.status}${details ? `\n- Details: ${details}` : ''}\n`;
  for (const file of Object.values(files)) {
    if (!fs.existsSync(file)) writeTaskReports(id, task);
    fs.appendFileSync(file, entry);
  }
}
function nextNumberedReport(directory, prefix) {
  fs.mkdirSync(directory, { recursive: true });
  const numbers = fs.readdirSync(directory).map((name) => name.match(new RegExp(`^${prefix}-(\\d+)\\.md$`))?.[1]).filter(Boolean).map(Number);
  return path.join(directory, `${prefix}-${pad((numbers.length ? Math.max(...numbers) : 0) + 1)}.md`);
}
function repositoryStatus() {
  const result = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: ROOT, encoding: 'utf8', shell: false, windowsHide: true });
  if (result.status !== 0) return null;
  return new Set((result.stdout || '').split(/\r?\n/).filter(Boolean).map((line) => line.slice(3).trim()));
}
function appendExecutionHistory(id, record) {
  const f = path.join(propDir(id), 'history.md');
  const list = (items) => items?.length ? items.map((item) => `  - ${item}`).join('\n') : '  - none recorded';
  const body = [
    `\n## Execution step ${record.stepId}`,
    '',
    `- Timestamp: ${record.endedAt}`,
    `- Responsible Agent: ${record.responsibleAgent}`,
    `- Related Plan task: ${record.planTaskId || 'none'}`,
    `- Description: ${record.description}`,
    `- Reason: ${record.reason}`,
    `- Actual result: ${record.status} (exit ${record.exitCode})`,
    `- Tests executed: ${record.testsExecuted}`,
    `- Test results: ${record.status} (exit ${record.exitCode})`,
    `- Evidence: ${record.file}`,
    `- Errors: ${record.error || record.stderr.trim() || 'none'}`,
    `- Deviations: ${record.deviations}`,
    '- Changed files:',
    list(record.changedFiles),
    '- Outstanding work:',
    list(record.outstandingWork),
    '',
  ].join('\n');
  fs.appendFileSync(f, `${body}\n`);
}
function roundRecordPath(id, round) {
  return path.join(propDir(id), round.kind, 'rounds', `round-${pad(round.number)}.md`);
}
function createRoundRecord(id, round) {
  const file = roundRecordPath(id, round);
  writeNew(file, `# ${round.kind} round ${round.number}\n\n- Round ID: ${round.id}\n- Proposal version: ${round.proposalVersion}\n- Previous round: ${round.previousRoundId || 'none'}\n- Status: ${round.status}\n- Created: ${round.createdAt}\n- Original proposal: ${round.proposalVersion ? rel(proposalFile(id, round.proposalVersion)) : 'idea.md'}\n`);
  return file;
}
function appendRoundEvent(id, round, event, details) {
  if (!round || !['congress', 'shoura'].includes(round.kind)) return;
  const file = roundRecordPath(id, round);
  if (!fs.existsSync(file)) createRoundRecord(id, round);
  if (!withinPath(file, propDir(id))) die('round record escaped proposal storage');
  fs.appendFileSync(file, `\n## ${event} — ${isoNow().iso}\n\n${details}\n`);
}
function latestRound(st, kind) {
  return [...(st.rounds || [])].reverse().find((item) => item.kind === kind) || null;
}
function latestPlan(id, st) {
  if (st.planProposalVersion !== st.version) return null;
  const plans = fs.existsSync(path.join(propDir(id), 'plan'))
    ? fs.readdirSync(path.join(propDir(id), 'plan')).filter((name) => /^plan-\d+\.md$/.test(name)).sort()
    : [];
  const name = plans.at(-1);
  const file = name ? path.join(propDir(id), 'plan', name) : null;
  if (!file || !st.planDigest || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== st.planDigest) return null;
  return file;
}
function validCouncilAuthorization(st, council) {
  const approval = st.approvals?.[council];
  if (!approval || approval.proposalVersion !== st.version) return false;
  const proposal = (st.proposalVersions || []).find((item) => item.version === st.version);
  if (!proposal?.digest || !fs.existsSync(path.resolve(ROOT, proposal.file)) || createHash('sha256').update(fs.readFileSync(path.resolve(ROOT, proposal.file))).digest('hex') !== proposal.digest) return false;
  if (council === 'shoura' && (approval.planPath !== st.planPath || st.planProposalVersion !== st.version || approval.planProposalVersion !== st.version || approval.planDigest !== st.planDigest || !st.planDigest)) return false;
  if (approval.status === 'APPROVED') {
    const vote = (st.voteRecords || []).find((item) => item.panel === council && item.roundId === approval.roundId && item.proposalVersion === st.version && item.governanceVersion === GOVERNANCE_VERSION);
    return vote?.result === 'PASS' && (council !== 'shoura' || vote.approved === TIERS[st.tier].shouraThreshold);
  }
  if (approval.status !== 'PRESIDENT_OVERRIDE') return false;
  const override = (st.overrideRecords || []).find((item) => item.id === approval.overrideId && item.council.toLowerCase() === council && item.proposalVersion === st.version && item.roundId === approval.roundId && item.status === 'PRESIDENT_OVERRIDE');
  const vote = (st.voteRecords || []).find((item) => item.panel === council && item.roundId === approval.roundId && item.proposalVersion === st.version && item.governanceVersion === GOVERNANCE_VERSION);
  return Boolean(override && override.reason && override.instruction && override.createdAt && override.to === (council === 'congress' ? 'SHOURA_REVIEW' : 'AUTHORITY') && vote && vote.result === override.originalResult && vote.result !== 'PASS');
}
function securityVerificationValid(id, item) {
  if (!requiresSecurityReassessment(item) || item.status !== 'RESOLVED') return false;
  const file = path.resolve(ROOT, item.verificationFile || '');
  return withinPath(file, propDir(id)) && fs.existsSync(file) && Boolean(item.verificationDigest) && createHash('sha256').update(fs.readFileSync(file)).digest('hex') === item.verificationDigest;
}
function activeCriticalBlockers(st, id) {
  return (st.objections || []).filter((item) => {
    const blocks = item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical');
    return blocks && (item.status === 'OPEN' || !securityVerificationValid(id, item));
  });
}
function requiresSecurityReassessment(item) {
  return item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical');
}
function complianceCheck(id, st, action, { finalVoteRequired = false } = {}) {
  const congressRound = latestRound(st, 'congress');
  const shouraRound = latestRound(st, 'shoura');
  const votePanel = action === 'SHOURA_VOTE' ? 'shoura' : 'congress';
  const voteRound = votePanel === 'shoura' ? shouraRound : congressRound;
  const latestVote = [...(st.voteRecords || [])].reverse().find(
    (item) => item.panel === votePanel && item.roundId === voteRound?.id
  );
  const planFile = latestPlan(id, st);
  const proposalRecord = (st.proposalVersions || []).find((item) => item.version === st.version);
  const currentProposalFile = st.version ? proposalFile(id, st.version) : null;
  const expectedCriteria = st.version && fs.existsSync(proposalFile(id, st.version))
    ? (fs.readFileSync(proposalFile(id, st.version), 'utf8').match(/^##\s+Acceptance criteria\s*\n([\s\S]*?)(?=^##\s|\s*$)/im)?.[1] || '').split(/\r?\n/).map((line) => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim()).filter(Boolean)
    : [];
  const latestQa = [...(st.qaRecords || [])].reverse().find((item) => item.proposalVersion === st.version && item.result === 'PASS');
  const qaCriteria = latestQa?.acceptanceCriteria || [];
  const result = evaluateCompliance(action, {
    tierConfig: TIERS[st.tier],
    state: {
      ...st,
      objections: (st.objections || []).map((item) =>
        requiresSecurityReassessment(item) && item.status === 'RESOLVED' && !securityVerificationValid(id, item)
          ? { ...item, status: 'OPEN', verificationInvalid: true }
          : item
      ),
    },
    panel: st.panels,
    round: {
      ...(voteRound || {}),
      questions: (st.questions || []).filter((item) => item.roundId === congressRound?.id),
      analyses: (st.analyses || []).filter((item) => item.roundId === congressRound?.id).map((item) => {
        const file = path.resolve(ROOT, item.file || '');
        let integrityValid = false;
        if (withinPath(file, propDir(id)) && fs.existsSync(file)) {
          const actualDigest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
          integrityValid = Boolean(item.digest && item.digest === actualDigest);
        }
        return { ...item, integrityValid };
      }),
      latestVote,
    },
    artifacts: {
      proposalExists: Boolean(currentProposalFile && proposalRecord?.digest && fs.existsSync(currentProposalFile) && createHash('sha256').update(fs.readFileSync(currentProposalFile)).digest('hex') === proposalRecord.digest),
      planExists: Boolean(planFile),
      planApproved: st.approvals?.shoura?.proposalVersion === st.version && st.approvals.shoura.planPath === st.planPath && st.approvals.shoura.planDigest === st.planDigest && Boolean(planFile) && st.planProposalVersion === st.version && ['APPROVED', 'PRESIDENT_OVERRIDE'].includes(st.approvals.shoura.status),
      congressAuthorized: validCouncilAuthorization(st, 'congress'),
      shouraAuthorized: validCouncilAuthorization(st, 'shoura'),
      finalVoteRequired,
      latestVote,
      historyExists: fs.existsSync(path.join(propDir(id), 'history.md')),
      shouraReviewExists: Boolean(st.implementationReview?.status === 'VERIFIED' && st.implementationReview.proposalVersion === st.version && st.implementationReview.reviewers?.length === st.panels.shoura.length && st.implementationReview.reviewers.every((item) => item.summary?.EVIDENCE && item.summary?.REMAINING_RISKS && item.summary?.REQUIRED_CORRECTIONS && item.summary?.FINAL_RECOMMENDATION) && st.implementationReview.criteria?.length > 0 && st.implementationReview.criteria.every((item) => ['IMPLEMENTED', 'NOT_APPLICABLE'].includes(item.status) && item.evidence?.length >= 5)),
      acceptanceCriteriaComplete: expectedCriteria.length > 0 && expectedCriteria.every((criterion) => qaCriteria.some((item) => item.criterion.trim().toLocaleLowerCase() === criterion.toLocaleLowerCase() && item.status === 'PASS' && item.verified === true)),
    },
  });
  st.gateRecords ||= [];
  st.gateRecords.push(result);
  writeState(id, st);
  appendHistory(id, 'compliance-gate', `${action}: ${result.status}${result.failures.length ? ` (${result.failures.map((item) => item.ruleId).join(', ')})` : ''}`);
  return result;
}
function stateGroup(state) {
  if (state.startsWith('CONGRESS')) return 'Congress';
  if (state.startsWith('SHOURA') || state === 'REVISION_REQUIRED') return 'Shoura';
  if (['AUTHORITY', 'QA_VALIDATION', 'QA_FAILED', 'AUTHORITY_REVIEW'].includes(state)) return 'Authority';
  if (state === 'IMPLEMENTATION_REVIEW') return 'Shoura';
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
  const plan = docs.filter((doc) => /(^|\/)(proposal-v\d+\.md|plan-\d+\.md)$/.test(doc.name));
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
    '## Tasks and execution evidence',
    '',
    `\`\`\`json\n${JSON.stringify({ tasks: st.tasks || [], executions: st.executionRecords || [] }, null, 2)}\n\`\`\``,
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

commands.session = ({ pos, flags }) => {
  const [action, id] = pos;
  if (action !== 'issue' || !id) die('usage: session issue <id> --agent <role> [--round <roundId>]');
  const st = readState(id);
  const agentId = String(flags.agent || '').trim();
  if (!validPanelAgent(st, agentId)) die(`unknown panel agent "${agentId}"`);
  const roundScope = flags.round && flags.round !== true ? String(flags.round).trim() : 'GLOBAL';
  const nonce = randomBytes(16).toString('hex');
  const key = ensureRuntimeKey(id);
  const sig = signAgentToken(id, key, agentId, roundScope, st.version, nonce);
  const token = `${agentId}.${roundScope}.${nonce}.${sig}`;
  st.agentSessions ||= [];
  st.agentSessions.push({
    id: nonce,
    agentId,
    roundId: roundScope,
    proposalVersion: st.version,
    revoked: false,
    createdAt: isoNow().iso,
  });
  writeState(id, st);
  appendHistory(id, 'runtime', `session token issued for ${agentId} (${roundScope})`);
  out({ token, agentId, roundId: roundScope, proposalVersion: st.version });
};

commands.new = ({ pos, flags }) => {
  const title = pos.join(' ').trim();
  if (!title)
    die('usage: new "<title>" [--tier simple|medium|complex]');
  const tier = flags.tier === 'full' ? 'complex' : flags.tier || 'complex';
  if (!TIERS[tier]) die(`unknown tier "${tier}"`);
  if (['congress', 'shoura', 'developers'].some((key) => flags[key] !== undefined))
    die('panel membership is fixed by trusted tier configuration');
  const congress = TIERS[tier].congress;
  const shoura = TIERS[tier].shoura;
  for (const a of congress) if (!CONGRESS.includes(a)) die(`unknown congress agent "${a}"`);
  for (const a of shoura) if (!SHOURA.includes(a)) die(`unknown shoura agent "${a}"`);
  const authority = { manager: 'authority-manager', developers: AUTHORITY_DEVELOPERS.slice(0, TIERS[tier].developers), qa: 'qa-engineer' };
  const idea = typeof flags.idea === 'string' && flags.idea.trim() ? flags.idea.trim() : title;

  const year = new Date().getFullYear();
  fs.mkdirSync(PROPOSALS, { recursive: true });
  const existing = fs
    .readdirSync(PROPOSALS)
    .filter((n) => n.startsWith(`LX-${year}-`))
    .map((n) => Number(n.slice(-3)))
    .filter(Number.isFinite);
  let sequence = (existing.length ? Math.max(...existing) : 0) + 1;
  let id;
  let dir;
  for (;;) {
    id = `LX-${year}-${pad(sequence++, 3)}`;
    dir = path.join(PROPOSALS, id);
    try {
      fs.mkdirSync(dir);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  writeNew(path.join(dir, 'idea.md'), `# Original request\n\n${idea}\n`);
  for (const sub of ['congress/rounds', 'shoura/rounds', 'shoura/reviews', 'revisions', 'authority/manager', 'authority/developers', 'authority/qa', 'presidential', 'plan', 'consultations', 'report'])
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const now = isoNow();
  const st = {
    id,
    schemaVersion: 2,
    taskId: uuidV7(),
    title,
    tier,
    governanceVersion: GOVERNANCE_VERSION,
    state: 'DRAFT',
    revision: 0,
    version: 0,
    counters: { congress: 0, shoura: 0, revision: 0, progress: 0, overrides: 0 },
    panels: { congress, shoura, authority },
    stageVisits: {},
    reviewCount: 0,
    stateRecordCount: 0,
    voteRecords: [],
    objections: [],
    executionRecords: [],
    rounds: [],
    questions: [],
    analyses: [],
    approvals: {},
    proposalVersions: [],
    obligations: [],
    gateRecords: [],
    consultations: [],
    agentSessions: [],
    createdAt: now.iso,
    updatedAt: now.iso,
    timezone: now.tz,
  };
  const key = randomBytes(32).toString('hex');
  fs.writeFileSync(path.join(dir, '.runtime-key'), `${key}\n`, { mode: 0o600 });
  st.integrity = { algorithm: 'HMAC-SHA256', digest: computeStateSeal(st, key), sealedAt: now.iso };
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(st, null, 2) + '\n');
  fs.writeFileSync(
    path.join(dir, 'history.md'),
    `# Decision history: ${id}\n\nAppend-only. One line per state transition, override or milestone.\n\n- ${now.iso} | runtime | created "${title}" tier=${tier}\n`
  );
  out({ id, taskId: st.taskId, dir: rel(dir), tier, panels: st.panels });
};

commands.state = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  if (!flags.to) return out(st);
  const to = String(flags.to);
  const actor = 'runtime';
  const reason = flags.reason ? ` | ${flags.reason}` : '';
  if (!ALL_STATES.includes(to)) die(`unknown state ${to}`);
  const from = st.state;
  if (TERMINAL.has(from)) die(`${id} is ${from}; no further transitions`);
  if (['CONGRESS_VOTING', 'SHOURA_REVIEW', 'SHOURA_VOTING', 'AUTHORITY'].includes(to)) {
    const proposal = proposalFile(id, st.version);
    if (!st.version || !fs.existsSync(proposal)) die(`${to} requires a current proposal version`);
  }
  if (to === 'CONGRESS_VOTING' && !st.counters.congress)
    die('Congress voting requires a recorded discussion round');
  if (to === 'SHOURA_VOTING' && !st.counters.shoura)
    die('Shoura voting requires an independent review round');
  let ok = (TRANSITIONS[from] || []).includes(to);
  const latestVote = (panel) => [...(st.voteRecords || [])].reverse().find((record) => record.panel === panel);
  if (from === 'CONGRESS_VOTING' && ['CONGRESS_REJECTED', 'CONGRESS_DELIBERATION', 'SHOURA_REVIEW'].includes(to)) {
    const vote = latestVote('congress');
    if (vote?.proposalVersion !== st.version || vote?.round !== st.counters.congress || vote?.governanceVersion !== GOVERNANCE_VERSION)
      die('Congress vote does not match the current proposal version, round, and governance configuration');
  }
  if (from === 'CONGRESS_VOTING' && to === 'SHOURA_REVIEW' && latestVote('congress')?.result !== 'PASS')
    die('Congress cannot advance without a complete passing tally');
  if (from === 'CONGRESS_VOTING' && to === 'CONGRESS_REJECTED' && latestVote('congress')?.result !== 'REJECT')
    die('Congress rejection requires a majority rejecting tally');
  if (from === 'CONGRESS_VOTING' && to === 'CONGRESS_DELIBERATION' && latestVote('congress')?.result !== 'NO_DECISION')
    die('Congress may reopen discussion only when its vote has no majority decision');
  if (from === 'SHOURA_VOTING' && to === 'SHOURA_APPROVED' && latestVote('shoura')?.result !== 'PASS')
    die('Shoura cannot approve without a complete passing tally');
  if (from === 'SHOURA_VOTING' && ['SHOURA_APPROVED', 'SHOURA_RETURNED', 'SHOURA_REJECTED', 'SHOURA_REVIEW'].includes(to)) {
    const vote = latestVote('shoura');
    if (vote?.proposalVersion !== st.version || vote?.round !== st.counters.shoura || vote?.governanceVersion !== GOVERNANCE_VERSION)
      die('Shoura vote does not match the current proposal version, round, and governance configuration');
  }
  if (from === 'SHOURA_APPROVED' && to === 'AUTHORITY') {
    const approval = latestVote('shoura');
    if (
      approval?.result !== 'PASS' ||
      approval.proposalVersion !== st.version ||
      approval.governanceVersion !== GOVERNANCE_VERSION
    )
      die('Authority cannot execute without current Shoura approval');
  }
  if (from === 'AUTHORITY' && to === 'QA_VALIDATION') {
    const tasks = st.tasks || [];
    if (tasks.length !== st.panels.authority.developers.length || st.panels.authority.developers.some((agent) => !tasks.some((task) => task.owner === agent && task.proposalVersion === st.version && task.status === 'READY_FOR_QA')))
      die('QA requires one current-version task ready for independent verification from each of the four developers');
  }
  if (from === 'QA_VALIDATION' && to === 'AUTHORITY_REVIEW') {
    if ((st.tasks || []).some((task) => task.status !== 'COMPLETED'))
      die('Authority review requires independent QA verification of every developer task');
  }
  if (
    from === 'SHOURA_VOTING' &&
    to === 'SHOURA_REJECTED' &&
    latestVote('shoura')?.result !== 'REJECT'
  )
    die('Shoura rejection requires a majority rejecting tally');
  if (from === 'SHOURA_VOTING' && to === 'SHOURA_RETURNED' && latestVote('shoura')?.result !== 'RETURN_FOR_REVISION')
    die('Shoura return requires a majority revision request');
  if (from === 'SHOURA_VOTING' && to === 'SHOURA_REVIEW' && latestVote('shoura')?.result !== 'NO_DECISION')
    die('Shoura may reopen review only when its vote has no majority decision');
  if (from === 'QA_VALIDATION' && ['AUTHORITY_REVIEW', 'QA_FAILED'].includes(to)) {
    const qa = st.qaRecords?.at(-1);
    const result = qa?.proposalVersion === st.version ? qa.result : 'UNVERIFIED';
    if (result !== (to === 'AUTHORITY_REVIEW' ? 'PASS' : 'FAIL'))
      die(`QA transition requires a recorded ${to === 'QA_FAILED' ? 'FAIL' : 'PASS'} result`);
  }
  if (from === 'IMPLEMENTATION_REVIEW' && to === 'PRESIDENT_ACCEPTANCE' && !st.implementationReview)
    die('President acceptance requires a recorded independent Shoura implementation review');
  const gateAction = to === 'CONGRESS_VOTING'
    ? 'CONGRESS_VOTE'
    : from === 'CONGRESS_VOTING' && to === 'SHOURA_REVIEW'
      ? 'CONGRESS_ADVANCE'
    : ['SHOURA_VOTING', 'SHOURA_APPROVED'].includes(to)
      ? 'SHOURA_VOTE'
      : to === 'AUTHORITY'
        ? 'EXECUTION'
        : ['COMPLETED', 'PRESIDENT_ACCEPTANCE'].includes(to)
          ? 'FINAL_CLOSURE'
          : 'TRANSITION';
  const gate = complianceCheck(id, st, gateAction, { finalVoteRequired: to === 'SHOURA_APPROVED' });
  if (gate.status !== 'PASS') die(JSON.stringify(gate));
  if (from === 'PRESIDENT_ACCEPTANCE' && to === 'COMPLETED')
    confirmConsolePhrase(`PRESIDENT ACCEPTS DELIVERY ${id}`, 'Final delivery acceptance');
  if (from === 'PRESIDENT_ACCEPTANCE' && to === 'PRESIDENT_REJECTED')
    confirmConsolePhrase(`PRESIDENT REJECTS DELIVERY ${id}`, 'Final delivery rejection');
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
    if (from === 'POSTPONED_SECURITY' && to === 'CONGRESS_DELIBERATION') {
    const reassessment = latestRound(st, 'congress');
    if (reassessment?.status === 'REASSESSMENT_PENDING') {
      reassessment.status = 'OPEN';
      appendRoundEvent(id, reassessment, 'REASSESSMENT_STARTED', 'Fresh questions, answers, independent analyses, evidence, and votes are required.');
    }
    if (st.securityPostponement) st.securityPostponement.status = 'REASSESSMENT_IN_PROGRESS';
  }
  const completedRound = from === 'CONGRESS_VOTING' ? latestRound(st, 'congress') : from === 'SHOURA_VOTING' ? latestRound(st, 'shoura') : null;
  if (completedRound && to !== from) {
    if ((completedRound.kind === 'congress' && to === 'SHOURA_REVIEW') || to === 'SHOURA_APPROVED') completedRound.status = 'APPROVED';
    else if (to === 'CONGRESS_REJECTED' || to === 'SHOURA_REJECTED') completedRound.status = 'REJECTED';
    else if (to === 'SHOURA_RETURNED') completedRound.status = 'RETURNED_FOR_REVISION';
    else if (to === 'CONGRESS_DELIBERATION' || to === 'SHOURA_REVIEW') completedRound.status = 'REOPENED';
    appendRoundEvent(id, completedRound, 'STAGE_TRANSITION', JSON.stringify({ from, to, resultingRoundStatus: completedRound.status, vote: latestVote(completedRound.kind)?.result || 'UNAVAILABLE' }, null, 2));
  }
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
  appendHistory(id, 'runtime', `stage snapshot written: ${record.file}`);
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
  const requiredState = { congress: 'CONGRESS_DELIBERATION', shoura: 'SHOURA_REVIEW', revision: 'REVISION_REQUIRED', progress: 'AUTHORITY' }[kind];
  if (st.state !== requiredState) die(`${kind} round can only open during ${requiredState}`);
  const [folder, prefix, subs] = map[kind];
  const pendingRound = latestRound(st, kind);
  if (pendingRound && pendingRound.proposalVersion === st.version && (pendingRound.status === 'REASSESSMENT_PENDING' || (pendingRound.status === 'OPEN' && pendingRound.securityObjectionId && st.securityPostponement?.status === 'REASSESSMENT_IN_PROGRESS')))
    return out({ id: pendingRound.id, kind, number: pendingRound.number, workdir: pendingRound.workdir, reused: true });
  st.counters[kind] = (st.counters[kind] || 0) + 1;
  const n = pad(st.counters[kind]);
  const roundId = `${id}-${kind.toUpperCase()}-${n}`;
  let workdir = null;
  if (subs !== null) {
    workdir = path.join(dir, folder, `${prefix}-${n}`);
    fs.mkdirSync(workdir, { recursive: true });
    for (const s of subs) fs.mkdirSync(path.join(workdir, s), { recursive: true });
  }
  st.rounds.push({
    id: roundId,
    kind,
    number: st.counters[kind],
    proposalVersion: st.version,
    previousRoundId: st.rounds.at(-1)?.id || null,
    status: 'OPEN',
    createdAt: isoNow().iso,
    workdir: workdir ? rel(workdir) : null,
  });
  const openedRound = st.rounds.at(-1);
  writeState(id, st);
  if (['congress', 'shoura'].includes(kind)) createRoundRecord(id, openedRound);
  appendHistory(id, 'runtime', `${kind} round ${n} opened`);
  out({ id: roundId, kind, number: st.counters[kind], workdir: workdir ? rel(workdir) : null });
};

commands.questions = ({ pos, flags }) => {
  const [id, action, questionId] = pos;
  const st = readState(id);
  const round = latestRound(st, 'congress');
  if (action === 'add') {
    if (st.state !== 'CONGRESS_DELIBERATION' || !round) die('questions can only be added during an open Congress round');
    const agentId = String(flags.agent || '');
    if (!st.panels.congress.includes(agentId)) die(`unknown Congress member "${agentId}"`);
    if (!flags['body-file']) die('--body-file is required');
    const inputFile = path.resolve(ROOT, String(flags['body-file']));
    if (!withinPath(inputFile, ROOT) || !fs.existsSync(inputFile)) die('--body-file must be an existing project file');
    const body = fs.readFileSync(inputFile, 'utf8');
    const auth = verifyAgentToken(id, st, extractToken(flags, body), agentId, round.id);
    if (!auth.ok) die(`agent identity verification failed for ${agentId}: ${auth.reason}`);
    const contextFile = st.version ? proposalFile(id, st.version) : path.join(propDir(id), 'idea.md');
    const context = fs.existsSync(contextFile) ? fs.readFileSync(contextFile, 'utf8') : st.title;
    const problems = checkQuestions(body, context);
    if (problems.length) die(`invalid questions for ${agentId}: ${problems.join('; ')}`);
    const existing = st.questions.filter((item) => item.roundId === round.id && item.agentId === agentId);
    if (existing.length) die(`${agentId} already submitted questions for ${round.id}`);
    const specialtyPath = path.join(ROLE_PROMPTS, `${agentId}.md`);
    const specialty = fs.existsSync(specialtyPath)
      ? fs.readFileSync(specialtyPath, 'utf8').match(/^#\s+(.+)$/m)?.[1]?.trim() || agentId
      : agentId;
    const records = [];
    for (let index = 1; index <= 3; index++) {
      const question = body.match(new RegExp(`^QUESTION ${index}:\\s*(.+)$`, 'im'))?.[1]?.trim();
      const reason = body.match(new RegExp(`^REASON ${index}:\\s*(.+)$`, 'im'))?.[1]?.trim();
      const affects = body.match(new RegExp(`^AFFECTS ${index}:\\s*(.+)$`, 'im'))?.[1]?.trim();
      if (!reason || !affects) die(`QUESTION ${index} requires REASON ${index} and AFFECTS ${index}`);
      const normalized = question.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
      if (st.questions.some((item) => item.roundId === round.id && item.normalizedText === normalized))
        die(`duplicate question in ${round.id}: ${question}`);
      records.push({
        id: `Q-${uuidV7()}`,
        roundId: round.id,
        agentId,
        specialty,
        text: question,
        normalizedText: normalized,
        reason,
        affects,
        directedTo: 'USER',
        answerStatus: 'PENDING',
        answer: null,
        createdAt: isoNow().iso,
      });
    }
    st.questions.push(...records);
    writeState(id, st);
    appendRoundEvent(id, round, 'QUESTIONS_SUBMITTED', JSON.stringify(records, null, 2));
    appendHistory(id, agentId, `three questions recorded for ${round.id}`);
    return out({ roundId: round.id, questions: records });
  }
  if (action === 'answer') {
    const question = st.questions.find((item) => item.id === questionId);
    if (!question) die(`question ${questionId} not found`);
    if (question.answerStatus !== 'PENDING') die(`question ${questionId} already has a final answer status`);
    const status = String(flags.status || 'ANSWERED').toUpperCase();
    if (!['ANSWERED', 'UNANSWERED'].includes(status)) die('--status must be ANSWERED or UNANSWERED');
    const answer = String(flags.text || '').trim();
    if (status === 'ANSWERED' && answer.length < 2) die('--text is required for ANSWERED');
    confirmConsolePhrase(`USER ANSWERS ${id} ${questionId} ${status}`, 'User question response');
    question.answerStatus = status;
    question.answer = status === 'ANSWERED'
      ? { questionId, text: answer, source: 'USER', recordedAt: isoNow().iso }
      : null;
    writeState(id, st);
    appendRoundEvent(id, round, 'PRESIDENT_ANSWER', JSON.stringify({ questionId, status, answer: question.answer }, null, 2));
    appendHistory(id, 'interactive-console-confirmation', `question ${questionId}: ${status}`);
    return out(question);
  }
  if (action === 'list') return out({ roundId: round?.id || null, questions: st.questions });
  die('usage: questions <id> add --agent <role> --body-file <file> | answer <question-id> --text <answer> [--status ANSWERED|UNANSWERED] | list');
};

commands.analysis = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  const round = latestRound(st, 'congress');
  if (st.state !== 'CONGRESS_DELIBERATION' || !round) die('analysis can only be recorded during an open Congress round');
  const agentId = String(flags.agent || '');
  if (!st.panels.congress.includes(agentId)) die(`unknown Congress member "${agentId}"`);
  if (st.analyses.some((item) => item.roundId === round.id && item.agentId === agentId))
    die(`${agentId} already submitted independent analysis for ${round.id}`);
  if (!flags['body-file']) die('--body-file is required');
  const inputFile = path.resolve(ROOT, String(flags['body-file']));
  if (!withinPath(inputFile, ROOT) || !fs.existsSync(inputFile)) die('--body-file must be an existing project file');
  const body = fs.readFileSync(inputFile, 'utf8');
  const auth = verifyAgentToken(id, st, extractToken(flags, body), agentId, round.id);
  if (!auth.ok) die(`agent identity verification failed for ${agentId}: ${auth.reason}`);
  if (body.trim().length < 100 || !body.includes('ASSUMPTIONS:') || !body.includes('EVIDENCE:') || !body.includes('RISKS:'))
    die('analysis must include substantive ASSUMPTIONS, EVIDENCE, and RISKS');
  for (const prior of st.analyses.filter((item) => item.roundId === round.id && item.agentId !== agentId)) {
    const priorFile = path.resolve(ROOT, prior.file);
    if (fs.existsSync(priorFile)) {
      const priorBody = fs.readFileSync(priorFile, 'utf8').replace(/^# Independent analysis:[\s\S]*?\n\n(?=[A-Z_]+:)/, '');
      if (textSimilarity(body, priorBody) >= 0.75)
        die(`independent analysis for ${agentId} is too similar to ${prior.agentId}`);
    }
  }
  const file = path.join(propDir(id), 'congress', `round-${pad(round.number)}`, 'analysis', `${agentId}.md`);
  const content = `# Independent analysis: ${agentId}\n\n- Round: ${round.id}\n- Proposal version: ${st.version}\n\n${body.trim()}\n`;
  const record = { id: uuidV7(), roundId: round.id, agentId, proposalVersion: st.version, file: rel(file), digest: createHash('sha256').update(content).digest('hex'), createdAt: isoNow().iso };
  writeNew(file, content);
  st.analyses.push(record);
  writeState(id, st);
  appendRoundEvent(id, round, 'INDEPENDENT_ANALYSIS', JSON.stringify(record, null, 2));
  appendHistory(id, agentId, `independent analysis recorded for ${round.id}`);
  out(record);
};

commands.objection = ({ pos, flags }) => {
  const [id, action, objectionId] = pos;
  const st = readState(id);
  st.objections ||= [];
  if (action === 'open') {
    const fromState = st.state;
    const role = String(flags.by || '');
    const summary = String(flags.text || '');
    const severity = String(flags.severity || 'major').toLowerCase();
    const type = String(flags.type || 'other').toLowerCase();
    const panel = st.state.startsWith('SHOURA') ? 'shoura' : 'congress';
    if (!['CONGRESS_DELIBERATION', 'SHOURA_REVIEW'].includes(st.state))
      die('objections can only be opened during discussion or independent review');
    if (!TIERS[st.tier][panel].includes(role)) die(`role ${role} is not a member of the active ${panel} panel`);
    if (!['critical', 'major', 'minor'].includes(severity)) die('--severity must be critical, major, or minor');
    if (!['security', 'data-loss', 'other'].includes(type)) die('--type must be security, data-loss, or other');
    if (type === 'security' && !['security-reviewer', 'security-reliability'].includes(role)) die('security blockers require an assigned security reviewer');
    if (summary.trim().length < 20) die('--text must describe a specific, actionable objection');
    if (!evidenceExists(flags.ref, id)) die('--ref must point to an existing evidence file or section');
    const number = st.objections.length + 1;
    const record = {
      id: `OB-${pad(number, 4)}`,
      proposalVersion: st.version,
      panel,
      round: st.counters[panel],
      by: role,
      severity,
      type,
      summary,
      evidence: String(flags.ref),
      status: 'OPEN',
      createdAt: isoNow().iso,
    };
    st.objections.push(record);
    if (requiresSecurityReassessment(record)) {
      const postponedRound = latestRound(st, panel);
      record.remediation = String(flags.remediation || 'Independent security remediation and verification required.');
      record.postponedRoundId = postponedRound?.id || null;
      if (postponedRound) {
        postponedRound.status = 'POSTPONED_SECURITY';
        postponedRound.postponedAt = isoNow().iso;
        appendRoundEvent(id, postponedRound, 'POSTPONED_SECURITY', JSON.stringify({ objectionId: record.id, reason: record.summary, evidence: record.evidence, remediation: record.remediation }, null, 2));
      }
      st.state = 'POSTPONED_SECURITY';
      st.securityPostponement = {
        objectionId: record.id,
        originalRoundId: record.postponedRoundId,
        reason: summary,
        remediation: record.remediation,
        status: 'POSTPONED_SECURITY',
        createdAt: record.createdAt,
      };
      const number = (st.counters.congress || 0) + 1;
      st.counters.congress = number;
      const reassessmentId = `${id}-CONGRESS-${pad(number)}`;
      const reassessmentDir = path.join(propDir(id), 'congress', `round-${pad(number)}`);
      fs.mkdirSync(reassessmentDir, { recursive: true });
      for (const child of ['analysis', 'challenge', 'revise', 'vote'])
        fs.mkdirSync(path.join(reassessmentDir, child), { recursive: true });
      record.reassessmentRoundId = reassessmentId;
      st.securityPostponement.reassessmentRoundId = reassessmentId;
      st.rounds.push({
        id: reassessmentId,
        kind: 'congress',
        number,
        proposalVersion: st.version,
        previousRoundId: record.postponedRoundId,
        status: 'REASSESSMENT_PENDING',
        securityObjectionId: record.id,
        createdAt: isoNow().iso,
        workdir: rel(reassessmentDir),
      });
      createRoundRecord(id, st.rounds.at(-1));
      appendRoundEvent(id, st.rounds.at(-1), 'SECURITY_REASSESSMENT', JSON.stringify({ objectionId: record.id, reason: record.summary, remediation: record.remediation, evidence: record.evidence }, null, 2));
      const stateRecord = writeStateRecord(id, st, fromState, 'POSTPONED_SECURITY');
      st.securityPostponement.stateRecord = stateRecord.file;
    }
    writeState(id, st);
    appendHistory(id, 'runtime', `objection opened: ${record.id} (${type}/${severity})`);
    return out(record);
  }
  if (action === 'resolve') {
    const record = st.objections.find((item) => item.id === objectionId && item.proposalVersion === st.version);
    if (!record) die(`objection ${objectionId} not found for current proposal version`);
    if (record.status !== 'OPEN') die(`objection ${objectionId} is not open`);
    const verifiedBy = String(flags['verified-by'] || '');
    if (!st.panels.shoura.includes(verifiedBy) || verifiedBy === record.by)
      die('--verified-by must be a different Shoura member from the objection author');
    const reassessment = latestRound(st, 'congress');
    if (!['CONGRESS_DELIBERATION', 'REVISION_REQUIRED', 'CONGRESS_VOTING'].includes(st.state))
      die('objections can only be resolved during an authorized remediation review');
    if (requiresSecurityReassessment(record) && reassessment?.id !== record.reassessmentRoundId)
      die('critical objection closure requires its fresh Congress reassessment round');
    if (requiresSecurityReassessment(record)) {
      const vote = [...(st.voteRecords || [])].reverse().find((item) => item.panel === 'congress' && item.roundId === reassessment.id && item.proposalVersion === st.version && item.governanceVersion === GOVERNANCE_VERSION);
      if (st.state !== 'CONGRESS_VOTING' || !vote || !['PASS', 'REJECT', 'NO_DECISION'].includes(vote.result))
        die('security objection closure requires completed fresh questions, answers, independent analyses, and a new Congress vote');
    }
    const resolution = String(flags.resolution || '');
    if (resolution.trim().length < 20) die('--resolution must explain the change or evidence');
    if (!evidenceExists(flags.ref, id)) die('--ref must point to an existing resolution artifact or section');
    if (requiresSecurityReassessment(record)) {
      const verificationPath = path.resolve(ROOT, String(flags['verification-file'] || ''));
      if (!flags['verification-file'] || !withinPath(verificationPath, propDir(id)) || !fs.existsSync(verificationPath))
        die('--verification-file must name an independent Shoura verification artifact inside this proposal record');
      const verification = fs.readFileSync(verificationPath, 'utf8');
      const verifiedRole = verification.match(/^VERIFIED_BY:\s*([a-z0-9-]+)\s*$/im)?.[1];
      const verifiedObjection = verification.match(/^OBJECTION_ID:\s*([A-Z0-9-]+)\s*$/im)?.[1];
      const verifiedEvidence = verification.match(/^EVIDENCE_REF:\s*(.+)\s*$/im)?.[1]?.trim();
      const verifiedResolution = verification.match(/^VERIFICATION:\s*([\s\S]+?)(?=^EVIDENCE_REF:|$)/im)?.[1]?.trim() || '';
      if (verifiedRole !== verifiedBy || verifiedObjection !== record.id || !verifiedEvidence || !evidenceExists(verifiedEvidence, id) || !meaningful(verifiedResolution, 30))
        die('independent Shoura verification artifact must identify reviewer, objection, evidence, and a substantive verification result');
      record.verificationFile = rel(verificationPath);
      record.verificationDigest = createHash('sha256').update(verification).digest('hex');
    }
    record.status = 'RESOLVED';
    record.resolution = resolution;
    record.resolutionEvidence = String(flags.ref);
    record.verifiedBy = verifiedBy;
    record.verificationStatus = 'VERIFIED';
    record.resolvedAt = isoNow().iso;
    if (requiresSecurityReassessment(record) && st.securityPostponement?.objectionId === record.id) {
      st.securityPostponement.status = 'REMEDIATION_VERIFIED';
      st.securityPostponement.closedAt = record.resolvedAt;
    }
    writeState(id, st);
    appendRoundEvent(id, reassessment, 'SECURITY_REMEDIATION_VERIFIED', JSON.stringify({ objectionId: record.id, resolution, evidence: record.resolutionEvidence, verifiedBy, verificationStatus: record.verificationStatus, vote: (st.voteRecords || []).find((item) => item.roundId === reassessment?.id)?.result || 'UNAVAILABLE' }, null, 2));
    appendHistory(id, 'runtime', `objection resolved: ${record.id}`);
    return out(record);
  }
  die('usage: objection <id> open --by <panel-role> --text <text> --ref <file[#section]> [--severity critical|major|minor] [--type security|data-loss|other] | resolve <objection-id> --resolution <text> --ref <file[#section]>');
};

commands.task = ({ pos, flags }) => {
  const [id, action, taskId] = pos;
  const st = readState(id);
  st.tasks ||= [];
  if (action === 'add') {
    if (st.state !== 'AUTHORITY') die('tasks can only be assigned during AUTHORITY');
    const managerActor = String(flags.actor || '');
    if (managerActor !== st.panels.authority.manager) die('only the assigned Authority Manager may assign Authority tasks');
    const managerAuth = verifyAgentToken(id, st, extractToken(flags), managerActor);
    if (!managerAuth.ok) die(`agent identity verification failed for ${managerActor}: ${managerAuth.reason}`);
    const nextId = String(flags['task-id'] || '');
    const owner = String(flags.owner || '');
    const summary = String(flags.text || '');
    const files = listOf(flags.files);
    if (!/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(nextId)) die('--task-id must be a stable uppercase task ID');
    if (!st.panels.authority.developers.includes(owner)) die('--owner must be one of the four assigned Developers');
    if (st.tasks.some((task) => task.owner === owner)) die(`${owner} already owns a task in this implementation plan`);
    if (summary.trim().length < 20) die('--text must describe the task and its acceptance criteria');
    if (!files.length || files.some((file) => path.isAbsolute(file) || file.split(/[\\/]/).includes('..') || path.resolve(ROOT, file) === ROOT))
      die('--files must list one or more project-relative paths');
    const normalizedFiles = files.map((file) => path.resolve(ROOT, file));
    for (let index = 0; index < normalizedFiles.length; index++)
      for (let other = index + 1; other < normalizedFiles.length; other++)
        if (withinPath(normalizedFiles[index], normalizedFiles[other]) || withinPath(normalizedFiles[other], normalizedFiles[index]))
          die('task file ownership overlaps within the task');
    if (st.tasks.some((task) => task.id === nextId)) die(`task ${nextId} already exists`);
    const owned = st.tasks.flatMap((task) => task.files.map((file) => path.resolve(ROOT, file)));
    const conflicts = normalizedFiles.filter((file) => owned.some((existing) => withinPath(file, existing) || withinPath(existing, file)));
    if (conflicts.length) die(`file ownership overlaps: ${conflicts.join(', ')}`);
    const task = { id: nextId, owner, summary, files, reportNumber: st.tasks.length + 1, proposalVersion: st.version, status: 'PENDING', retries: 0, executionIds: [] };
    st.tasks.push(task);
    writeState(id, st);
    writeTaskReports(id, task);
    appendHistory(id, 'runtime', `task created: ${nextId} (${owner})`);
    return out(task);
  }
  const task = st.tasks.find((item) => item.id === taskId);
  if (!task) die(`task ${taskId} not found`);
  if (task.proposalVersion !== st.version) die(`task ${taskId} belongs to a stale proposal version`);
  const actor = String(flags.actor || '');
  const actorAuth = verifyAgentToken(id, st, extractToken(flags), actor);
  if (!actorAuth.ok) die(`agent identity verification failed for ${actor}: ${actorAuth.reason}`);
  if (action === 'start' && actor === task.owner && st.state === 'AUTHORITY' && ['PENDING', 'RETRY'].includes(task.status)) task.status = 'IN_PROGRESS';
  else if (action === 'retry' && task.status === 'FAILED' && task.retries < 2) {
    if (actor !== task.owner || st.state !== 'AUTHORITY') die('only the assigned Developer may retry this task');
    task.retries += 1;
    task.status = 'RETRY';
  } else if (action === 'complete') {
    const executionId = String(flags.execution || '');
    const execution = st.executionRecords.find((record) => record.id === executionId && record.taskId === taskId);
    if (actor !== task.owner || st.state !== 'AUTHORITY' || task.status !== 'IN_PROGRESS' || !validExecutionRecord(id, execution) || execution.executionRole !== task.owner)
      die(`task ${taskId} requires its assigned Developer's successful implementation record`);
    task.status = 'READY_FOR_QA';
    task.implementationExecution = executionId;
  } else if (action === 'verify') {
    const executionId = String(flags.execution || '');
    const execution = st.executionRecords.find((record) => record.id === executionId && record.taskId === taskId);
    const qa = [...(st.qaRecords || [])].reverse().find((item) => item.proposalVersion === st.version && item.result === 'PASS');
    const criteriaVerified = qa?.acceptanceCriteria?.length > 0 && qa.acceptanceCriteria.every((item) => item.status === 'PASS' && item.verified === true);
    if (actor !== st.panels.authority.qa || st.state !== 'QA_VALIDATION' || task.status !== 'READY_FOR_QA' || !validExecutionRecord(id, execution) || execution.executionRole !== st.panels.authority.qa || !criteriaVerified)
      die(`task ${taskId} requires independent QA verification with a successful test execution`);
    task.status = 'COMPLETED';
    task.verifiedBy = actor;
    task.verificationExecution = executionId;
  } else if (action === 'fail') {
    if (actor !== task.owner || st.state !== 'AUTHORITY') die('only the assigned Developer may record task failure');
    const reason = String(flags.reason || '');
    if (reason.trim().length < 10) die('--reason must explain the failure');
    task.status = 'FAILED';
    task.failure = reason;
  } else die('usage: task <ID> add|start|complete|verify|fail|retry <task-id> [options]');
  writeState(id, st);
  appendTaskEvent(id, task, actor, action.toUpperCase(), flags.execution ? `Execution ${flags.execution}` : task.failure || '');
  appendHistory(id, 'runtime', `task ${taskId}: ${task.status}`);
  out(task);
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
  let versionRecord = null;
  let appendReport = false;
  if (kind === 'idea') file = path.join(dir, 'report', 'idea.md');
  else if (kind === 'proposal') {
    if (String(flags.actor || '') !== 'PRESIDENT') die('only PRESIDENT may create or revise the Proposal');
    if (!['DRAFT', 'CONGRESS_DELIBERATION', 'REVISION_REQUIRED'].includes(st.state))
      die('proposal versions can only be created before voting or during revision');
    const previousVersion = st.version;
    const required = ['Problem statement', 'Objective', 'Scope', 'Proposed solution', 'Functional requirements', 'Non-functional requirements', 'Security requirements', 'Constraints', 'Dependencies', 'Risks', 'Assumptions', 'Acceptance criteria', 'Expected results', 'Congress decisions', 'Voting record', 'Related round references', 'Outstanding obligations'];
    const missing = required.filter((heading) => !new RegExp(`^#{1,6}\\s+.*${heading}`, 'im').test(body));
    if (missing.length) die(`proposal is incomplete; missing: ${missing.join(', ')}`);
    st.version += 1;
    const createdBy = String(flags['created-by'] || (previousVersion === 0 ? 'PRESIDENT' : ''));
    if (createdBy !== 'PRESIDENT') die('Proposal creator must match the authorized PRESIDENT actor');
    const reason = String(flags.reason || (previousVersion === 0 ? 'Initial proposal' : ''));
    if (!createdBy || !reason) die('proposal revisions require --created-by and --reason');
    st.proposalStatus = 'PENDING';
    st.planStatus = 'PENDING';
    st.planPath = null;
    st.planProposalVersion = null;
    st.planDigest = null;
    st.approvals.congress = null;
    st.approvals.shoura = null;
    st.objections = (st.objections || []).flatMap((objection) =>
      objection.proposalVersion === previousVersion && objection.status === 'OPEN'
        ? [objection, { ...objection, proposalVersion: st.version, carriedFromVersion: previousVersion }]
        : [objection]
    );
    file = proposalFile(id, st.version);
    versionRecord = {
      version: st.version,
      previousVersion,
      previousFile: previousVersion ? rel(proposalFile(id, previousVersion)) : null,
      file: rel(file),
      createdBy,
      reason,
      createdAt: isoNow().iso,
    };
    st.proposalVersions ||= [];
    st.proposalVersions.push(versionRecord);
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
    file = roundRecordPath(id, latestRound(st, 'congress'));
    appendReport = true;
  } else if (kind === 'shoura') {
    if (!st.counters.shoura) die('run "round <id> shoura" first');
    file = path.join(dir, 'shoura', 'reviews', `review-${N(st.counters.shoura)}.md`);
    appendReport = true;
  } else if (kind === 'revision') {
    if (!st.counters.revision) die('run "round <id> revision" first');
    file = path.join(dir, 'revisions', `revision-${N(st.counters.revision)}.md`);
  } else if (kind === 'progress') {
    if (!st.counters.progress) die('run "round <id> progress" first');
    file = path.join(dir, 'authority', `progress-${N(st.counters.progress)}.md`);
  } else if (kind === 'plan') {
    if (st.state !== 'SHOURA_REVIEW' || !st.counters.shoura) die('Shoura plans can only be created during an open review round');
    if (!st.panels.shoura.includes(String(flags.actor || ''))) die('only an assigned Shoura reviewer may create the execution Plan');
    const planAuth = verifyAgentToken(id, st, extractToken(flags, body), String(flags.actor || ''), latestRound(st, 'shoura')?.id || null);
    if (!planAuth.ok) die(`agent identity verification failed for ${flags.actor}: ${planAuth.reason}`);
    if (!validCouncilAuthorization(st, 'congress')) die('Shoura Plan requires current Congress authorization');
    const planText = body;
    const required = ['Objective', 'Scope', 'Functional requirements', 'Non-functional requirements', 'Security requirements', 'Task breakdown', 'Dependencies', 'Expected files', 'Implementation sequence', 'Risks', 'Tests', 'Acceptance criteria', 'Verification procedures', 'Rollback procedures', 'Stop conditions', 'Constraints', 'Outstanding obligations'];
    const missing = required.filter((heading) => !new RegExp(`^#{1,6}\\s+${heading}`, 'im').test(planText));
    if (missing.length) die(`Shoura execution plan is incomplete; missing: ${missing.join(', ')}`);
    const proposalCriteria = (fs.readFileSync(proposalFile(id, st.version), 'utf8').match(/^##\s+Acceptance criteria\s*\n([\s\S]*?)(?=^##\s|\s*$)/im)?.[1] || '').split(/\r?\n/).map((line) => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim().toLocaleLowerCase()).filter(Boolean);
    const planCriteria = (planText.match(/^##\s+Acceptance criteria\s*\n([\s\S]*?)(?=^##\s|\s*$)/im)?.[1] || '').split(/\r?\n/).map((line) => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim().toLocaleLowerCase()).filter(Boolean);
    if (!proposalCriteria.length || JSON.stringify([...planCriteria].sort()) !== JSON.stringify([...proposalCriteria].sort()))
      die('Shoura plan acceptance criteria must exactly match the current approved Proposal');
    file = path.join(dir, 'plan', `plan-${N(st.counters.shoura)}.md`);
  }
  else if (kind === 'qa') file = nextNumberedReport(path.join(dir, 'authority', 'qa'), 'report');
  else if (kind === 'delivery') {
    if (st.state !== 'PRESIDENT_ACCEPTANCE') die('delivery reports can only be created during PRESIDENT_ACCEPTANCE');
    file = path.join(dir, 'report', `authority-delivery-v${st.version}.md`);
  }
  else die(`unknown kind "${kind}"`);
  const versionMetadata = versionRecord ? `\n\n## Version metadata\n\n- Version: ${versionRecord.version}\n- Previous version: ${versionRecord.previousVersion || 'none'}\n- Previous artifact: ${versionRecord.previousFile || 'none'}\n- Created by: ${versionRecord.createdBy}\n- Reason: ${versionRecord.reason}\n- Created at: ${versionRecord.createdAt}\n` : '';
  const reportContent = kind === 'qa'
    ? body.replace(/^\s*\n/, '')
    : header(st, kind, flags, rel(file)) + body.replace(/^\s*\n/, '') + versionMetadata;
  if (appendReport) {
    const round = latestRound(st, kind);
    if (!fs.existsSync(file)) createRoundRecord(id, round);
    if (fs.readFileSync(file, 'utf8').includes('## Council report')) die(`Council report already exists for round ${round.number}`);
    fs.appendFileSync(file, `\n## Council report\n\n${reportContent}`);
  } else writeNew(file, reportContent);
  if (kind === 'proposal') {
    versionRecord.digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    writeState(id, st);
  }
  if (kind === 'plan') {
    st.planPath = rel(file);
    st.planProposalVersion = st.version;
    st.planDigest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    st.planStatus = 'PENDING';
    writeState(id, st);
  }
  appendHistory(id, 'runtime', `report written: ${rel(file)}`);
  out({ file: rel(file), version: st.version, versionRecord });
};

commands.review = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  if (st.state !== 'IMPLEMENTATION_REVIEW') die('Shoura implementation review can only be recorded during IMPLEMENTATION_REVIEW');
  if (!flags.dir) die('--dir must contain one independent report per Shoura member');
  const sourceDir = path.resolve(ROOT, String(flags.dir));
  if (!withinPath(sourceDir, propDir(id))) die('--dir must be inside the proposal record');
  const proposal = fs.readFileSync(proposalFile(id, st.version), 'utf8');
  const acceptance = proposal.match(/^##\s+Acceptance criteria\s*\n([\s\S]*?)(?=^##\s|\s*$)/im)?.[1] || '';
  const criteria = acceptance.split(/\r?\n/).map((line) => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim()).filter(Boolean);
  if (!criteria.length) die('approved Proposal must list acceptance criteria as bullets for final review');
  const allowed = new Set(['IMPLEMENTED', 'PARTIALLY_IMPLEMENTED', 'NOT_IMPLEMENTED', 'FAILED_VERIFICATION', 'NOT_APPLICABLE']);
  const file = path.join(propDir(id), 'report', `final-review-v${st.version}.md`);
  if (fs.existsSync(file)) die(`final review already exists for Proposal version ${st.version}`);
  const reviewers = [];
  const rows = [];
  for (const agentId of st.panels.shoura) {
    const source = path.join(sourceDir, `${agentId}.md`);
    if (!fs.existsSync(source)) die(`missing independent Shoura implementation review: ${agentId}`);
    const body = fs.readFileSync(source, 'utf8');
    const reviewAuth = verifyAgentToken(id, st, extractToken(flags, body), agentId, latestRound(st, 'shoura')?.id || null);
    if (!reviewAuth.ok) die(`agent identity verification failed for ${agentId}: ${reviewAuth.reason}`);
    const requiredSections = ['IMPLEMENTED', 'NOT_IMPLEMENTED', 'PARTIALLY_IMPLEMENTED', 'DEVIATIONS', 'FAILED_TESTS', 'EVIDENCE', 'REMAINING_RISKS', 'REQUIRED_CORRECTIONS', 'FINAL_RECOMMENDATION'];
    const missingSections = requiredSections.filter((section) => !new RegExp(`^${section}:\\s*.+`, 'im').test(body));
    if (missingSections.length) die(`${agentId} review lacks required findings: ${missingSections.join(', ')}`);
    const agentRows = [...body.matchAll(/^\|\s*([^|]+?)\s*\|\s*(IMPLEMENTED|PARTIALLY_IMPLEMENTED|NOT_IMPLEMENTED|FAILED_VERIFICATION|NOT_APPLICABLE)\s*\|\s*([^|]+?)\s*\|\s*$/gim)];
    const reported = new Map(agentRows.map(([, criterion, status, evidence]) => [criterion.trim(), { status: status.toUpperCase(), evidence: evidence.trim() }]));
    const missing = criteria.filter((criterion) => !reported.has(criterion) || !allowed.has(reported.get(criterion).status) || reported.get(criterion).evidence.length < 5);
    if (missing.length) die(`${agentId} review lacks a valid result and evidence for: ${missing.join('; ')}`);
    const summary = Object.fromEntries(requiredSections.map((section) => [section, body.match(new RegExp(`^${section}:\\s*(.+)$`, 'im'))?.[1]?.trim() || '']));
    const agentReport = path.join(propDir(id), 'shoura', 'agents', agentId, `round-${pad(st.counters.shoura)}.md`);
    reviewers.push({ agentId, report: rel(agentReport), sourceReport: rel(source), summary, body });
    for (const criterion of criteria) rows.push({ criterion, reviewer: agentId, ...reported.get(criterion) });
  }
  for (const reviewer of reviewers) {
    for (const other of reviewers) {
      if (reviewer.agentId !== other.agentId && textSimilarity(reviewer.body, other.body) >= 0.8)
        die(`Shoura implementation review for ${reviewer.agentId} is too similar to ${other.agentId}`);
    }
    const file = path.resolve(ROOT, reviewer.report);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('## Implementation review'))
      die(`${reviewer.agentId} implementation review already exists for this Shoura round`);
  }
  for (const reviewer of reviewers) {
    for (const other of reviewers) {
      if (reviewer.agentId !== other.agentId && textSimilarity(reviewer.body, other.body) >= 0.8)
        die(`Shoura implementation review for ${reviewer.agentId} is too similar to ${other.agentId}`);
    }
    const file = path.resolve(ROOT, reviewer.report);
    const section = `\n## Implementation review\n\n${reviewer.body.trim()}\n`;
    if (fs.existsSync(file)) fs.appendFileSync(file, section);
    else writeNew(file, `# Shoura implementation review: ${reviewer.agentId}\n${section}`);
    reviewer.digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  const body = [
    `# Independent Shoura implementation review: ${id}`,
    '',
    `- Proposal version: ${st.version}`,
    `- Reviewers: ${reviewers.map((item) => item.agentId).join(', ')}`,
    `- Execution history: ${rel(path.join(propDir(id), 'history.md'))}`,
    '',
    '## Acceptance criteria',
    '',
    '| Criterion | Reviewer | Status | Evidence |',
    '|---|---|---|---|',
    ...rows.map((item) => `| ${item.criterion} | ${item.reviewer} | ${item.status} | ${item.evidence} |`),
    '',
    '## Independent reports',
    '',
    ...reviewers.flatMap((item) => [`### ${item.agentId}`, '', ...Object.entries(item.summary).map(([key, value]) => `- ${key}: ${value}`), `- Report: ${item.report} (SHA-256 ${item.digest})`, '']),
    '',
    '## Outstanding risks',
    '',
    'Record every partial, missing, failed, or not applicable requirement and its evidence in the linked reviewer reports.',
    '',
  ].join('\n');
  writeNew(file, body);
  const allImplemented = rows.every((item) => ['IMPLEMENTED', 'NOT_APPLICABLE'].includes(item.status));
  st.implementationReview = {
    status: allImplemented ? 'VERIFIED' : 'PARTIALLY_IMPLEMENTED',
    proposalVersion: st.version,
    file: rel(file),
    reviewers: reviewers.map(({ body: _body, ...reviewer }) => reviewer),
    criteria: rows,
    recordedAt: isoNow().iso,
  };
  writeState(id, st);
  appendHistory(id, 'Shoura', `implementation review recorded: ${st.implementationReview.status}`);
  out(st.implementationReview);
};

commands.consultation = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  if (['COMPLETED', 'EXECUTION_CANCELLED'].includes(st.state)) die('consultations cannot be added after workflow closure');
  for (const key of ['entity', 'purpose', 'questions', 'response', 'evidence', 'classification'])
    if (!flags[key] || flags[key] === true) die(`--${key} is required`);
  const validClassifications = ['VERIFIED_FACT', 'UNVERIFIED_ASSUMPTION', 'TECHNICAL_OPINION', 'RECOMMENDATION', 'RISK'];
  const classification = String(flags.classification).toUpperCase();
  if (!validClassifications.includes(classification)) die(`--classification must be ${validClassifications.join('|')}`);
  const record = {
    id: `CONS-${uuidV7()}`,
    requestingPresident: 'PRESIDENT',
    entity: String(flags.entity),
    purpose: String(flags.purpose),
    questions: String(flags.questions),
    response: String(flags.response),
    evidence: String(flags.evidence),
    classification,
    relatedRoundId: latestRound(st, 'congress')?.id || latestRound(st, 'shoura')?.id || null,
    recordedAt: isoNow().iso,
    votingRights: false,
    executivePermissions: false,
  };
  const file = path.join(propDir(id), 'consultations', `${record.id}.md`);
  const body = `# Independent consultation ${record.id}\n\n- Requesting President: ${record.requestingPresident}\n- Entity: ${record.entity}\n- Purpose: ${record.purpose}\n- Related round: ${record.relatedRoundId || 'none'}\n- Classification: ${record.classification}\n- Recorded at: ${record.recordedAt}\n- Voting rights: none\n- Executive permissions: none\n\n## Questions\n\n${record.questions}\n\n## Response\n\n${record.response}\n\n## Evidence\n\n${record.evidence}\n`;
  writeNew(file, body);
  record.file = rel(file);
  st.consultations.push(record);
  writeState(id, st);
  appendHistory(id, 'President', `independent consultation recorded: ${record.id}`);
  out(record);
};

commands.obligation = ({ pos, flags }) => {
  const [id, obligationId] = pos;
  const st = readState(id);
  const item = st.obligations.find((entry) => entry.id === obligationId);
  if (!item) die(`obligation ${obligationId} not found`);
  if (item.status === 'COMPLETED') die(`obligation ${obligationId} is already complete`);
  const evidence = String(flags.evidence || '');
  if (!evidenceExists(evidence, id)) die('--evidence must reference a verifiable artifact in the project');
  confirmConsolePhrase(`PRESIDENT CLOSES OBLIGATION ${id} ${obligationId}`, 'Presidential obligation closure');
  item.status = 'COMPLETED';
  item.evidence = evidence;
  item.completedAt = isoNow().iso;
  writeState(id, st);
  appendHistory(id, 'interactive-console-confirmation', `obligation completed: ${obligationId}`);
  out(item);
};

function parseDecision(text) {
  const m = text.match(/^\s*DECISION:\s*([A-Z_]+)/m);
  return m ? m[1] : null;
}
function meaningful(text = '', min = 20) {
  const value = text.replace(/^\s*(?:JUSTIFICATION|EVIDENCE|OBJECTIONS_ADDRESSED):\s*/i, '').trim();
  return value.length >= min && !/^(?:none|n\/a|tbd|todo|because i think so)[.! ]*$/i.test(value);
}
function writeVoteReports(id, st, panel, record, voteDir) {
  const reports = [];
  for (const agentId of st.panels[panel]) {
    const voteText = fs.readFileSync(path.join(voteDir, `${agentId}.md`), 'utf8').trim();
    const questions = panel === 'congress'
      ? st.questions.filter((item) => item.roundId === record.roundId && item.agentId === agentId)
      : [];
    const analysisRecord = st.analyses.find((item) => item.roundId === record.roundId && item.agentId === agentId);
    const analysis = analysisRecord && fs.existsSync(path.resolve(ROOT, analysisRecord.file))
      ? fs.readFileSync(path.resolve(ROOT, analysisRecord.file), 'utf8').trim()
      : 'No independent analysis artifact.';
    const questionText = questions.length
      ? questions.map((item) => `### ${item.id}\n\n- Specialty: ${item.specialty}\n- Question: ${item.text}\n- Reason: ${item.reason}\n- Affects: ${item.affects}\n- Answer status: ${item.answerStatus}\n- User answer: ${item.answer?.text || 'unanswered'}\n`).join('\n')
      : 'Not applicable.\n';
    const roleFile = path.join(ROLE_PROMPTS, `${agentId}.md`);
    const specialty = fs.existsSync(roleFile) ? fs.readFileSync(roleFile, 'utf8').match(/^#\s+(.+)$/m)?.[1]?.trim() || agentId : agentId;
    const file = panel === 'congress'
      ? path.join(propDir(id), 'congress', 'agents', agentId, `round-${pad(record.round)}.md`)
      : path.join(propDir(id), 'shoura', 'agents', agentId, `round-${pad(record.round)}.md`);
    const body = [
      `# Independent report: ${agentId}`,
      '',
      `- Specialty: ${specialty}`,
      `- Round: ${record.roundId}`,
      `- Proposal version: ${record.proposalVersion}`,
      '',
      '## Questions and user answers',
      '',
      questionText,
      '## Independent analysis',
      '',
      analysis,
      '## Evidence, risks, objections, and recommendations',
      '',
      voteText,
      '## Final vote',
      '',
      `- Vote: ${record.votes[agentId]}`,
      `- Reason: ${voteText.match(/^JUSTIFICATION:\s*(.+)$/im)?.[1] || 'not provided'}`,
      `- Evidence status: ${record.evidenceChecks[agentId]?.status || 'UNAVAILABLE'}`,
      `- Unresolved issues: ${record.blockers.length ? record.blockers.map((item) => item.id).join(', ') : 'none recorded'}`,
      '',
    ].join('\n');
    if (!fs.existsSync(file)) writeNew(file, body);
    reports.push(rel(file));
  }
  if (panel === 'shoura') {
    const reviewFile = path.join(propDir(id), 'shoura', 'reviews', `review-${pad(record.round)}.md`);
    const tally = [
      `\n## Tally ${record.recordedAt}`,
      '',
      `- Round ID: ${record.roundId}`,
      `- Proposal version: ${record.proposalVersion}`,
      `- Plan: ${st.planPath || 'missing'}`,
      `- Result: ${record.result}`,
      `- Explicit approvals: ${record.approved}/4`,
      `- Votes: ${Object.entries(record.votes).map(([agent, vote]) => `${agent}=${vote}`).join(', ')}`,
      '- Independent agent reports:',
      ...reports.map((report) => `  - ${report}`),
      '',
    ].join('\n');
    if (fs.existsSync(reviewFile)) fs.appendFileSync(reviewFile, tally);
    else writeNew(reviewFile, `# Shoura review record: ${id}\n${tally}`);
  }
  return reports;
}
function questionTokens(value) {
  return new Set(
    value
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(
        (word) =>
          [...word].length > 3 &&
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
  const questions = [...text.matchAll(/^QUESTION\s+[123]:\s*(.+[?؟])\s*$/gim)].map((match) => match[1].trim());
  const numbered = [...text.matchAll(/^QUESTION\s+\d+:/gim)];
  const problems = [];
  if (questions.length !== 3 || numbered.length !== 3) return ['expected exactly QUESTION 1, QUESTION 2, and QUESTION 3'];
  const tokens = questions.map(questionTokens);
  if (tokens.some((set) => set.size < 5)) problems.push('question is too shallow or generic');
  if (questions.some((question) => (question.match(/[?؟]/g) || []).length !== 1))
    problems.push('each question must contain one question');
  const interrogatives = questions.map((question) =>
    [...question.matchAll(/\b(?:what|when|where|which|who|why|how)\b|(?<![\p{L}\p{N}])(?:\u0645\u0627\u0630\u0627|\u0643\u064a\u0641|\u0644\u0645\u0627\u0630\u0627|\u0647\u0644|\u0645\u062a\u0649|\u0623\u064a\u0646|\u0623\u064a|\u0645\u0646)(?![\p{L}\p{N}])/giu)].length
  );
  if (interrogatives.some((count) => count > 1)) problems.push('question contains multiple interrogatives');
  const challenge = /\b(?:assumption|alternative|trade.?off|risk|failure|fail|rollback|recover|prove|evidence|measure|impact|boundary|limit|under what|if)\b|(?:افتراض|بديل|مخاطر|خطر|فشل|تراجع|استعادة|دليل|قياس|أثر|حدود|إذا|تحت أي)/iu;
  if (questions.some((question) => !challenge.test(question)))
    problems.push('question does not challenge an assumption, risk, trade-off, or failure path');
  for (let left = 0; left < tokens.length; left++) {
    for (let right = left + 1; right < tokens.length; right++) {
      const overlap = [...tokens[left]].filter((word) => tokens[right].has(word)).length /
        Math.max(1, Math.min(tokens[left].size, tokens[right].size));
      if (overlap >= 0.6) problems.push('questions overlap substantially');
    }
  }
  if (questions.some((question) => /^(?:what do you think|any thoughts|any concerns|is this okay|do you agree)\??$/i.test(question)))
    problems.push('question is generic');
  const contextTokens = questionTokens(context);
  if (contextTokens.size)
    questions.forEach((question, index) => {
      if ([...questionTokens(question)].filter((word) => contextTokens.has(word)).length < 2)
        problems.push(`question ${index + 1} has too few terms tied to task context`);
    });
  return problems;
}
const REASONING_SECTIONS = [
  'MAIN_POSITION:',
  'ASSUMPTIONS:',
  'STRONGEST_COUNTERARGUMENT:',
  'DECISION_CHANGING_EVIDENCE:',
  'SUPPORTING_EVIDENCE:',
  'RISKS_AND_LIMITATIONS:',
];
const SECTIONS = ['DECISION:', ...REASONING_SECTIONS, 'FINDINGS:', 'RISKS:', 'RECOMMENDATIONS:', 'REQUIRED_ACTIONS:'];

commands.tally = ({ pos, flags }) => {
  const id = pos[0];
  const st = readState(id);
  const panel = flags.panel;
  if (!VOTES[panel]) die('--panel congress|shoura required');
  if (!flags.dir) die('--dir <directory holding <agent>.md files> required');
  if (flags.expect !== undefined || flags.threshold !== undefined)
    die('panel membership and approval threshold are fixed by trusted governance configuration');
  const requiredState = panel === 'congress' ? 'CONGRESS_VOTING' : 'SHOURA_VOTING';
  if (st.state !== requiredState) die(`${panel} votes are only accepted during ${requiredState}`);
  if (flags.objections === undefined || flags.objections === true)
    die('--objections <comma-separated IDs|none> is required');
  const expect = TIERS[st.tier][panel];
  if (!expect.length) die(`panel "${panel}" is empty for tier ${st.tier}`);
  const threshold = TIERS[st.tier][`${panel}Threshold`];
  const dirAbs = path.resolve(ROOT, String(flags.dir));
  if (!withinPath(dirAbs, propDir(id))) die('--dir must be inside this proposal record');
  const votes = {};
  const voteBodies = {};
  const evidenceChecks = {};
  const missing = [];
  const invalid = [];
  const currentObjections = (st.objections || []).filter((item) => item.proposalVersion === st.version);
  const requiredObjections = currentObjections.map((item) => item.id);
  const objections = /^none$/i.test(String(flags.objections).trim()) ? [] : listOf(flags.objections);
  if (JSON.stringify([...objections].sort()) !== JSON.stringify([...requiredObjections].sort()))
    die(`objection list must match recorded objections: ${requiredObjections.length ? requiredObjections.join(',') : 'none'}`);
  const blockers = panel === 'shoura'
    ? currentObjections.filter((item) => item.status === 'OPEN' && (item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical')))
    : [];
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
    const currentRoundId = (panel === 'congress' ? latestRound(st, 'congress') : latestRound(st, 'shoura'))?.id || null;
    const voteAuth = verifyAgentToken(id, st, extractToken({}, text), agent, currentRoundId);
    if (!voteAuth.ok) {
      invalid.push({ agent, found: d, problems: [`forged or unverified vote identity: ${voteAuth.reason}`] });
      continue;
    }
    const justification = text.match(/^JUSTIFICATION:\s*(.+(?:\n(?![A-Z_]+:).+)*)/im)?.[1] || '';
    const evidence = text.match(/^EVIDENCE:\s*(.+)$/im)?.[1] || '';
    const evidenceClassification = text.match(/^EVIDENCE_CLASSIFICATION:\s*([A-Z_]+)\s*$/im)?.[1] || '';
    const evidenceRef = text.match(/^EVIDENCE_REF:\s*(.+)$/im)?.[1] || '';
    const evidenceQuote = text.match(/^EVIDENCE_QUOTE:\s*"([\s\S]*?)"\s*$/im)?.[1] || '';
    const addressed = text.match(/^OBJECTIONS_ADDRESSED:\s*(.*)$/im)?.[1] || '';
    const resolutions = [...text.matchAll(/^OBJECTION_RESOLUTION:\s*([A-Z]+-\d+)\s*[-:]\s*(RESOLVED|UNRESOLVED):\s*(.+?)\s*\|\s*EVIDENCE_REF:\s*(.+?)\s*\|\s*EVIDENCE_QUOTE:\s*"(.+?)"\s*$/gim)].map((match) => [match[0], match[1], match[3], match[4], match[5], match[2]]);
    const voteProblems = [];
    for (const section of REASONING_SECTIONS) {
      const value = text.match(new RegExp(`^${section}\\s*(.+)$`, 'im'))?.[1] || '';
      if (!meaningful(value)) voteProblems.push(`${section.slice(0, -1)} needs substantive reasoning`);
    }
    if (!meaningful(justification) || !/\b(?:because|since|therefore|so that|based on)\b/i.test(justification))
      voteProblems.push('JUSTIFICATION needs explicit reasoning');
    if (!meaningful(evidence)) voteProblems.push('missing meaningful EVIDENCE');
    if (!EVIDENCE_CLASSIFICATIONS.includes(evidenceClassification))
      voteProblems.push(`EVIDENCE_CLASSIFICATION must be ${EVIDENCE_CLASSIFICATIONS.join('|')}`);
    if (!meaningful(evidenceRef, 5) || !/[\/.#:]|\b(?:test|command|criterion|finding)\b/i.test(evidenceRef))
      voteProblems.push('EVIDENCE_REF needs a verifiable artifact, test, command, criterion, or finding');
    const evidenceCheck = checkEvidence(evidence, evidenceRef, evidenceQuote, id, evidenceClassification);
    evidenceChecks[agent] = { ...evidenceCheck, retrievedExcerpt: evidenceCheck.status === 'RELEVANT_QUOTE' ? evidenceQuote : null };
    if (!['RELEVANT_QUOTE'].includes(evidenceCheck.status))
      voteProblems.push(`evidence ${evidenceCheck.status}: ${evidenceRef}`);
    const addressedIds = listOf(addressed.replace(/\bnone\b/i, ''));
    const unaddressed = objections.filter((id) => !addressedIds.includes(id));
    if ((objections.length && unaddressed.length) || (!objections.length && !/^none$/i.test(addressed.trim())))
      voteProblems.push(`unaddressed objections: ${unaddressed.length ? unaddressed.join(', ') : 'declare none'}`);
    for (const objectionId of objections) {
      const resolution = resolutions.find(([, found]) => found === objectionId) || [];
      const objection = currentObjections.find((item) => item.id === objectionId);
      const expectedStatus = objection?.status === 'OPEN' ? 'UNRESOLVED' : 'RESOLVED';
      if (resolution[5] !== expectedStatus) voteProblems.push(`objection ${objectionId} requires a ${expectedStatus} disposition`);
      if (!meaningful(resolution[2]) || !meaningful(resolution[3], 5) || !/[\/.#:]|\b(?:test|command|criterion|finding)\b/i.test(resolution[3] || ''))
        voteProblems.push(`missing resolved disposition with evidence reference for ${objectionId}`);
      const resolutionEvidence = checkEvidence(resolution[2], resolution[3], resolution[4], id);
      if (resolutionEvidence.status !== 'RELEVANT_QUOTE')
        voteProblems.push(`objection resolution evidence ${resolutionEvidence.status} for ${objectionId}`);
    }
    if (voteProblems.length) {
      invalid.push({ agent, found: d, problems: voteProblems });
      continue;
    }
    votes[agent] = d;
    voteBodies[agent] = `${text.match(/^MAIN_POSITION:\s*(.+)$/im)?.[1] || ''} ${justification} ${evidence}`;
  }
  const voteEntries = Object.entries(voteBodies);
  for (let i = 0; i < voteEntries.length; i++) {
    for (let j = i + 1; j < voteEntries.length; j++) {
      if (textSimilarity(voteEntries[i][1], voteEntries[j][1]) >= 0.85) {
        invalid.push({ agent: voteEntries[j][0], found: votes[voteEntries[j][0]], problems: [`vote reasoning lacks independence from ${voteEntries[i][0]}`] });
        delete votes[voteEntries[j][0]];
      }
    }
  }
  const counts = {};
  for (const v of VOTES[panel]) counts[v] = 0;
  for (const v of Object.values(votes)) counts[v]++;
  let result;
  if (missing.length || invalid.length) result = 'INCOMPLETE';
  else if (panel === 'shoura' && blockers.length) result = 'BLOCKED';
  else if (panel === 'congress')
    result = counts.APPROVE >= threshold ? 'PASS' : counts.REJECT >= threshold ? 'REJECT' : 'NO_DECISION';
  else
    result = counts.APPROVE >= threshold
      ? 'PASS'
      : counts.REQUEST_REVISION >= threshold
        ? 'RETURN_FOR_REVISION'
        : counts.REJECT >= threshold
          ? 'REJECT'
          : 'NO_DECISION';
  const resultRecord = {
    panel,
    roundId: (panel === 'congress' ? latestRound(st, 'congress') : latestRound(st, 'shoura'))?.id || null,
    round: panel === 'congress' ? st.counters.congress : st.counters.shoura,
    proposalVersion: st.version,
    governanceVersion: GOVERNANCE_VERSION,
    size: expect.length,
    threshold,
    approved: counts.APPROVE || 0,
    counts,
    votes,
    evidenceChecks,
    missing,
    invalid,
    blockers,
    objections,
    identityVerification: 'HMAC_ATTESTED',
    evidenceVerification: 'SEMANTIC_AND_LEXICAL',
    semanticCorrectness: 'VERIFIED',
    result,
    recordedAt: isoNow().iso,
  };
  st.voteRecords.push(resultRecord);
  st.governanceVersion = GOVERNANCE_VERSION;
  if (result === 'PASS') {
    st.approvals[panel] = {
      status: 'APPROVED',
      proposalVersion: st.version,
      roundId: resultRecord.roundId,
      voteRecordedAt: resultRecord.recordedAt,
      planPath: panel === 'shoura' ? st.planPath || null : null,
      planProposalVersion: panel === 'shoura' ? st.planProposalVersion : null,
      planDigest: panel === 'shoura' ? st.planDigest : null,
      planApproved: panel === 'shoura' && st.planProposalVersion === st.version && Boolean(st.planPath && fs.existsSync(path.resolve(ROOT, st.planPath))),
      obligations: [],
    };
    if (panel === 'congress') st.proposalStatus = 'APPROVED';
    if (panel === 'shoura') st.planStatus = 'APPROVED';
  }
  const reports = !missing.length && !invalid.length ? writeVoteReports(id, st, panel, resultRecord, dirAbs) : [];
  writeState(id, st);
  const finalizedRound = (st.rounds || []).find((item) => item.id === resultRecord.roundId);
  appendRoundEvent(id, finalizedRound, 'VOTE_RESULT', JSON.stringify({ result, counts, votes, approved: resultRecord.approved, objections, evidenceChecks }, null, 2));
  appendHistory(id, 'runtime', `${panel} vote tally: ${result} (${counts.APPROVE || 0}/${expect.length})`);
  out({ ...resultRecord, reports });
};

function sanitizeExecutionEnv() {
  const allow = ['PATH', 'PATHEXT', 'SystemRoot', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'LANG', 'LC_ALL', 'LX_ROOT'];
  const env = {};
  for (const key of allow) if (process.env[key] !== undefined) env[key] = process.env[key];
  return env;
}
function validateAllowedCommand(command, args, stateName) {
  const cmd = String(command || '').trim();
  const base = path.basename(cmd).toLowerCase();
  if (!cmd || /[;&|`$<>]/.test(cmd)) die('command contains disallowed shell characters');
  const blockedShells = new Set(['sh', 'bash', 'zsh', 'fish', 'dash', 'cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe', 'wscript', 'cscript', 'mshta', 'npx', 'bunx']);
  if (blockedShells.has(base)) die(`shell or launcher "${base}" is blocked by command allowlist`);
  const blockedNodeFlags = new Set(['-e', '--eval', '-p', '--print', '-r', '--require', '--import', '--loader', '--experimental-loader', '--env-file']);
  if (cmd === process.execPath || base === 'node' || base === 'node.exe' || base === 'bun' || base === 'bun.exe') {
    for (const arg of args) {
      const flag = String(arg).split('=')[0];
      if (blockedNodeFlags.has(flag)) die(`node/bun flag "${flag}" is blocked by command allowlist`);
      if (!arg.startsWith('-')) {
        const resolved = path.resolve(ROOT, arg);
        if (withinPath(resolved, LX_DIR)) die('execution against .lx-congress/ files is blocked');
      }
    }
    if (stateName === 'QA_VALIDATION') {
      const isNodeTest = !process.versions.bun && cmd === process.execPath && args[0] === '--test';
      const isBunTest = process.versions.bun && cmd === process.execPath && args[0] === 'test';
      const isBunTestScript = process.versions.bun && cmd === process.execPath && args[0] === 'run' && /^test(?::|$)/.test(args[1] || '');
      if (!isNodeTest && !isBunTest && !isBunTestScript)
        die('qa-engineer may execute only approved test commands during QA_VALIDATION');
    }
    return;
  }
  if (/^npm(?:\.cmd)?$/i.test(base)) {
    const sub = args[0] || '';
    const scriptName = sub === 'test' ? 'test' : sub === 'run' ? String(args[1] || '') : '';
    const allowedScript = stateName === 'QA_VALIDATION' ? /^test(?::|$)/ : /^(?:test|lint|build|check)(?::|$)/;
    if (!scriptName || !allowedScript.test(scriptName))
      die(`npm script "${scriptName || sub}" is not in the command allowlist for ${stateName}`);
    const pkgPath = path.join(ROOT, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (!pkg.scripts || !pkg.scripts[scriptName]) die(`npm script "${scriptName}" is not defined in package.json`);
    }
    return;
  }
  if (base === 'git' || base === 'git.exe') {
    if (stateName === 'QA_VALIDATION') die('git is not permitted during QA_VALIDATION');
    const allowedGit = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files']);
    if (!allowedGit.has(args[0] || '')) die(`git subcommand "${args[0] || ''}" is blocked by command allowlist`);
    return;
  }
  die(`command "${command}" is not in the strict executable allowlist`);
}
commands.run = ({ pos, flags }) => {
  const id = pos[0];
  if (!id || !flags.command || flags.command === true)
    die('usage: run <id> --command <program> [--args JSON-array]');
  const st = readState(id);
  if (!['AUTHORITY', 'QA_VALIDATION'].includes(st.state)) die('execution is only allowed during AUTHORITY or QA_VALIDATION');
  const executionGate = complianceCheck(id, st, 'EXECUTION');
  if (executionGate.status !== 'PASS') die(JSON.stringify(executionGate));
  if (!validCouncilAuthorization(st, 'congress') || !validCouncilAuthorization(st, 'shoura'))
    die('execution requires current Congress and Shoura authorizations backed by vote or override records');
  let args = [];
  if (flags.args !== undefined) {
    try {
      args = JSON.parse(String(flags.args));
    } catch {
      die('--args must be a JSON array of strings');
    }
    if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string'))
      die('--args must be a JSON array of strings');
  }
  const timeout = Number(flags.timeout === undefined ? 120000 : flags.timeout);
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 600000)
    die('--timeout must be an integer from 1 to 600000 milliseconds');
  const command = String(flags.command);
  const taskId = flags.task ? String(flags.task) : null;
  const actorRole = String(flags.actor || '');
  const runAuth = verifyAgentToken(id, st, extractToken(flags), actorRole);
  if (!runAuth.ok) die(`agent identity verification failed for ${actorRole}: ${runAuth.reason}`);
  let executionTask = null;
  if (st.state === 'AUTHORITY') {
    executionTask = st.tasks?.find((item) => item.id === taskId && item.proposalVersion === st.version);
    if (!executionTask || executionTask.owner !== actorRole || executionTask.status !== 'IN_PROGRESS')
      die('Authority execution requires its assigned Developer, active task, and current Proposal version');
  } else {
    if (actorRole !== st.panels.authority.qa) die('QA_VALIDATION execution is restricted to assigned QA Engineer');
    executionTask = st.tasks?.find((item) => item.id === taskId && item.proposalVersion === st.version && item.status === 'READY_FOR_QA');
    if (!executionTask) die('QA execution requires a current task awaiting independent verification');
  }
  validateAllowedCommand(command, args, st.state);
  const changesBefore = repositoryStatus();
  const startedAt = isoNow().iso;
  const executionEnv = sanitizeExecutionEnv();
  let program = command;
  let commandArgs = args;
  if (process.platform === 'win32' && /^npm(?:\.cmd)?$/i.test(command)) {
    const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (!fs.existsSync(npmCli)) die('could not locate the bundled npm CLI for safe Windows execution');
    program = process.execPath;
    commandArgs = [npmCli, ...args];
  }
  if (process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(command) && !/^npm\.cmd$/i.test(command))
    die('Windows .cmd and .bat files are not launched through a shell; use a direct executable');
  const result = spawnSync(program, commandArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: false,
    timeout,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
    env: executionEnv,
  });
  const changesAfter = repositoryStatus();
  const changedFiles = changesAfter && changesBefore
    ? [...changesAfter].filter((file) => !changesBefore.has(file))
    : [];
  let isolationViolation = null;
  if (changedFiles.length) {
    const ownedPaths = (executionTask?.files || []).map((file) => path.resolve(ROOT, file));
    for (const file of changedFiles) {
      const absChanged = path.resolve(ROOT, file);
      if (withinPath(absChanged, LX_DIR)) {
        isolationViolation = `command mutated protected governance path: ${file}`;
        break;
      }
      if (st.state === 'QA_VALIDATION') {
        isolationViolation = `QA execution mutated workspace file: ${file}`;
        break;
      }
      if (st.state === 'AUTHORITY' && !ownedPaths.some((owned) => withinPath(absChanged, owned))) {
        isolationViolation = `developer ${actorRole} mutated file outside task ownership: ${file}`;
        break;
      }
    }
  }
  const recordId = uuidV7();
  const record = {
    id: recordId,
    stepId: recordId,
    proposalId: id,
    proposalVersion: st.version,
    governanceVersion: GOVERNANCE_VERSION,
    taskId,
    planTaskId: taskId,
    responsibleAgent: actorRole,
    executionRole: actorRole,
    description: executionTask?.summary || `Run ${command} ${args.join(' ')}`.trim(),
    reason: String(flags.reason || executionTask?.summary || 'Execute the current authorized Plan task.'),
    changedFiles,
    changesObserved: Boolean(changesBefore && changesAfter),
    isolationViolation,
    testsExecuted: [command, ...args].join(' '),
    deviations: String(flags.deviations || 'Not supplied by executor.'),
    outstandingWork: (st.tasks || []).filter((item) => item.status !== 'COMPLETED').map((item) => `${item.id}: ${item.summary} (${item.status})`),
    command,
    args,
    program,
    commandArgs,
    cwd: '.',
    startedAt,
    endedAt: isoNow().iso,
    status: isolationViolation ? 'ISOLATION_VIOLATION' : result.error ? 'FAILED_TO_START' : result.status === 0 ? 'EXECUTED' : 'FAILED',
    exitCode: isolationViolation ? 1 : result.status,
    signal: result.signal,
    error: isolationViolation || result.error?.message || null,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
  };
  const file = path.join(propDir(id), 'execution', `${recordId}.json`);
  record.file = rel(file);
  const storedDigest = createHash('sha256').update(JSON.stringify(record)).digest('hex');
  writeNew(file, JSON.stringify({ ...record, digest: storedDigest }, null, 2) + '\n');
  st.executionRecords ||= [];
  st.executionRecords.push({ id: recordId, file: rel(file), digest: storedDigest, proposalVersion: st.version, taskId, executionRole: actorRole, exitCode: result.status });
  if (taskId) {
    const task = st.tasks.find((item) => item.id === taskId);
    task.executionIds.push(recordId);
    if ((result.status !== 0 || isolationViolation) && st.state === 'AUTHORITY') task.status = 'FAILED';
  }
  writeState(id, st);
  if (taskId) appendTaskEvent(id, st.tasks.find((item) => item.id === taskId), actorRole, 'EXECUTION', `${record.status} (exit ${record.exitCode}); evidence ${rel(file)}`);
  record.error = record.error || null;
  appendExecutionHistory(id, { ...record, file: rel(file), error: record.error, stderr: result.stderr || '' });
  out({ id: recordId, file: rel(file), digest: storedDigest, status: record.status, exitCode: record.exitCode, signal: record.signal, isolationViolation });
  if (isolationViolation || result.error || result.status !== 0) process.exitCode = 1;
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
      if (!flags.id) r.problems.push('QA verification requires --id and runtime execution records');
      const proposalState = flags.id ? readState(String(flags.id)) : null;
      const commandLines = text.split('\n').filter((line) => /^CMD:/i.test(line.trim()));
      const cmds = [...text.matchAll(/^CMD:\s*(.+?)\s*\|\s*EXECUTION:\s*([0-9a-f-]{36})\s*\|\s*LOG:\s*(\S+)\s*$/gim)];
      r.commands = cmds.length;
      if (commandLines.length !== cmds.length) r.problems.push('malformed CMD evidence line');
      if (!cmds.length) r.problems.push('no CMD evidence lines');
      let allZero = cmds.length > 0;
      const verifiedRuns = new Set();
      for (const [, command, executionId, log] of cmds) {
        const stored = proposalState?.executionRecords?.find((record) => record.id === executionId);
        const executionFile = stored ? path.join(propDir(String(flags.id)), 'execution', `${executionId}.json`) : '';
        if (!stored || !fs.existsSync(executionFile)) {
          allZero = false;
          r.problems.push(`execution record missing: ${executionId}`);
          continue;
        }
        let execution;
        try {
          execution = JSON.parse(fs.readFileSync(executionFile, 'utf8'));
        } catch {
          allZero = false;
          r.problems.push(`execution record is invalid: ${executionId}`);
          continue;
        }
        const { digest, ...payload } = execution;
        const actualDigest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
        const expectedCommand = [execution.command, ...execution.args].join(' ');
        if (
          digest !== actualDigest ||
          stored.digest !== actualDigest ||
          execution.proposalVersion !== proposalState.version ||
          execution.governanceVersion !== GOVERNANCE_VERSION ||
          execution.exitCode !== 0 ||
          execution.status !== 'EXECUTED' ||
          execution.isolationViolation ||
          (execution.changedFiles && execution.changedFiles.length > 0) ||
          command.trim() !== expectedCommand ||
          log !== stored.file
        ) {
          allZero = false;
          r.problems.push(`execution evidence invalid or failed: ${executionId}`);
          continue;
        }
        const combinedOutput = `${execution.stdout || ''}\n${execution.stderr || ''}`;
        const nodePass = Number(combinedOutput.match(/^(?:#|\u2139)\s*pass\s+(\d+)/im)?.[1] || 0);
        const nodeFail = Number(combinedOutput.match(/^(?:#|\u2139)\s*fail\s+(\d+)/im)?.[1] || 0);
        const nodeSkipped = Number(combinedOutput.match(/^(?:#|\u2139)\s*skipped\s+(\d+)/im)?.[1] || 0);
        const bunPass = Number(combinedOutput.match(/(\d+)\s+pass\b/i)?.[1] || 0);
        const bunFail = Number(combinedOutput.match(/(\d+)\s+fail\b/i)?.[1] || 0);
        const tapPass = (combinedOutput.match(/^ok\s+\d+/gm) || []).length;
        const tapFail = (combinedOutput.match(/^not ok\s+\d+/gm) || []).length;
        if ((nodePass + bunPass + tapPass) < 1 || (nodeFail + bunFail + tapFail + nodeSkipped) > 0) {
          allZero = false;
          r.problems.push(`execution output lacks verified passing test results: ${executionId}`);
          continue;
        }
        verifiedRuns.add(executionId);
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
        const refs = [...evidence.matchAll(/EXECUTION:([0-9a-f-]{36})/gi)].map((match) => match[1]);
        const descriptive = evidence.replace(/EXECUTION:[0-9a-f-]{36}/gi, '').trim();
        if (!refs.length || refs.some((id) => !verifiedRuns.has(id)) || !meaningful(descriptive, 10))
          r.problems.push(`acceptance criterion lacks verified execution evidence: ${criterion.trim()}`);
      }
      const requiredCriteria = proposalState?.version
        ? (fs.readFileSync(proposalFile(String(flags.id), proposalState.version), 'utf8').match(/^##\s+Acceptance criteria\s*\n([\s\S]*?)(?=^##\s|\s*$)/im)?.[1] || '').split(/\r?\n/).map((line) => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim()).filter(Boolean)
        : [];
      r.acceptanceCriteria = [];
      for (const required of requiredCriteria) {
        const match = criteria.find(([, criterion]) => criterion.trim().toLocaleLowerCase() === required.toLocaleLowerCase());
        if (!match) {
          r.problems.push(`missing result for Proposal acceptance criterion: ${required}`);
          r.acceptanceCriteria.push({ criterion: required, status: 'MISSING', verified: false });
          continue;
        }
        const evidence = match[3].trim();
        const refs = [...evidence.matchAll(/EXECUTION:([0-9a-f-]{36})/gi)].map((item) => item[1]);
        r.acceptanceCriteria.push({ criterion: required, status: match[2].toUpperCase(), evidence, verified: match[2].toUpperCase() === 'PASS' && refs.length > 0 && refs.every((id) => verifiedRuns.has(id)) });
      }
      if (!requiredCriteria.length) r.problems.push('current Proposal has no parseable acceptance criteria');
      if (r.decision !== 'PASS') r.problems.push(`QA decision is ${r.decision || 'missing'}, not PASS`);
      if (!allZero) r.problems.push('every mandatory command must exit 0');
    }
    if (r.problems.length) r.ok = false;
    if (!r.ok) bad = true;
    results.push(r);
  }
  if (flags.qa && flags.id) {
    const st = readState(String(flags.id));
    st.qaRecords ||= [];
    const qaRunNumber = st.qaRecords.length + 1;
    const qaDir = path.join(propDir(String(flags.id)), 'authority', 'qa');
    const qaFiles = results.map((result) => {
      const source = path.resolve(ROOT, result.file);
      const sourceName = path.basename(source);
      const sourceIsCanonical = withinPath(source, qaDir) && /^report-\d+\.md$/.test(sourceName);
      const report = sourceIsCanonical ? source : nextNumberedReport(qaDir, 'report');
      const checks = [
        '',
        `## Runtime verification ${qaRunNumber}`,
        '',
        `- Decision: ${result.decision || 'FAIL'}`,
        `- Validation: ${result.ok ? 'PASS' : 'FAIL'}`,
        `- Source report: ${result.file}`,
        `- Verified commands: ${result.commands ?? 0}`,
        `- Acceptance criteria: ${result.criteria ?? 0}`,
        `- Problems: ${result.problems.length ? result.problems.join('; ') : 'none'}`,
        `- Recorded at: ${isoNow().iso}`,
        '',
      ].join('\n');
      if (!sourceIsCanonical) {
        const sourceText = fs.existsSync(source) ? fs.readFileSync(source, 'utf8').trimEnd() : 'QA report source is missing.';
        writeNew(report, `${sourceText}\n${checks}`);
      } else fs.appendFileSync(report, `\n${checks}`);
      result.report = rel(report);
      return { file: result.report, sourceFile: result.file, ok: result.ok };
    });
    st.qaRecords.push({
      result: !bad && results.every((result) => result.decision === 'PASS') ? 'PASS' : 'FAIL',
      proposalVersion: st.version,
      files: qaFiles,
      acceptanceCriteria: results.flatMap((result) => result.acceptanceCriteria || []),
      recordedAt: isoNow().iso,
    });
    writeState(String(flags.id), st);
    appendHistory(String(flags.id), 'runtime', `QA validation: ${st.qaRecords.at(-1).result}`);
  }
  out({ ok: !bad, results });
  if (bad) process.exitCode = 1;
};

commands.override = ({ flags, pos }) => {
  const id = pos[0];
  const st = readState(id);
  const dir = propDir(id);
  for (const k of ['stage', 'original', 'instruction', 'reason', 'to'])
    if (!flags[k] || flags[k] === true) die(`--${k} is required`);
  const to = String(flags.to);
  if (!ALL_STATES.includes(to)) die(`unknown state ${to}`);
  const criticalBlockers = activeCriticalBlockers(st, id);
  if (criticalBlockers.length) {
    const blocked = {
      id: uuidV7(),
      status: criticalBlockers.some((item) => item.type === 'security') ? 'OVERRIDE_BLOCKED_SECURITY' : 'OVERRIDE_BLOCKED_CRITICAL_OBJECTION',
      proposalId: id,
      roundId: latestRound(st, 'shoura')?.id || latestRound(st, 'congress')?.id || null,
      stage: flags.stage,
      originalDecision: flags.original,
      instruction: flags.instruction,
      reason: flags.reason,
      targetState: to,
      objectionIds: criticalBlockers.map((item) => item.id),
      recordedAt: isoNow().iso,
    };
    st.overrideAttempts ||= [];
    st.overrideAttempts.push(blocked);
    const decisionsFile = path.join(dir, 'presidential', 'decisions.md');
    fs.mkdirSync(path.dirname(decisionsFile), { recursive: true });
    if (!fs.existsSync(decisionsFile)) fs.writeFileSync(decisionsFile, `# Presidential decisions: ${id}\n\nAppend-only decision and blocked-attempt record.\n`);
    fs.appendFileSync(decisionsFile, `\n## ${blocked.status} ${blocked.id}\n\n- Round: ${blocked.roundId}\n- Stage: ${blocked.stage}\n- Original decision: ${blocked.originalDecision}\n- Instruction: ${blocked.instruction}\n- Reason: ${blocked.reason}\n- Security objections: ${blocked.objectionIds.join(', ')}\n- Recorded at: ${blocked.recordedAt}\n`);
    writeState(id, st);
    appendHistory(id, 'runtime', `${blocked.status}: ${blocked.id}`);
    die(`Presidential override is blocked by open critical security or data-loss blockers: ${blocked.objectionIds.join(', ')}`);
  }
  const stage = String(flags.stage).toLowerCase();
  const validCongressOverride = stage === 'congress' && ['CONGRESS_VOTING', 'CONGRESS_REJECTED'].includes(st.state) && to === 'SHOURA_REVIEW';
  const validShouraOverride = stage === 'shoura' && ['SHOURA_VOTING', 'SHOURA_REJECTED'].includes(st.state) && to === 'AUTHORITY';
  if (!validCongressOverride && !validShouraOverride)
    die('override target is not an authorized next stage for the named Council');
  if (validCongressOverride && st.version < 1) die('Congress override requires an existing proposal');
  if (validShouraOverride && (!st.version || !latestPlan(id, st))) die('Shoura override requires an existing proposal and detailed plan');
  const council = validCongressOverride ? 'congress' : 'shoura';
  const round = latestRound(st, council);
  const vote = [...(st.voteRecords || [])].reverse().find((item) => item.panel === council && item.roundId === round?.id && item.proposalVersion === st.version && item.governanceVersion === GOVERNANCE_VERSION);
  const overridableResults = council === 'congress' ? ['REJECT', 'NO_DECISION'] : ['REJECT', 'RETURN_FOR_REVISION', 'NO_DECISION'];
  if (!vote || !overridableResults.includes(vote.result)) die('override requires a recorded, current Council voting outcome');
  if (String(flags.original).toUpperCase() !== vote.result) die(`--original must match the recorded Council outcome ${vote.result}`);
  confirmConsolePhrase(`PRESIDENT OVERRIDE ${id} ${st.state} ${to} ${flags.stage} ${flags.instruction}`, 'Presidential override');
  const now = isoNow();
  const n = (st.counters.overrides || 0) + 1;
  const overrideId = uuidV7();
  const file = path.join(dir, 'presidential', 'decisions.md');
  if (!fs.existsSync(file))
    fs.writeFileSync(file, `# Presidential decisions: ${id}\n\nAppend-only record of every PRESIDENTIAL_OVERRIDE.\n`);
  fs.appendFileSync(
    file,
    `\n## PRESIDENTIAL_OVERRIDE ${overrideId}\n\n- Decision ID: ${overrideId}\n- President identity: local interactive console\n- Date and time: ${now.iso} (${now.tz})\n- Round ID: ${round.id}\n- Council affected: ${council}\n- Stage being overridden: ${flags.stage}\n- Original voting result: ${vote.result}\n- Presidential instruction: ${flags.instruction}\n- Reason: ${flags.reason}\n- Outstanding obligations: OBL-${n}\n- Required follow-up: ${council === 'congress' ? 'Complete independent Congress analysis and voting record.' : 'Complete independent Shoura review and implementation plan review.'}\n- Next authorized action: ${flags.next && flags.next !== true ? flags.next : `Continue at ${to}`}\n`
  );
  const from = st.state;
  st.counters.overrides = n;
  const overrideRecord = {
    id: overrideId,
    status: 'PRESIDENT_OVERRIDE',
    presidentIdentity: 'local interactive console',
    proposalId: id,
    proposalVersion: st.version,
    roundId: round.id,
    council,
    originalResult: vote.result,
    stage: flags.stage,
    reason: flags.reason,
    instruction: flags.instruction,
    from,
    to,
    createdAt: now.iso,
  };
  st.overrideRecords.push(overrideRecord);
  st.approvals[council] = {
    status: 'PRESIDENT_OVERRIDE',
    proposalVersion: st.version,
    roundId: round?.id || null,
    overrideId,
    planPath: council === 'shoura' ? st.planPath || null : null,
    planProposalVersion: council === 'shoura' ? st.planProposalVersion : null,
    planApproved: council === 'shoura' && st.planProposalVersion === st.version && Boolean(st.planPath && fs.existsSync(path.resolve(ROOT, st.planPath))),
  };
  if (council === 'congress') st.proposalStatus = 'PRESIDENT_OVERRIDE';
  if (council === 'shoura') st.planStatus = 'PRESIDENT_OVERRIDE';
  const obligation = {
    id: `OBL-${n}`,
    council: council === 'congress' ? 'Congress' : 'Shoura',
    responsibleAgents: [...st.panels[council]],
    deliverable: council === 'congress' ? 'Complete independent Congress analysis and voting record.' : 'Complete independent Shoura review and implementation plan review.',
    status: 'OPEN',
    createdByOverride: n,
    createdAt: now.iso,
  };
  st.obligations.push(obligation);
  st.state = to;
  delete st.pausedFrom;
  const stateRecord = writeStateRecord(id, st, from, to);
  delete st.pendingSnapshot;
  writeState(id, st);
  appendHistory(
    id,
    'interactive-console-confirmation',
    `PRESIDENTIAL_OVERRIDE ${n}: ${from} -> PRESIDENTIAL_OVERRIDE -> ${to} (${flags.instruction})`
  );
  out({ override: n, from, to, record: rel(file), stateRecord, obligation });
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
