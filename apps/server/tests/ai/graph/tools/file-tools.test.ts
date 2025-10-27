import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { 
  listDirectory, 
  readFile, 
  writeFile, 
  editFile, 
  globFiles 
} from '../../../../src/ai/graph/tools/file-tools.js';

describe('File Tools', () => {
  let testDir: string;

  beforeAll(async () => {
    // Create a temporary test directory
    testDir = path.join(os.tmpdir(), 'file-tools-test-' + Date.now());
    await fs.mkdir(testDir, { recursive: true });
  });

  afterAll(async () => {
    // Clean up test directory
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe('listDirectory', () => {
    it('should list files and directories', async () => {
      // Create test files
      await fs.writeFile(path.join(testDir, 'test.txt'), 'content');
      await fs.mkdir(path.join(testDir, 'subdir'), { recursive: true });

      const result = await listDirectory(testDir, '.');

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.items).toBeDefined();
      expect(result.data?.items.length).toBeGreaterThanOrEqual(2);
    });

    it('should not list hidden files', async () => {
      await fs.writeFile(path.join(testDir, '.hidden'), 'secret');

      const result = await listDirectory(testDir, '.');

      expect(result.success).toBe(true);
      expect(result.data?.items.every(item => !item.name.startsWith('.'))).toBe(true);
    });

    it('should not list node_modules', async () => {
      await fs.mkdir(path.join(testDir, 'node_modules'), { recursive: true });

      const result = await listDirectory(testDir, '.');

      expect(result.success).toBe(true);
      expect(result.data?.items.every(item => item.name !== 'node_modules')).toBe(true);
    });

    it('should fail for non-existent directory', async () => {
      const result = await listDirectory(testDir, 'non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should prevent path traversal attacks', async () => {
      const result = await listDirectory(testDir, '../../../etc');

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside workspace boundary');
    });
  });

  describe('readFile', () => {
    it('should read file content', async () => {
      const filePath = 'test-read.txt';
      const content = 'Hello, World!';
      await fs.writeFile(path.join(testDir, filePath), content);

      const result = await readFile(testDir, filePath);

      expect(result.success).toBe(true);
      expect(result.data?.content).toBe(content);
      expect(result.data?.lines).toBe(1);
    });

    it('should limit lines when maxLines is specified', async () => {
      const filePath = 'test-lines.txt';
      const content = 'line1\nline2\nline3\nline4\nline5';
      await fs.writeFile(path.join(testDir, filePath), content);

      const result = await readFile(testDir, filePath, 3);

      expect(result.success).toBe(true);
      expect(result.data?.content).toContain('line1');
      expect(result.data?.content).toContain('line2');
      expect(result.data?.content).toContain('line3');
      expect(result.data?.content).toContain('more lines');
    });

    it('should fail for non-existent file', async () => {
      const result = await readFile(testDir, 'non-existent.txt');

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not exist');
    });

    it('should prevent path traversal', async () => {
      const result = await readFile(testDir, '../../../etc/passwd');

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside workspace boundary');
    });

    it('should reject files that are too large', async () => {
      const filePath = 'large-file.txt';
      const largeContent = 'x'.repeat(100 * 1024); // 100KB
      await fs.writeFile(path.join(testDir, filePath), largeContent);

      const result = await readFile(testDir, filePath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('too large');
    });
  });

  describe('writeFile', () => {
    it('should write file content', async () => {
      const filePath = 'test-write.txt';
      const content = 'New content';

      const result = await writeFile(testDir, filePath, content);

      expect(result.success).toBe(true);
      expect(result.data?.path).toBe(filePath);

      // Verify file was written
      const fileContent = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(fileContent).toBe(content);
    });

    it('should create parent directories', async () => {
      const filePath = 'nested/dir/test.txt';
      const content = 'Nested file';

      const result = await writeFile(testDir, filePath, content);

      expect(result.success).toBe(true);

      // Verify file was written
      const fileContent = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(fileContent).toBe(content);
    });

    it('should overwrite existing file', async () => {
      const filePath = 'test-overwrite.txt';
      await fs.writeFile(path.join(testDir, filePath), 'old content');

      const newContent = 'new content';
      const result = await writeFile(testDir, filePath, newContent);

      expect(result.success).toBe(true);

      const fileContent = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(fileContent).toBe(newContent);
    });

    it('should prevent path traversal', async () => {
      const result = await writeFile(testDir, '../../../tmp/malicious.txt', 'bad');

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside workspace boundary');
    });
  });

  describe('editFile', () => {
    it('should replace string in file', async () => {
      const filePath = 'test-edit.txt';
      const originalContent = 'Hello World';
      await fs.writeFile(path.join(testDir, filePath), originalContent);

      const result = await editFile(testDir, filePath, 'World', 'Universe');

      expect(result.success).toBe(true);
      expect(result.data?.replacements).toBe(1);

      const fileContent = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(fileContent).toBe('Hello Universe');
    });

    it('should fail if old string not found', async () => {
      const filePath = 'test-not-found.txt';
      await fs.writeFile(path.join(testDir, filePath), 'Hello World');

      const result = await editFile(testDir, filePath, 'NotFound', 'Something');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should fail if string appears multiple times without replaceAll', async () => {
      const filePath = 'test-multiple.txt';
      await fs.writeFile(path.join(testDir, filePath), 'foo foo foo');

      const result = await editFile(testDir, filePath, 'foo', 'bar', false);

      expect(result.success).toBe(false);
      expect(result.error).toContain('appears');
      expect(result.error).toContain('times');
    });

    it('should replace all occurrences when replaceAll is true', async () => {
      const filePath = 'test-replace-all.txt';
      await fs.writeFile(path.join(testDir, filePath), 'foo foo foo');

      const result = await editFile(testDir, filePath, 'foo', 'bar', true);

      expect(result.success).toBe(true);
      expect(result.data?.replacements).toBe(3);

      const fileContent = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(fileContent).toBe('bar bar bar');
    });

    it('should fail for non-existent file', async () => {
      const result = await editFile(testDir, 'non-existent.txt', 'old', 'new');

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not exist');
    });

    it('should prevent path traversal', async () => {
      const result = await editFile(testDir, '../../../etc/passwd', 'root', 'hacker');

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside workspace boundary');
    });
  });

  describe('globFiles', () => {
    beforeAll(async () => {
      // Create test files for glob
      await fs.writeFile(path.join(testDir, 'file1.ts'), '');
      await fs.writeFile(path.join(testDir, 'file2.ts'), '');
      await fs.writeFile(path.join(testDir, 'file3.js'), '');
      await fs.mkdir(path.join(testDir, 'src'), { recursive: true });
      await fs.writeFile(path.join(testDir, 'src', 'index.ts'), '');
    });

    it('should find files matching pattern', async () => {
      const result = await globFiles(testDir, '*.ts');

      expect(result.success).toBe(true);
      expect(result.data?.files).toBeDefined();
      expect(result.data?.files.length).toBeGreaterThan(0);
      expect(result.data?.files.every(f => f.endsWith('.ts'))).toBe(true);
    });

    it('should find files recursively', async () => {
      const result = await globFiles(testDir, '**/*.ts');

      expect(result.success).toBe(true);
      expect(result.data?.files.length).toBeGreaterThanOrEqual(3); // file1.ts, file2.ts, src/index.ts
    });

    it('should limit results to maxResults', async () => {
      const result = await globFiles(testDir, '**/*', 2);

      expect(result.success).toBe(true);
      expect(result.data?.files.length).toBeLessThanOrEqual(2);
      expect(result.data?.hasMore).toBeDefined();
    });

    it('should ignore node_modules and build directories', async () => {
      await fs.mkdir(path.join(testDir, 'node_modules'), { recursive: true });
      await fs.writeFile(path.join(testDir, 'node_modules', 'lib.js'), '');

      const result = await globFiles(testDir, '**/*.js');

      expect(result.success).toBe(true);
      expect(result.data?.files.every(f => !f.includes('node_modules'))).toBe(true);
    });
  });
});

