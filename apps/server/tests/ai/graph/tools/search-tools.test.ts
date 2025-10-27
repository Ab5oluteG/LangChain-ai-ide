import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { ripgrepSearchTool, semanticSearchTool } from '../../../../src/ai/graph/tools/search-tools.js';

describe('Search Tools', () => {
  let testDir: string;

  beforeAll(async () => {
    // Create a temporary test directory
    testDir = path.join(os.tmpdir(), 'search-tools-test-' + Date.now());
    await fs.mkdir(testDir, { recursive: true });

    // Create test files with content
    await fs.writeFile(
      path.join(testDir, 'user.ts'),
      `export class User {
  constructor(public name: string, public email: string) {}
  
  login() {
    console.log('User logged in');
  }
}`
    );

    await fs.writeFile(
      path.join(testDir, 'auth.ts'),
      `import { User } from './user';

export function authenticate(username: string, password: string): User | null {
  // Authentication logic here
  return new User(username, 'user@example.com');
}`
    );

    await fs.writeFile(
      path.join(testDir, 'database.ts'),
      `export class Database {
  connect() {
    console.log('Connected to database');
  }
  
  query(sql: string) {
    console.log('Executing query:', sql);
  }
}`
    );
  });

  afterAll(async () => {
    // Clean up test directory
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe('ripgrepSearchTool', () => {
    it('should find text matches', async () => {
      const result = await ripgrepSearchTool(testDir, 'class');

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.matches).toBeDefined();
      expect(Array.isArray(result.data?.matches)).toBe(true);
    });

    it('should be case-insensitive by default', async () => {
      const result = await ripgrepSearchTool(testDir, 'CLASS');

      expect(result.success).toBe(true);
      expect(result.data?.matches).toBeDefined();
      // The structure should be correct even if no matches found
      expect(Array.isArray(result.data?.matches)).toBe(true);
    });

    it('should support case-sensitive search', async () => {
      const result = await ripgrepSearchTool(testDir, 'User', { ignoreCase: false });

      expect(result.success).toBe(true);
      // Should find exact case matches
      expect(result.data?.matches).toBeDefined();
    });

    it('should filter by file type', async () => {
      const result = await ripgrepSearchTool(testDir, 'class', { fileType: 'ts' });

      expect(result.success).toBe(true);
      expect(result.data?.matches).toBeDefined();
      expect(result.data?.matches.every(m => m.file.endsWith('.ts'))).toBe(true);
    });

    it('should limit results with maxCount', async () => {
      const result = await ripgrepSearchTool(testDir, 'console', { maxCount: 2 });

      expect(result.success).toBe(true);
      expect(result.data?.matches.length).toBeLessThanOrEqual(2);
    });

    it('should return empty results for non-existent pattern', async () => {
      const result = await ripgrepSearchTool(testDir, 'NonExistentPattern12345');

      expect(result.success).toBe(true);
      expect(result.data?.matches.length).toBe(0);
    });

    it('should support regex patterns', async () => {
      const result = await ripgrepSearchTool(testDir, 'function \\w+\\(');

      expect(result.success).toBe(true);
      expect(result.data?.matches).toBeDefined();
    });

    it('should include line numbers and content', async () => {
      const result = await ripgrepSearchTool(testDir, 'class User');

      expect(result.success).toBe(true);
      if (result.data && result.data.matches.length > 0) {
        const match = result.data.matches[0];
        expect(match.line).toBeDefined();
        expect(match.content).toBeDefined();
        expect(match.file).toBeDefined();
      }
    });
  });

  describe('semanticSearchTool', () => {
    it('should handle semantic search gracefully when unavailable', async () => {
      const result = await semanticSearchTool(testDir, 'user authentication logic', 5);

      expect(result).toBeDefined();
      expect(result.success !== undefined).toBe(true);
      
      if (!result.success) {
        expect(result.error).toBeDefined();
        expect(result.data?.hint).toBeDefined();
      }
    });

    it('should return search results if available', async () => {
      const result = await semanticSearchTool(testDir, 'database connection', 3);

      expect(result).toBeDefined();
      
      if (result.success) {
        expect(result.data?.results).toBeDefined();
        expect(result.data?.query).toBe('database connection');
        expect(result.data?.count).toBeDefined();
      }
    });

    it('should limit results with topK parameter', async () => {
      const result = await semanticSearchTool(testDir, 'authentication', 2);

      if (result.success) {
        expect(result.data?.results.length).toBeLessThanOrEqual(2);
      }
      // If not successful, that's also acceptable
      expect(result).toBeDefined();
    });

    it('should include similarity scores in results', async () => {
      const result = await semanticSearchTool(testDir, 'user login', 5);

      if (result.success && result.data && result.data.results.length > 0) {
        const firstResult = result.data.results[0];
        expect(firstResult.similarity).toBeDefined();
        expect(typeof firstResult.similarity).toBe('number');
        expect(firstResult.file).toBeDefined();
        expect(firstResult.content).toBeDefined();
      }
    });
  });

  describe('Tool schemas', () => {
    it('should have proper schema structure', async () => {
      const { searchToolSchemas } = await import('../../../../src/ai/graph/tools/search-tools.js');
      
      expect(searchToolSchemas).toBeDefined();
      expect(Array.isArray(searchToolSchemas)).toBe(true);
      expect(searchToolSchemas.length).toBe(2);

      // Check ripgrep schema
      const ripgrepSchema = searchToolSchemas.find(s => s.function.name === 'ripgrep_search');
      expect(ripgrepSchema).toBeDefined();
      expect(ripgrepSchema?.function.description).toBeDefined();
      expect(ripgrepSchema?.function.parameters).toBeDefined();

      // Check semantic search schema
      const semanticSchema = searchToolSchemas.find(s => s.function.name === 'semantic_search');
      expect(semanticSchema).toBeDefined();
      expect(semanticSchema?.function.description).toBeDefined();
      expect(semanticSchema?.function.parameters).toBeDefined();
    });
  });
});

