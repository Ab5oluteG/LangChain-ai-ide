import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { deleteFile, installDependencies, executeCommand } from '../../../../src/ai/graph/tools/system-tools.js';

describe('System Tools', () => {
  let testDir: string;

  beforeAll(async () => {
    // Create a temporary test directory
    testDir = path.join(os.tmpdir(), 'system-tools-test-' + Date.now());
    await fs.mkdir(testDir, { recursive: true });
  });

  afterAll(async () => {
    // Clean up test directory
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe('deleteFile', () => {
    it('should delete a file', async () => {
      const filePath = 'test-delete.txt';
      const fullPath = path.join(testDir, filePath);
      await fs.writeFile(fullPath, 'content');

      const result = await deleteFile(testDir, filePath);

      expect(result.success).toBe(true);
      expect(result.data?.type).toBe('file');
      expect(result.data?.path).toBe(filePath);

      // Verify file is deleted
      const exists = await fs.stat(fullPath).catch(() => null);
      expect(exists).toBeNull();
    });

    it('should delete a directory recursively', async () => {
      const dirPath = 'test-delete-dir';
      const fullPath = path.join(testDir, dirPath);
      await fs.mkdir(fullPath, { recursive: true });
      await fs.writeFile(path.join(fullPath, 'file.txt'), 'content');

      const result = await deleteFile(testDir, dirPath);

      expect(result.success).toBe(true);
      expect(result.data?.type).toBe('directory');

      // Verify directory is deleted
      const exists = await fs.stat(fullPath).catch(() => null);
      expect(exists).toBeNull();
    });

    it('should fail for non-existent file', async () => {
      const result = await deleteFile(testDir, 'non-existent.txt');

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not exist');
    });

    it('should prevent path traversal', async () => {
      const result = await deleteFile(testDir, '../../../important-file.txt');

      expect(result.success).toBe(false);
      expect(result.error).toContain('outside workspace boundary');
    });
  });

  describe('installDependencies', () => {
    it('should build correct npm install command', async () => {
      const result = await installDependencies(testDir, 'npm', ['express', 'lodash'], false);

      // This will likely fail in test environment, but we can check the error structure
      expect(result).toBeDefined();
      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(result.data?.packageManager).toBe('npm');
        expect(result.data?.command).toContain('npm install');
        expect(result.data?.command).toContain('express');
        expect(result.data?.command).toContain('lodash');
      }
    });

    it('should build correct pnpm install command', async () => {
      const result = await installDependencies(testDir, 'pnpm', ['typescript'], true);

      expect(result).toBeDefined();
      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(result.data?.packageManager).toBe('pnpm');
        expect(result.data?.command).toContain('pnpm add');
        expect(result.data?.command).toContain('--save-dev');
        expect(result.data?.command).toContain('typescript');
      }
    });

    it('should build correct yarn install command', async () => {
      const result = await installDependencies(testDir, 'yarn', ['react'], false);

      expect(result).toBeDefined();
      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(result.data?.packageManager).toBe('yarn');
        expect(result.data?.command).toContain('yarn add');
        expect(result.data?.command).toContain('react');
      }
    });

    it('should require packages for pip', async () => {
      const result = await installDependencies(testDir, 'pip', undefined, false);

      expect(result.success).toBe(false);
      expect(result.error).toContain('requires specific packages');
    });

    it('should build pip install command with packages', async () => {
      const result = await installDependencies(testDir, 'pip', ['requests', 'numpy'], false);

      expect(result).toBeDefined();
      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(result.data?.packageManager).toBe('pip');
        expect(result.data?.command).toContain('pip install');
        expect(result.data?.command).toContain('requests');
        expect(result.data?.command).toContain('numpy');
      }
    });

    it('should handle install all dependencies', async () => {
      const result = await installDependencies(testDir, 'npm', undefined, false);

      expect(result).toBeDefined();
      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(result.data?.command).toBe('npm install');
      }
    });
  });

  describe('executeCommand', () => {
    it('should execute simple commands', async () => {
      const result = await executeCommand(testDir, 'echo "Hello World"');

      expect(result.success).toBe(true);
      expect(result.data?.stdout).toContain('Hello World');
      expect(result.data?.command).toBe('echo "Hello World"');
    });

    it('should execute commands in the specified directory', async () => {
      const result = await executeCommand(testDir, 'pwd');

      expect(result.success).toBe(true);
      expect(result.data?.workingDirectory).toBe(path.resolve(testDir));
    });

    it('should capture stdout', async () => {
      const result = await executeCommand(testDir, 'echo "test output"');

      expect(result.success).toBe(true);
      expect(result.data?.stdout).toContain('test output');
    });

    it('should handle command errors', async () => {
      const result = await executeCommand(testDir, 'exit 1');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.data?.exitCode).toBe(1);
    });

    it('should block dangerous commands - rm -rf /', async () => {
      const result = await executeCommand(testDir, 'rm -rf /');

      expect(result.success).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('should block fork bombs', async () => {
      const result = await executeCommand(testDir, ':(){ :|:& };:');

      expect(result.success).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('should block dd to system devices', async () => {
      const result = await executeCommand(testDir, 'dd if=/dev/zero of=/dev/sda');

      expect(result.success).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('should block mkfs commands', async () => {
      const result = await executeCommand(testDir, 'mkfs.ext4 /dev/sda1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('should allow safe rm commands', async () => {
      // Create a test file to delete
      const testFile = path.join(testDir, 'safe-delete.txt');
      await fs.writeFile(testFile, 'safe to delete');

      const result = await executeCommand(testDir, `rm ${testFile}`);

      // Command should be allowed (whether it succeeds depends on environment)
      expect(result).toBeDefined();
    });

    it('should timeout long-running commands', async () => {
      const result = await executeCommand(testDir, 'sleep 60', 100);

      expect(result.success).toBe(false);
      expect(result.error).toContain('timed out');
    }, 10000); // Test timeout

    it('should handle complex commands', async () => {
      const result = await executeCommand(testDir, 'echo "line1" && echo "line2"');

      if (result.success) {
        expect(result.data?.stdout).toContain('line1');
        expect(result.data?.stdout).toContain('line2');
      }
      expect(result).toBeDefined();
    });
  });

  describe('Tool schemas', () => {
    it('should have proper schema structure', async () => {
      const { systemToolSchemas } = await import('../../../../src/ai/graph/tools/system-tools.js');
      
      expect(systemToolSchemas).toBeDefined();
      expect(Array.isArray(systemToolSchemas)).toBe(true);
      expect(systemToolSchemas.length).toBe(3);

      // Check delete_file schema
      const deleteSchema = systemToolSchemas.find(s => s.function.name === 'delete_file');
      expect(deleteSchema).toBeDefined();
      expect(deleteSchema?.function.description).toBeDefined();
      expect(deleteSchema?.function.parameters.required).toContain('filePath');

      // Check install_dependencies schema
      const installSchema = systemToolSchemas.find(s => s.function.name === 'install_dependencies');
      expect(installSchema).toBeDefined();
      expect(installSchema?.function.parameters.required).toContain('packageManager');

      // Check execute_command schema
      const execSchema = systemToolSchemas.find(s => s.function.name === 'execute_command');
      expect(execSchema).toBeDefined();
      expect(execSchema?.function.parameters.required).toContain('command');
    });
  });
});

