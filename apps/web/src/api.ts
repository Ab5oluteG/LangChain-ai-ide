import ky from 'ky';

export const api = ky.create({ prefixUrl: '/api' });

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