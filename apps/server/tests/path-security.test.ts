import { describe, it, expect } from 'vitest';
import * as path from 'path';
import { isUnder, resolveSafe } from '../src/routes.js';
// Copy the functions from index.ts for testing
// function isUnder(base: string, target: string) {
//   const rel = path.relative(base, target);
//   return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
// }

// function resolveSafe(rootAbs: string, maybeRelOrAbs: string) {
//   const root = path.resolve(rootAbs);
//   const abs = path.resolve(root, maybeRelOrAbs || '.');
  
//   if (!(abs === root || isUnder(root, abs))) {
//     throw Object.assign(new Error('Path escapes root'), { statusCode: 400 });
//   }
  
//   return { root, abs };
// }

describe('Path Security Functions', () => {
  describe('isUnder', () => {
    it('should return true when target is directly under base', () => {
      const base = '/home/user';
      const target = '/home/user/project';
      expect(isUnder(base, target)).toBe(true);
    });

    it('should return true when target is nested under base', () => {
      const base = '/home/user';
      const target = '/home/user/project/src/file.ts';
      expect(isUnder(base, target)).toBe(true);
    });

    it('should return false when target escapes base with ..', () => {
      const base = '/home/user/project';
      const target = '/home/user';
      expect(isUnder(base, target)).toBe(false);
    });

    it('should return false when target is completely outside base', () => {
      const base = '/home/user';
      const target = '/etc/passwd';
      expect(isUnder(base, target)).toBe(false);
    });

    it('should return false when target equals base', () => {
      const base = '/home/user';
      const target = '/home/user';
      expect(isUnder(base, target)).toBe(false);
    });

    it('should handle paths with trailing slashes', () => {
      const base = '/home/user/';
      const target = '/home/user/project/';
      expect(isUnder(base, target)).toBe(true);
    });

    it('should return false for absolute paths that are not under base', () => {
      const base = '/home/user';
      const target = '/root';
      expect(isUnder(base, target)).toBe(false);
    });
  });

  describe('resolveSafe', () => {
    it('should resolve valid relative path within root', () => {
      const root = '/home/user/project';
      const relativePath = 'src/index.ts';
      
      const result = resolveSafe(root, relativePath);
      
      expect(result.root).toBe(root);
      expect(result.abs).toBe(path.join(root, relativePath));
    });

    it('should resolve current directory (.) as root', () => {
      const root = '/home/user/project';
      
      const result = resolveSafe(root, '.');
      
      expect(result.root).toBe(root);
      expect(result.abs).toBe(root);
    });

    it('should resolve empty string as root', () => {
      const root = '/home/user/project';
      
      const result = resolveSafe(root, '');
      
      expect(result.root).toBe(root);
      expect(result.abs).toBe(root);
    });

    it('should throw error when path tries to escape with ..', () => {
      const root = '/home/user/project';
      const escapePath = '../../../etc/passwd';
      
      expect(() => resolveSafe(root, escapePath)).toThrow('Path escapes root');
    });

    it('should throw error with statusCode 400', () => {
      const root = '/home/user/project';
      const escapePath = '../../../etc/passwd';
      
      try {
        resolveSafe(root, escapePath);
        expect.fail('Should have thrown');
      } catch (err: any) {
        expect(err.statusCode).toBe(400);
      }
    });

    it('should throw error when absolute path is outside root', () => {
      const root = '/home/user/project';
      const absolutePath = '/etc/passwd';
      
      expect(() => resolveSafe(root, absolutePath)).toThrow('Path escapes root');
    });

    it('should handle nested valid paths', () => {
      const root = '/home/user/project';
      const nestedPath = 'src/components/Button/index.tsx';
      
      const result = resolveSafe(root, nestedPath);
      
      expect(result.abs).toBe(path.join(root, nestedPath));
    });

    it('should normalize paths with multiple slashes', () => {
      const root = '/home/user/project';
      const weirdPath = 'src//components///index.ts';
      
      const result = resolveSafe(root, weirdPath);
      
      expect(result.abs).toBe(path.normalize(path.join(root, weirdPath)));
    });

    it('should handle ./ in paths', () => {
      const root = '/home/user/project';
      const relativePath = './src/index.ts';
      
      const result = resolveSafe(root, relativePath);
      
      expect(result.abs).toBe(path.join(root, 'src/index.ts'));
    });

    it('should allow paths that go up but stay within root', () => {
      const root = '/home/user/project';
      const relativePath = 'src/../../project/src/index.ts';
      
      const result = resolveSafe(root, relativePath);
      
      expect(result.abs).toBe(path.join(root, 'src/index.ts'));
    });
  });
});