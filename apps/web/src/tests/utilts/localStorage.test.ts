import { describe, it, expect, beforeEach } from 'vitest';

// Extract the functions from App.tsx for testing
function loadRecents(): string[] {
  try {
    return JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
  } catch {
    return [];
  }
}

function saveRecents(list: string[]) {
  localStorage.setItem(
    'ide_recent_roots',
    JSON.stringify(Array.from(new Set(list)).slice(0, 6))
  );
}

describe('localStorage utility functions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('loadRecents', () => {
    it('should return empty array when nothing stored', () => {
      const recents = loadRecents();
      expect(recents).toEqual([]);
    });

    it('should load stored recents', () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      
      const recents = loadRecents();
      expect(recents).toEqual(['/path1', '/path2']);
    });

    it('should return empty array on parse error', () => {
      localStorage.setItem('ide_recent_roots', 'invalid json{');
      
      const recents = loadRecents();
      expect(recents).toEqual([]);
    });

    it('should handle empty string', () => {
      localStorage.setItem('ide_recent_roots', '');
      
      const recents = loadRecents();
      expect(recents).toEqual([]);
    });

    it('should handle null value', () => {
      localStorage.removeItem('ide_recent_roots');
      
      const recents = loadRecents();
      expect(recents).toEqual([]);
    });
  });

  describe('saveRecents', () => {
    it('should save recents to localStorage', () => {
      saveRecents(['/path1', '/path2']);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toEqual(['/path1', '/path2']);
    });

    it('should deduplicate paths', () => {
      saveRecents(['/path1', '/path2', '/path1', '/path3']);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toEqual(['/path1', '/path2', '/path3']);
    });

    it('should limit to 6 items', () => {
      const paths = Array.from({ length: 10 }, (_, i) => `/path${i}`);
      saveRecents(paths);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored.length).toBe(6);
      expect(stored).toEqual(['/path0', '/path1', '/path2', '/path3', '/path4', '/path5']);
    });

    it('should preserve order', () => {
      saveRecents(['/path3', '/path1', '/path2']);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toEqual(['/path3', '/path1', '/path2']);
    });

    it('should handle empty array', () => {
      saveRecents([]);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toEqual([]);
    });

    it('should deduplicate and limit simultaneously', () => {
      const paths = ['/a', '/b', '/c', '/d', '/e', '/f', '/g', '/a', '/b'];
      saveRecents(paths);
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored.length).toBe(6);
      // Deduplication happens first, so we get: /a, /b, /c, /d, /e, /f
      expect(stored).toEqual(['/a', '/b', '/c', '/d', '/e', '/f']);
    });
  });

  describe('Integration scenarios', () => {
    it('should handle save and load cycle', () => {
      const original = ['/path1', '/path2', '/path3'];
      saveRecents(original);
      
      const loaded = loadRecents();
      expect(loaded).toEqual(original);
    });

    it('should handle multiple save operations', () => {
      saveRecents(['/path1']);
      saveRecents(['/path2', '/path1']);
      saveRecents(['/path3', '/path2', '/path1']);
      
      const loaded = loadRecents();
      expect(loaded).toEqual(['/path3', '/path2', '/path1']);
    });

    it('should maintain most recent at front pattern', () => {
      // Simulate user opening projects
      saveRecents(['/project1']);
      saveRecents(['/project2', '/project1']);
      saveRecents(['/project1', '/project2']); // Opens project1 again
      
      const loaded = loadRecents();
      expect(loaded[0]).toBe('/project1'); // Most recent first
    });
  });
});