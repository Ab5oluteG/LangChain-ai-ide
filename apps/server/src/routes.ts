import { FastifyInstance, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import fse from 'fs-extra';
import * as path from 'path';
import * as os from 'os';
import { execa } from 'execa';
import * as pty from 'node-pty';

export function isUnder(base: string, target: string) {
  const rel = path.relative(base, target);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function resolveSafe(rootAbs: string, maybeRelOrAbs: string) {
  const root = path.resolve(rootAbs);
  const abs = path.resolve(root, maybeRelOrAbs || '.');
  
  if (!(abs === root || isUnder(root, abs))) {
    throw Object.assign(new Error('Path escapes root'), { statusCode: 400 });
  }
  
  return { root, abs };
}

function commandForPlatform(shell?: boolean) {
  if (process.platform === 'win32') return 'cmd';
  return shell ? 'bash' : 'sh';
}

export async function registerRoutes(app: FastifyInstance) {
  // ----------- FS ROUTES -----------
  
  app.get('/api/roots', async () => {
    const home = os.homedir();
    const candidates = [
      home,
      path.join(home, 'Desktop'),
      path.join(home, 'Documents'),
      path.join(home, 'Projects'),
      process.cwd()
    ].map(p => path.resolve(p));

    const uniq = Array.from(new Set(candidates));
    
    const existing = [];
    for (const p of uniq) {
      try {
        await fse.readdir(p);
        existing.push(p);
      } catch {
        // Skip non-existent or non-directory paths
      }
    }
    
    return { roots: existing };
  });

  app.get('/api/fs/list', async (req, reply) => {
    try {
      const q = req.query as any;
      const root = String(q.root || '');
      const dir  = String(q.dir || '');

      if (!root) return reply.code(400).send({ error: 'Missing root' });
      
      const { abs } = resolveSafe(root, dir);
      
      if (!(await fse.pathExists(abs))) {
        return reply.code(404).send({ error: 'Directory not found' });
      }
      
      const stat = await fse.stat(abs);
      if (!stat.isDirectory()) {
        return reply.code(400).send({ error: 'Path is not a directory' });
      }

      const items = await fse.readdir(abs, { withFileTypes: true });
      return items.map((d) => ({ name: d.name, isDir: d.isDirectory() }));
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to list directory' });
    }
  });

  app.get('/api/fs/stat', async (req, reply) => {
    try {
      const q = req.query as any;
      const root = String(q.root || '');
      const pth  = String(q.path || '');
      
      if (!root) return reply.code(400).send({ error: 'Missing root' });
      
      const { abs } = resolveSafe(root, pth);
      
      if (!(await fse.pathExists(abs))) {
        return reply.code(404).send({ error: 'Not found' });
      }
      
      const st = await fse.stat(abs);
      return { isDir: st.isDirectory(), size: st.size, mtime: st.mtimeMs };
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to stat path' });
    }
  });

  app.get('/api/fs/read', async (req, reply) => {
    try {
      const q = req.query as any;
      const root = String(q.root || '');
      const pth  = String(q.path || '');
      if (!root) return reply.code(400).send({ error: 'Missing root' });
      const { abs } = resolveSafe(root, pth);
      if (!(await fse.pathExists(abs))) return reply.code(404).send({ error: 'Not found' });
      const content = await fse.readFile(abs, 'utf8');
      return { content };
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to read file' });
    }
  });

  app.post('/api/fs/write', async (req, reply) => {
    try {
      const b = (await req.body) as { root: string; path: string; content: string };
      if (!b?.root) return reply.code(400).send({ error: 'Missing root' });
      const { abs } = resolveSafe(b.root, b.path);
      await fse.ensureDir(path.dirname(abs));
      await fse.writeFile(abs, b.content, 'utf8');
      return { ok: true };
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to write file' });
    }
  });

  app.post('/api/fs/delete', async (req, reply) => {
    try {
      const b = (await req.body) as { root: string; path: string };
      if (!b?.root) return reply.code(400).send({ error: 'Missing root' });
      const { abs } = resolveSafe(b.root, b.path);
      await fse.remove(abs);
      return { ok: true };
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to delete' });
    }
  });

  app.post('/api/fs/mkdir', async (req, reply) => {
    try {
      const b = (await req.body) as { root: string; path: string };
      if (!b?.root) return reply.code(400).send({ error: 'Missing root' });
      const { abs } = resolveSafe(b.root, b.path);
      await fse.ensureDir(abs);
      return { ok: true };
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Failed to create directory' });
    }
  });

  // ----------- DEP INSTALL -----------
  app.post('/api/deps/install', async (req, reply) => {
    try {
      const b = (await req.body) as {
        root: string;
        manager?: 'pnpm' | 'npm' | 'yarn';
        pkgs: string[];
        dev?: boolean;
        cwd?: string;
      };

      if (!b?.root) return reply.code(400).send({ error: 'Missing "root"' });
      if (!Array.isArray(b.pkgs) || b.pkgs.length === 0) {
        return reply.code(400).send({ error: 'No packages provided' });
      }

      const { abs: cwdAbs } = resolveSafe(b.root, b.cwd ?? '.');

      const mgr = (b.manager ?? 'pnpm') as 'pnpm' | 'npm' | 'yarn';
      if (!['pnpm', 'npm', 'yarn'].includes(mgr)) {
        return reply.code(400).send({ error: 'Unsupported package manager' });
      }

      const args =
        mgr === 'pnpm'
          ? ['add', ...(b.dev ? ['-D'] : []), ...b.pkgs]
          : mgr === 'npm'
            ? ['i', ...(b.dev ? ['-D'] : []), ...b.pkgs]
            : ['add', ...(b.dev ? ['-D'] : []), ...b.pkgs];

      const child = execa(mgr, args, {
        cwd: cwdAbs,
        all: true,
        env: process.env
      });

      const { exitCode, all } = await child;
      return reply.send({ exitCode, output: all ?? '' });
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Install failed' });
    }
  });

  // ----------- ONE-OFF EXEC -----------
  app.post('/api/exec', async (req, reply) => {
    try {
      const b = (await req.body) as {
        root: string;
        cmd: string;
        cwd?: string;
        shell?: boolean;
      };

      if (!b?.root) return reply.code(400).send({ error: 'Missing "root"' });
      if (!b?.cmd || typeof b.cmd !== 'string') {
        return reply.code(400).send({ error: 'Missing "cmd"' });
      }

      const { abs: cwdAbs } = resolveSafe(b.root, b.cwd ?? '.');

      const child = execa(b.cmd, [], {
        cwd: cwdAbs,
        shell: b.shell ?? true,
        all: true,
        env: process.env,
        reject: false
      });

      const { exitCode, all } = await child;
      return reply.send({ exitCode, output: all ?? '' });
    } catch (err: any) {
      const status = err?.statusCode ?? 500;
      return reply.code(status).send({ error: err?.message ?? 'Exec failed' });
    }
  });

  // ----------- STREAMING TERMINAL -----------
  app.get('/ws/pty', { websocket: true }, (socket: WebSocket, req: FastifyRequest) => {
    const { root } = (req.query as any) || {};
    const rootStr = String(root || '');

    try {
      resolveSafe(rootStr, '.');
    } catch (e: any) {
      socket.send(`Error: ${e.message}\r\n`);
      socket.close();
      return;
    }

    const shell = process.platform === 'win32' ? 'powershell.exe' : process.env.SHELL || 'bash';
    const p = pty.spawn(shell, [], {
      name: 'xterm-color',
      cols: 120,
      rows: 30,
      cwd: path.resolve(rootStr),
      env: process.env,
    });

    p.onData(data => socket.send(data));

    socket.on('message', (msg) => {
      const s = typeof msg === 'string' ? msg : msg.toString();
      try {
        const m = JSON.parse(s);
        if (m.type === 'input') p.write(m.data);
        else if (m.type === 'resize') p.resize(m.cols, m.rows);
      } catch {
        p.write(s);
      }
    });

    socket.on('close', () => p.kill());
  });
}