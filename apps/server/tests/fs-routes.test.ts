import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import fse from 'fs-extra';
import * as path from 'path';
import * as os from 'os';
import { buildApp } from './helper.js';


describe('File System Routes', () => {
    let app: FastifyInstance;
    let testRoot: string;
  
    beforeAll(async () => {
      // Create a temporary directory for testing
      testRoot = path.join(os.tmpdir(), `ide-test-${Date.now()}`);
      await fse.ensureDir(testRoot);
      
      // Create test file structure
      await fse.ensureDir(path.join(testRoot, 'src'));
      await fse.writeFile(path.join(testRoot, 'test.txt'), 'Hello World');
      await fse.writeFile(path.join(testRoot, 'src', 'index.ts'), 'console.log("test")');
    });
  
    afterAll(async () => {
      // Cleanup
      await fse.remove(testRoot);
    });
  
    beforeEach(async () => {
      app = await buildApp();
    });
  
    afterEach(async () => {
      await app.close();
    });

  describe('GET /api/roots', () => {
    it('should return array of suggested roots', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/roots',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('roots');
      expect(Array.isArray(body.roots)).toBe(true);
    });

    it('should only include existing directories', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/roots',
      });

      const body = JSON.parse(response.body);
      
      // All returned paths should exist
      for (const root of body.roots) {
        const exists = await fse.pathExists(root);
        expect(exists).toBe(true);
      }
    });
  });

  describe('GET /api/fs/list', () => {
    it('should list directory contents', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/list',
        query: { root: testRoot, dir: '' },
      });

      expect(response.statusCode).toBe(200);
      const items = JSON.parse(response.body);
      expect(Array.isArray(items)).toBe(true);
      expect(items.length).toBeGreaterThan(0);
      expect(items[0]).toHaveProperty('name');
      expect(items[0]).toHaveProperty('isDir');
    });

    it('should return 400 when root is missing', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/list',
        query: { dir: '' },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Missing root');
    });

    it('should return 404 when directory does not exist', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/list',
        query: { root: testRoot, dir: 'nonexistent' },
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Directory not found');
    });

    it('should return 400 when path is not a directory', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/list',
        query: { root: testRoot, dir: 'test.txt' },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Path is not a directory');
    });

    it('should prevent path escaping', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/list',
        query: { root: testRoot, dir: '../../../etc' },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toContain('Path escapes root');
    });
  });

  describe('GET /api/fs/stat', () => {
    it('should return file stats', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/stat',
        query: { root: testRoot, path: 'test.txt' },
      });

      expect(response.statusCode).toBe(200);
      const stats = JSON.parse(response.body);
      expect(stats).toHaveProperty('isDir');
      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('mtime');
      expect(stats.isDir).toBe(false);
    });

    it('should return directory stats', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/stat',
        query: { root: testRoot, path: 'src' },
      });

      expect(response.statusCode).toBe(200);
      const stats = JSON.parse(response.body);
      expect(stats.isDir).toBe(true);
    });

    it('should return 404 for non-existent path', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/stat',
        query: { root: testRoot, path: 'nonexistent.txt' },
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 when root is missing', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/stat',
        query: { path: 'test.txt' },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('GET /api/fs/read', () => {
    it('should read file content', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/read',
        query: { root: testRoot, path: 'test.txt' },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('content');
      expect(body.content).toBe('Hello World');
    });

    it('should return 404 for non-existent file', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/read',
        query: { root: testRoot, path: 'nonexistent.txt' },
      });

      expect(response.statusCode).toBe(404);
    });

    it('should prevent path escaping', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/fs/read',
        query: { root: testRoot, path: '../../../etc/passwd' },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /api/fs/write', () => {
    it('should write file content', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/write',
        payload: {
          root: testRoot,
          path: 'newfile.txt',
          content: 'New content',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.ok).toBe(true);

      // Verify file was created
      const content = await fse.readFile(path.join(testRoot, 'newfile.txt'), 'utf8');
      expect(content).toBe('New content');
    });

    it('should create parent directories', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/write',
        payload: {
          root: testRoot,
          path: 'deep/nested/file.txt',
          content: 'Nested content',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify file was created with parent dirs
      const exists = await fse.pathExists(path.join(testRoot, 'deep/nested/file.txt'));
      expect(exists).toBe(true);
    });

    it('should overwrite existing file', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/write',
        payload: {
          root: testRoot,
          path: 'test.txt',
          content: 'Updated content',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify content was updated
      const content = await fse.readFile(path.join(testRoot, 'test.txt'), 'utf8');
      expect(content).toBe('Updated content');
    });

    it('should return 400 when root is missing', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/write',
        payload: {
          path: 'test.txt',
          content: 'content',
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should prevent path escaping', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/write',
        payload: {
          root: testRoot,
          path: '../../../tmp/escape.txt',
          content: 'malicious',
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('POST /api/fs/mkdir', () => {
    it('should create directory', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/mkdir',
        payload: {
          root: testRoot,
          path: 'newdir',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify directory was created
      const stats = await fse.stat(path.join(testRoot, 'newdir'));
      expect(stats.isDirectory()).toBe(true);
    });

    it('should create nested directories', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/mkdir',
        payload: {
          root: testRoot,
          path: 'level1/level2/level3',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify nested directories were created
      const exists = await fse.pathExists(path.join(testRoot, 'level1/level2/level3'));
      expect(exists).toBe(true);
    });

    it('should handle existing directory gracefully', async () => {
      // Create directory first
      await fse.ensureDir(path.join(testRoot, 'existing'));

      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/mkdir',
        payload: {
          root: testRoot,
          path: 'existing',
        },
      });

      expect(response.statusCode).toBe(200);
    });
  });

  describe('POST /api/fs/delete', () => {
    it('should delete file', async () => {
      // Create a file to delete
      const filePath = path.join(testRoot, 'to-delete.txt');
      await fse.writeFile(filePath, 'delete me');

      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/delete',
        payload: {
          root: testRoot,
          path: 'to-delete.txt',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify file was deleted
      const exists = await fse.pathExists(filePath);
      expect(exists).toBe(false);
    });

    it('should delete directory recursively', async () => {
      // Create a directory with contents
      await fse.ensureDir(path.join(testRoot, 'dir-to-delete/subdir'));
      await fse.writeFile(path.join(testRoot, 'dir-to-delete/file.txt'), 'content');

      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/delete',
        payload: {
          root: testRoot,
          path: 'dir-to-delete',
        },
      });

      expect(response.statusCode).toBe(200);

      // Verify directory was deleted
      const exists = await fse.pathExists(path.join(testRoot, 'dir-to-delete'));
      expect(exists).toBe(false);
    });

    it('should prevent path escaping', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/fs/delete',
        payload: {
          root: testRoot,
          path: '../../../important',
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});