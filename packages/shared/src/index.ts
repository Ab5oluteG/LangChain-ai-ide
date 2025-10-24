export type ExecRequest = { cmd: string; cwd?: string; env?: Record<string, string>; shell?: boolean };
export type ExecChunk = { type: 'stdout' | 'stderr' | 'exit'; data: string | number };
export type FsWrite = { path: string; content: string };

// AI Types
export type Conversation = {
  id: string;
  rootPath: string;
  title: string;
  createdAt: number;
  updatedAt: number;
};

export type Message = {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
};

export type PendingAction = {
  id: string;
  conversationId: string;
  type: 'write' | 'delete' | 'exec' | 'install';
  payload: any;
  status: 'pending' | 'approved' | 'rejected';
  result?: any;
  createdAt: number;
};

export type StreamEvent =
  | { type: 'token'; data: string }
  | { type: 'action'; data: PendingAction }
  | { type: 'complete'; data: null }
  | { type: 'error'; data: string };