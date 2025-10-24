import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { FastifyInstance } from 'fastify';
import fse from 'fs-extra';
import * as path from 'path';
import * as os from 'os';
import { buildApp } from './helper.js';

describe('Execution Routes', () => {
  let app: FastifyInstance;
  let testRoot: string;

  beforeAll(async () => {
    testRoot = path.join(os.tmpdir(), `ide-exec-test-${Date.now()}`);
    await fse.ensureDir(testRoot);
    
    // Create a simple package.json for testing
    await fse.writeFile(
      path.join(testRoot, 'package.json'),
      JSON.stringify({ name: 'test-project', version: '1.0.0' })
    );
  });

  afterAll(async () => {
    await fse.remove(testRoot);
  });

  beforeEach(async () => {
    app = await buildApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/exec', () => {
    it('should execute a simple command successfully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          root: testRoot,
          cmd: 'echo "Hello World"',
          shell: true,
        },
      });

      if (response.statusCode !== 200) {
        console.log('Error response:', JSON.parse(response.body));
      }

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('exitCode');
      expect(body).toHaveProperty('output');
      expect(body.exitCode).toBe(0);
      expect(body.output).toContain('Hello World');
    });

    it('should return error for missing root', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          cmd: 'echo test',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Missing "root"');
    });

    it('should return error for missing cmd', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          root: testRoot,
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Missing "cmd"');
    });

    it('should prevent path escaping in cwd', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          root: testRoot,
          cmd: 'pwd',
          cwd: '../../../etc',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('Path escapes root');
    });

    it('should execute command in specified cwd', async () => {
      // Create a subdirectory
      const subdir = 'testdir';
      await fse.ensureDir(path.join(testRoot, subdir));

      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          root: testRoot,
          cmd: 'pwd',
          cwd: subdir,
          shell: true,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.exitCode).toBe(0);
      expect(body.output).toContain('testdir');
    });

    it('should return non-zero exit code for failed command', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/exec',
        payload: {
          root: testRoot,
          cmd: 'exit 1',
          shell: true,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.exitCode).toBe(1);
    });
  });

  describe('POST /api/deps/install', () => {
    it('should return error for missing root', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          pkgs: ['lodash'],
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Missing "root"');
    });

    it('should return error for empty packages array', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          root: testRoot,
          pkgs: [],
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('No packages provided');
    });

    it('should return error for missing packages', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          root: testRoot,
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('No packages provided');
    });

    it('should return error for unsupported package manager', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          root: testRoot,
          pkgs: ['lodash'],
          manager: 'bun', // unsupported
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Unsupported package manager');
    });

    it('should prevent path escaping in cwd', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          root: testRoot,
          pkgs: ['lodash'],
          cwd: '../../../tmp',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('Path escapes root');
    });

    // Note: This test actually tries to install a package - skip in CI
    it.skip('should install a package with pnpm', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/deps/install',
        payload: {
          root: testRoot,
          pkgs: ['tiny-invariant'],
          manager: 'pnpm',
          dev: false,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('exitCode');
      expect(body).toHaveProperty('output');
    }, 60000); // 60s timeout for actual installation

    it('should accept valid package managers', async () => {
      // Just test the validation, not actual installation
      const managers = ['pnpm', 'npm', 'yarn'];
      
      for (const manager of managers) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/deps/install',
          payload: {
            root: testRoot,
            pkgs: ['test-package-that-doesnt-exist-xyz'],
            manager,
          },
        });

        // Should not fail with "Unsupported package manager"
        // Will fail with package not found or other error
        const body = JSON.parse(response.body);
        expect(body.error).not.toBe('Unsupported package manager');
      }
    }, 30000);
  });
});