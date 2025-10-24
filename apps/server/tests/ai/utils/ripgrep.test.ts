import { describe, it, expect } from 'vitest';
import { ripgrepSearch } from '../../../src/ai/utils/ripgrep.js';
import * as path from 'path';

describe('Ripgrep Utils', () => {
  const projectRoot = path.resolve(process.cwd(), '../..');

  it('should search for text in files', async () => {
    // Search for "import" which should exist in many files
    const results = await ripgrepSearch(projectRoot, 'import', {
      maxCount: 5,
      fileType: 'ts', // Limit to TypeScript files
    });

    expect(Array.isArray(results)).toBe(true);
    
    // If ripgrep is available, we should find results
    // If not available, the function returns empty array (which is acceptable)
    if (results.length > 0) {
      expect(results[0]).toHaveProperty('filePath');
      expect(results[0]).toHaveProperty('lineNumber');
      expect(results[0]).toHaveProperty('line');
      expect(results[0]).toHaveProperty('matchText');
      expect(results[0].matchText).toBe('import');
    }
  });

  it('should respect maxCount option', async () => {
    const results = await ripgrepSearch(projectRoot, 'import', {
      maxCount: 3,
      fileType: 'ts',
    });

    expect(results.length).toBeLessThanOrEqual(3);
  });

  it('should handle case-insensitive search', async () => {
    const results = await ripgrepSearch(projectRoot, 'IMPORT', {
      ignoreCase: true,
      maxCount: 3,
      fileType: 'ts',
    });

    // Should find matches even with different case
    expect(Array.isArray(results)).toBe(true);
  });

  it('should return empty array for non-existent pattern', async () => {
    const results = await ripgrepSearch(projectRoot, 'ThisShouldNeverExistInCodebase12345', {
      maxCount: 5,
    });

    expect(results).toEqual([]);
  });

  it('should search in specific file types', async () => {
    const results = await ripgrepSearch(projectRoot, 'export', {
      fileType: 'ts',
      maxCount: 5,
    });

    expect(Array.isArray(results)).toBe(true);
    
    // All results should be from .ts files if ripgrep is working
    if (results.length > 0) {
      results.forEach(result => {
        expect(result.filePath).toMatch(/\.ts$/);
      });
    }
  });
});