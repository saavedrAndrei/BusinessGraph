// One stderr line per tool call: { tool, status, ms }. Never args, results or the token.
// stdout carries the MCP protocol, so nothing is written there.
export interface CallLogLine {
  tool: string;
  status: string;
  ms: number;
}

export type CallLog = (line: CallLogLine) => void;

export function createStderrLog(
  write: (chunk: string) => void = (chunk) => {
    process.stderr.write(chunk);
  },
): CallLog {
  return (line) => {
    write(`${JSON.stringify({ tool: line.tool, status: line.status, ms: line.ms })}\n`);
  };
}
