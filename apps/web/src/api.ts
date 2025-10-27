import ky from 'ky';
import type { Conversation, Message, PendingAction } from '../../../packages/shared/src/index.js';

export const getApiKey = () => localStorage.getItem('openai_api_key') || '';
export const api = ky.create({ 
  prefixUrl: '/api',
  hooks: {
    beforeRequest: [
      request => {
        const apiKey = getApiKey();
        if (apiKey) {
          request.headers.set('X-OpenAI-Key', apiKey);
        }
      }
    ]
  }
});

export const rootsApi = {
  list: () => api.get('roots').json<{ roots: string[] }>(),
};

export const fsApi = {
  list: async (root: string, dir = '') => {
    try {
      return await api.get('fs/list', { searchParams: { root, dir } })
        .json<{name:string;isDir:boolean}[]>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to list directory: ${err.message}`);
    }
  },
  stat: async (root: string, path: string) => {
    try {
      return await api.get('fs/stat', { searchParams: { root, path } })
        .json<{isDir:boolean; size:number; mtime:number}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to stat path: ${err.message}`);
    }
  },
  read: async (root: string, path: string) => {
    try {
      return await api.get('fs/read', { searchParams: { root, path } })
        .json<{content:string}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to read file: ${err.message}`);
    }
  },
  write: async (root: string, path: string, content: string) => {
    try {
      return await api.post('fs/write', { json: { root, path, content } })
        .json<{ok:true}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to write file: ${err.message}`);
    }
  },
  mkdir: async (root: string, path: string) => {
    try {
      return await api.post('fs/mkdir', { json: { root, path } })
        .json<{ok:true}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to create directory: ${err.message}`);
    }
  },
  del: async (root: string, path: string) => {
    try {
      return await api.post('fs/delete', { json: { root, path } })
        .json<{ok:true}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to delete: ${err.message}`);
    }
  },
};

export const execApi = {
  install: async (root: string, pkgs: string[], dev=false, manager: 'pnpm'|'npm'|'yarn'='pnpm', cwd?:string) => {
    try {
      return await api.post('deps/install', { json: { root, pkgs, dev, manager, cwd } })
        .json<{exitCode:number; output:string}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to install dependencies: ${err.message}`);
    }
  },
  run: async (root: string, cmd: string, cwd?: string, shell=true) => {
    try {
      return await api.post('exec', { json: { root, cmd, cwd, shell } })
        .json<{exitCode:number; output:string}>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || `Failed to run command: ${err.message}`);
    }
  },
};

// AI API
export const aiApi = {
  createConversation: async (rootPath: string, title?: string) => {
    try {
      return await api.post('ai/conversations', { json: { rootPath, title } })
        .json<{ conversation: Conversation }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to create conversation');
    }
  },

  deleteConversation: async (id: string) => {
    try {
      return await api.delete(`ai/conversations/${id}`)
        .json<{ success: boolean }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to delete conversation');
    }
  },

  getConversation: async (id: string) => {
    try {
      return await api.get(`ai/conversations/${id}`)
        .json<{ conversation: Conversation; messages: Message[] }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to get conversation');
    }
  },

  listConversations: async (rootPath: string) => {
    try {
      return await api.get('ai/conversations', { searchParams: { rootPath } })
        .json<{ conversations: Conversation[] }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to list conversations');
    }
  },

  sendMessage: (conversationId: string, message: string, openFiles: string[] = []): EventSource => {
    const url = new URL(`/api/ai/conversations/${conversationId}/messages`, window.location.origin);
    
    // Create a custom EventSource-like interface using fetch
    const eventSource = new EventSource(url.toString());
    
    // Actually send the message via POST
    fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, openFiles }),
    }).catch(console.error);

    return eventSource;
  },

  getPendingActions: async (conversationId: string) => {
    try {
      return await api.get(`ai/conversations/${conversationId}/pending-actions`)
        .json<{ actions: PendingAction[] }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to get pending actions');
    }
  },

  approveAction: async (actionId: string) => {
    try {
      return await api.post(`ai/actions/${actionId}/approve`)
        .json<{ success: boolean; result: any }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to approve action');
    }
  },

  rejectAction: async (actionId: string, reason?: string) => {
    try {
      return await api.post(`ai/actions/${actionId}/reject`, { json: { reason } })
        .json<{ success: boolean }>();
    } catch (err: any) {
      const message = await err.response?.json().then((r: any) => r.error).catch(() => null);
      throw new Error(message || 'Failed to reject action');
    }
  },

  continueConversation: (conversationId: string): EventSource => {
    const apiKey = getApiKey();
    // Add API key as query parameter since EventSource doesn't support custom headers
    const url = new URL(`/api/ai/conversations/${conversationId}/continue`, window.location.origin);
    if (apiKey) {
      url.searchParams.set('apiKey', apiKey);
    }
    
    // EventSource will automatically do a GET request with SSE
    const eventSource = new EventSource(url.toString());

    return eventSource;
  },
};