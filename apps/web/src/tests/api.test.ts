import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { fsApi, rootsApi, execApi } from '../api';

const server = setupServer();

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('rootsApi', () => {
  it('should fetch roots successfully', async () => {
    server.use(
      http.get('/api/roots', () => {
        return HttpResponse.json({ roots: ['/home/user', '/home/user/Desktop'] });
      })
    );

    const result = await rootsApi.list();
    expect(result.roots).toEqual(['/home/user', '/home/user/Desktop']);
  });

  it('should handle network errors', async () => {
    server.use(
      http.get('/api/roots', () => {
        return HttpResponse.error();
      })
    );

    await expect(rootsApi.list()).rejects.toThrow();
  });
});

describe('fsApi', () => {
  describe('list', () => {
    it('should list directory contents successfully', async () => {
      server.use(
        http.get('/api/fs/list', () => {
          return HttpResponse.json([
            { name: 'file1.txt', isDir: false },
            { name: 'dir1', isDir: true },
          ]);
        })
      );

      const result = await fsApi.list('/test/root', '');
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('file1.txt');
    });

    it('should extract and throw error message from response', async () => {
      server.use(
        http.get('/api/fs/list', () => {
          return HttpResponse.json(
            { error: 'Directory not found' },
            { status: 404 }
          );
        })
      );

      await expect(fsApi.list('/test/root', 'nonexistent')).rejects.toThrow(
        'Directory not found'
      );
    });

    it('should throw generic error when response has no error field', async () => {
      server.use(
        http.get('/api/fs/list', () => {
          return HttpResponse.error();
        })
      );

      await expect(fsApi.list('/test/root', '')).rejects.toThrow();
    });
  });

  describe('stat', () => {
    it('should return file stats', async () => {
      server.use(
        http.get('/api/fs/stat', () => {
          return HttpResponse.json({
            isDir: false,
            size: 1024,
            mtime: Date.now(),
          });
        })
      );

      const result = await fsApi.stat('/test/root', 'file.txt');
      expect(result.isDir).toBe(false);
      expect(result.size).toBe(1024);
      expect(result).toHaveProperty('mtime');
    });

    it('should handle 404 errors', async () => {
      server.use(
        http.get('/api/fs/stat', () => {
          return HttpResponse.json({ error: 'Not found' }, { status: 404 });
        })
      );

      await expect(fsApi.stat('/test/root', 'missing.txt')).rejects.toThrow(
        'Not found'
      );
    });
  });

  describe('read', () => {
    it('should read file content', async () => {
      server.use(
        http.get('/api/fs/read', () => {
          return HttpResponse.json({ content: 'Hello World' });
        })
      );

      const result = await fsApi.read('/test/root', 'file.txt');
      expect(result.content).toBe('Hello World');
    });

    it('should handle read errors', async () => {
      server.use(
        http.get('/api/fs/read', () => {
          return HttpResponse.json(
            { error: 'Permission denied' },
            { status: 403 }
          );
        })
      );

      await expect(fsApi.read('/test/root', 'secret.txt')).rejects.toThrow(
        'Permission denied'
      );
    });
  });

  describe('write', () => {
    it('should write file successfully', async () => {
      server.use(
        http.post('/api/fs/write', () => {
          return HttpResponse.json({ ok: true });
        })
      );

      const result = await fsApi.write('/test/root', 'file.txt', 'content');
      expect(result.ok).toBe(true);
    });

    it('should handle write errors', async () => {
      server.use(
        http.post('/api/fs/write', () => {
          return HttpResponse.json(
            { error: 'Disk full' },
            { status: 500 }
          );
        })
      );

      await expect(
        fsApi.write('/test/root', 'file.txt', 'content')
      ).rejects.toThrow('Disk full');
    });
  });

  describe('mkdir', () => {
    it('should create directory successfully', async () => {
      server.use(
        http.post('/api/fs/mkdir', () => {
          return HttpResponse.json({ ok: true });
        })
      );

      const result = await fsApi.mkdir('/test/root', 'newdir');
      expect(result.ok).toBe(true);
    });

    it('should handle mkdir errors', async () => {
      server.use(
        http.post('/api/fs/mkdir', () => {
          return HttpResponse.json(
            { error: 'Permission denied' },
            { status: 403 }
          );
        })
      );

      await expect(fsApi.mkdir('/test/root', 'restricted')).rejects.toThrow(
        'Permission denied'
      );
    });
  });

  describe('del', () => {
    it('should delete successfully', async () => {
      server.use(
        http.post('/api/fs/delete', () => {
          return HttpResponse.json({ ok: true });
        })
      );

      const result = await fsApi.del('/test/root', 'file.txt');
      expect(result.ok).toBe(true);
    });

    it('should handle delete errors', async () => {
      server.use(
        http.post('/api/fs/delete', () => {
          return HttpResponse.json(
            { error: 'File in use' },
            { status: 500 }
          );
        })
      );

      await expect(fsApi.del('/test/root', 'locked.txt')).rejects.toThrow(
        'File in use'
      );
    });
  });
});

describe('execApi', () => {
  describe('install', () => {
    it('should install packages successfully', async () => {
      server.use(
        http.post('/api/deps/install', () => {
          return HttpResponse.json({ exitCode: 0, output: 'Installation complete' });
        })
      );

      const result = await execApi.install('/test/root', ['react'], false, 'pnpm');
      expect(result.exitCode).toBe(0);
      expect(result.output).toBe('Installation complete');
    });

    it('should handle installation errors', async () => {
      server.use(
        http.post('/api/deps/install', () => {
          return HttpResponse.json(
            { error: 'Package not found' },
            { status: 400 }
          );
        })
      );

      await expect(
        execApi.install('/test/root', ['invalid-package'])
      ).rejects.toThrow('Package not found');
    });
  });

  describe('run', () => {
    it('should run command successfully', async () => {
      server.use(
        http.post('/api/exec', () => {
          return HttpResponse.json({ exitCode: 0, output: 'Command output' });
        })
      );

      const result = await execApi.run('/test/root', 'echo hello');
      expect(result.exitCode).toBe(0);
      expect(result.output).toBe('Command output');
    });

    it('should handle command errors', async () => {
      server.use(
        http.post('/api/exec', () => {
          return HttpResponse.json(
            { error: 'Command failed' },
            { status: 500 }
          );
        })
      );

      await expect(execApi.run('/test/root', 'invalid-cmd')).rejects.toThrow(
        'Command failed'
      );
    });
  });
});