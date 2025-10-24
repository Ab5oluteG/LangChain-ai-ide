export type ExecRequest = { cmd: string; cwd?: string; env?: Record<string, string>; shell?: boolean };
export type ExecChunk = { type: 'stdout' | 'stderr' | 'exit'; data: string | number };
export type FsWrite = { path: string; content: string };