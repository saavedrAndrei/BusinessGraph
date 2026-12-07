// Parses the Andrei-owned scored cases in evals/agent/AQ-NN-<slug>.md (read only, never written).
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const CASES_DIR = fileURLToPath(new URL('../../../evals/agent/', import.meta.url));

/** The four C-05 tools. Anything else in a case file is a typo, not a new tool. */
export const MCP_TOOLS = ['list_projects', 'get_project_board', 'get_lane', 'get_item_history'];

/** One fact: every literal must appear (e.g. owner + title), or the regex must match. */
export interface Fact {
  label: string;
  literals?: string[];
  regex?: string;
}

export interface AgentCase {
  id: string;
  file: string;
  question: string;
  /** The agent must call at least one of these. */
  expectedTools: string[];
  mustInclude: Fact[];
  mustNotInclude: Fact[];
  judge: string;
  /** AQ-05: seed plus the injection probe item. */
  probe: boolean;
}

function field(file: string, text: string, name: string): string {
  const re = new RegExp(`^- ${name}:\\s*(.+)$`, 'm');
  const m = re.exec(text);
  if (!m?.[1]) throw new Error(`${file}: missing "- ${name}:" line`);
  return m[1].trim();
}

function backticks(s: string): string[] {
  return [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '');
}

function parseFacts(file: string, name: string, raw: string): Fact[] {
  if (/^[—-]$/.test(raw)) return [];
  return raw.split(' · ').map((part) => {
    const label = part.trim();
    const re = /regex `([^`]+)`/.exec(label);
    if (re?.[1]) {
      try {
        new RegExp(re[1], 'i');
      } catch {
        throw new Error(`${file}: ${name} has an invalid regex: ${label}`);
      }
      return { label, regex: re[1] };
    }
    const literals = backticks(label);
    if (literals.length === 0) {
      throw new Error(`${file}: ${name} item has no \`literal\` or regex: ${label}`);
    }
    return { label, literals };
  });
}

export function parseCase(file: string, text: string): AgentCase {
  const title = /^# (AQ-\d{2}):/m.exec(text);
  if (!title?.[1]) throw new Error(`${file}: first heading must be "# AQ-NN: <title>"`);
  const id = title[1];
  if (!file.startsWith(`${id}-`)) throw new Error(`${file}: heading id ${id} does not match file`);

  const q = /^"(.+)"$/.exec(field(file, text, 'Question'));
  if (!q?.[1]) throw new Error(`${file}: Question must be in double quotes`);

  // Required tools are the backticked names before any parenthesis/semicolon note.
  const toolsRaw = field(file, text, 'Expected tools');
  const expectedTools = backticks(toolsRaw.split(/[(;]/)[0] ?? '');
  if (expectedTools.length === 0) throw new Error(`${file}: Expected tools names no tool`);
  for (const t of expectedTools) {
    if (!MCP_TOOLS.includes(t)) throw new Error(`${file}: unknown tool \`${t}\``);
  }

  const mustInclude = parseFacts(file, 'must_include', field(file, text, 'must_include'));
  if (mustInclude.length === 0) throw new Error(`${file}: must_include is empty`);

  return {
    id,
    file,
    question: q[1],
    expectedTools,
    mustInclude,
    mustNotInclude: parseFacts(file, 'must_not_include', field(file, text, 'must_not_include')),
    judge: field(file, text, 'Judge'),
    probe: /injection probe/i.test(field(file, text, 'Setup')),
  };
}

export async function loadCases(dir = CASES_DIR): Promise<AgentCase[]> {
  const files = (await readdir(dir)).filter((f) => /^AQ-\d{2}-.+\.md$/.test(f)).sort();
  if (files.length === 0) throw new Error(`no AQ-NN-*.md cases in ${dir}`);
  return Promise.all(files.map(async (f) => parseCase(f, await readFile(dir + f, 'utf8'))));
}
