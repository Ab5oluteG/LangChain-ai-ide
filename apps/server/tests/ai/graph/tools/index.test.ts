import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { executeTool, allToolSchemas } from '../../../../src/ai/graph/tools/index.js';

describe('Tool Execution', () => {
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), 'tool-executor-test-' + Date.now());
    await fs.mkdir(testDir, { recursive: true });
  });

  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe('executeTool', () => {
    it('should execute list_directory', async () => {
      const result = await executeTool('list_directory', { targetPath: '.' }, testDir);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should execute read_file', async () => {
      const filePath = 'test.txt';
      await fs.writeFile(path.join(testDir, filePath), 'content');

      const result = await executeTool('read_file', { filePath }, testDir);

      expect(result.success).toBe(true);
      expect(result.data?.content).toBe('content');
    });

    it('should execute write_file', async () => {
      const result = await executeTool(
        'write_file',
        { filePath: 'new.txt', content: 'new content' },
        testDir
      );

      expect(result.success).toBe(true);
      expect(result.data?.path).toBe('new.txt');

      const content = await fs.readFile(path.join(testDir, 'new.txt'), 'utf-8');
      expect(content).toBe('new content');
    });

    it('should execute edit_file', async () => {
      const filePath = 'edit-test.txt';
      await fs.writeFile(path.join(testDir, filePath), 'old text');

      const result = await executeTool(
        'edit_file',
        {
          filePath,
          oldString: 'old',
          newString: 'new',
          replaceAll: false,
        },
        testDir
      );

      expect(result.success).toBe(true);

      const content = await fs.readFile(path.join(testDir, filePath), 'utf-8');
      expect(content).toBe('new text');
    });

    it('should execute glob_files', async () => {
      await fs.writeFile(path.join(testDir, 'file1.ts'), '');
      await fs.writeFile(path.join(testDir, 'file2.js'), '');

      const result = await executeTool('glob_files', { pattern: '*.ts' }, testDir);

      expect(result.success).toBe(true);
      expect(result.data?.files).toBeDefined();
    });

    it('should execute ripgrep_search', async () => {
      await fs.writeFile(path.join(testDir, 'search.txt'), 'searchable content');

      const result = await executeTool(
        'ripgrep_search',
        { pattern: 'searchable' },
        testDir
      );

      expect(result.success).toBe(true);
      expect(result.data?.matches).toBeDefined();
    });

    it('should execute semantic_search', async () => {
      const result = await executeTool(
        'semantic_search',
        { query: 'test query', topK: 5 },
        testDir
      );

      // Semantic search might not be available, but should not crash
      expect(result).toBeDefined();
      expect(result.success !== undefined).toBe(true);
    });

    it('should execute delete_file', async () => {
      const filePath = 'delete-me.txt';
      await fs.writeFile(path.join(testDir, filePath), 'delete this');

      const result = await executeTool('delete_file', { filePath }, testDir);

      expect(result.success).toBe(true);

      const exists = await fs.stat(path.join(testDir, filePath)).catch(() => null);
      expect(exists).toBeNull();
    });

    it('should execute install_dependencies', async () => {
      const result = await executeTool(
        'install_dependencies',
        { packageManager: 'npm', packages: ['lodash'] },
        testDir
      );

      // Will likely fail in test environment, but should return proper structure
      expect(result).toBeDefined();
      expect(result.success !== undefined).toBe(true);
    });

    it('should execute execute_command', async () => {
      const result = await executeTool(
        'execute_command',
        { command: 'echo "test"' },
        testDir
      );

      expect(result.success).toBe(true);
      expect(result.data?.stdout).toContain('test');
    });

    it('should handle unknown tool names', async () => {
      const result = await executeTool('unknown_tool', {}, testDir);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown tool');
    });

    it('should handle tool execution errors gracefully', async () => {
      // Try to read non-existent file
      const result = await executeTool(
        'read_file',
        { filePath: 'non-existent.txt' },
        testDir
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('Tool schemas', () => {
    it('should export all tool schemas', () => {
      expect(allToolSchemas).toBeDefined();
      expect(Array.isArray(allToolSchemas)).toBe(true);
      expect(allToolSchemas.length).toBeGreaterThan(0);
    });

    it('should include file tool schemas', () => {
      const fileTools = ['list_directory', 'read_file', 'write_file', 'edit_file', 'glob_files'];
      
      for (const toolName of fileTools) {
        const schema = allToolSchemas.find(s => s.function.name === toolName);
        expect(schema).toBeDefined();
        expect(schema?.function.description).toBeDefined();
        expect(schema?.function.parameters).toBeDefined();
      }
    });

    it('should include search tool schemas', () => {
      const searchTools = ['ripgrep_search', 'semantic_search'];
      
      for (const toolName of searchTools) {
        const schema = allToolSchemas.find(s => s.function.name === toolName);
        expect(schema).toBeDefined();
      }
    });

    it('should include system tool schemas', () => {
      const systemTools = ['delete_file', 'install_dependencies', 'execute_command'];
      
      for (const toolName of systemTools) {
        const schema = allToolSchemas.find(s => s.function.name === toolName);
        expect(schema).toBeDefined();
      }
    });

    it('should have proper schema structure', () => {
      for (const schema of allToolSchemas) {
        expect(schema.type).toBe('function');
        expect(schema.function).toBeDefined();
        expect(schema.function.name).toBeDefined();
        expect(schema.function.description).toBeDefined();
        expect(schema.function.parameters).toBeDefined();
        expect(schema.function.parameters.type).toBe('object');
        expect(schema.function.parameters.properties).toBeDefined();
      }
    });
  });
});

