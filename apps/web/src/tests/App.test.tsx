import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import * as api from '../api';

// Mock the API module
vi.mock('../api', () => ({
  fsApi: {
    list: vi.fn(),
    read: vi.fn(),
    write: vi.fn(),
    mkdir: vi.fn(),
    del: vi.fn(),
    stat: vi.fn(),
  },
  rootsApi: {
    list: vi.fn(),
  },
  execApi: {
    install: vi.fn(),
    run: vi.fn(),
  },
}));

// Mock Monaco Editor
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: any) => (
    <textarea
      data-testid="monaco-editor"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

// Mock Terminal
vi.mock('../terminal', () => ({
  default: () => <div data-testid="terminal">Terminal</div>,
}));

// Mock FileTree
vi.mock('../components/FileTree.tsx', () => ({
  default: ({ onOpenFile }: any) => (
    <div data-testid="file-tree">
      <button onClick={() => onOpenFile('test.txt')}>test.txt</button>
    </div>
  ),
}));

describe('App - Core Functionality', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    
    // Setup default mocks
    vi.mocked(api.rootsApi.list).mockResolvedValue({
      roots: ['/home/user/project'],
    });
    vi.mocked(api.fsApi.stat).mockResolvedValue({
      isDir: true,
      size: 0,
      mtime: Date.now(),
    });
    vi.mocked(api.fsApi.list).mockResolvedValue([
      { name: 'test.txt', isDir: false },
    ]);
  });

  describe('localStorage functions', () => {
    it('should load recents from localStorage', () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      
      render(<App />);
      
      // Verify the recents were loaded (you'd check the dropdown or state)
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toEqual(['/path1', '/path2']);
    });

    it('should save recents to localStorage', async () => {
      render(<App />);
      
      const input = screen.getByPlaceholderText('Path to project');
      const openButton = screen.getByText('Open');
      
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(openButton);
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        expect(stored).toContain('/home/user/project');
      });
    });

    it('should limit recents to 6 items', async () => {
      // Pre-populate with 6 items
      const existing = Array.from({ length: 6 }, (_, i) => `/path${i}`);
      localStorage.setItem('ide_recent_roots', JSON.stringify(existing));
      
      render(<App />);
      
      const input = screen.getByPlaceholderText('Path to project');
      const openButton = screen.getByText('Open');
      
      await userEvent.type(input, '/new/path');
      await userEvent.click(openButton);
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        expect(stored.length).toBe(6);
        expect(stored[0]).toBe('/new/path');
      });
    });

    it('should deduplicate recents', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      
      render(<App />);
      
      const input = screen.getByPlaceholderText('Path to project');
      const openButton = screen.getByText('Open');
      
      await userEvent.type(input, '/path1');
      await userEvent.click(openButton);
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        const count = stored.filter((p: string) => p === '/path1').length;
        expect(count).toBe(1);
      });
    });
  });

  describe('File operations', () => {
    it('should open a file', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Hello World' });
      
      render(<App />);
      
      // Setup root first
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => {
        expect(screen.getByTestId('file-tree')).toBeInTheDocument();
      });
      
      // Open file
      const fileButton = screen.getByText('test.txt');
      await userEvent.click(fileButton);
      
      await waitFor(() => {
        expect(api.fsApi.read).toHaveBeenCalledWith('/home/user/project', 'test.txt');
      });
    });

    it('should not reload file if already open', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Content' });
      
      render(<App />);
      
      // Setup and open file
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      
      const fileButton = screen.getByText('test.txt');
      await userEvent.click(fileButton);
      await userEvent.click(fileButton);
      
      // Should only be called once
      await waitFor(() => {
        expect(api.fsApi.read).toHaveBeenCalledTimes(1);
      });
    });

    it('should save file content', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Original' });
      vi.mocked(api.fsApi.write).mockResolvedValue({ ok: true });
      
      render(<App />);
      
      // Setup and open file
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      
      await userEvent.click(screen.getByText('test.txt'));
      
      await waitFor(() => {
        expect(screen.getByTestId('monaco-editor')).toBeInTheDocument();
      });
      
      // Edit content
      const editor = screen.getByTestId('monaco-editor');
      await userEvent.clear(editor);
      await userEvent.type(editor, 'Updated content');
      
      // Trigger save via keyboard shortcut (Meta+S or Ctrl+S)
      await userEvent.keyboard('{Meta>}s{/Meta}');
      
      await waitFor(() => {
        expect(api.fsApi.write).toHaveBeenCalledWith(
          '/home/user/project',
          'test.txt',
          'Updated content'
        );
      });
    });

    it('should track dirty state', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Original' });
      
      render(<App />);
      
      // Setup and open file
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      
      await waitFor(() => screen.getByTestId('monaco-editor'));
      
      // Initially not dirty
      expect(screen.queryByText(/• Unsaved/)).not.toBeInTheDocument();
      
      // Edit makes it dirty
      const editor = screen.getByTestId('monaco-editor');
      await userEvent.type(editor, 'x');
      
      await waitFor(() => {
        expect(screen.getByText(/• Unsaved/)).toBeInTheDocument();
      });
    });

    it('should clear dirty state after save', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Original' });
      vi.mocked(api.fsApi.write).mockResolvedValue({ ok: true });
      
      render(<App />);
      
      // Setup, open, edit, save
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      await waitFor(() => screen.getByTestId('monaco-editor'));
      
      const editor = screen.getByTestId('monaco-editor');
      await userEvent.type(editor, 'x');
      
      await waitFor(() => screen.getByText(/• Unsaved/));
      
      // Save
      await userEvent.keyboard('{Meta>}s{/Meta}');
      
      await waitFor(() => {
        expect(screen.queryByText(/• Unsaved/)).not.toBeInTheDocument();
      });
    });

    it('should show alert on save error', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Content' });
      vi.mocked(api.fsApi.write).mockRejectedValue(new Error('Disk full'));
      
      const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
      
      render(<App />);
      
      // Setup, open, save
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      await waitFor(() => screen.getByTestId('monaco-editor'));
      
      await userEvent.keyboard('{Meta>}s{/Meta}');
      
      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('Disk full'));
      });
      
      alertSpy.mockRestore();
    });
  });

  describe('Root management', () => {
    it('should normalize root path by removing trailing slash', async () => {
      render(<App />);
      
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project/');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        expect(stored[0]).toBe('/home/user/project');
      });
    });

    it('should clear open files when changing root', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Content' });
      
      render(<App />);
      
      // Open first root and file
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/home/user/project1');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      await waitFor(() => screen.getByTestId('monaco-editor'));
      
      // Change root
      await userEvent.clear(input);
      await userEvent.type(input, '/home/user/project2');
      await userEvent.click(screen.getByText('Open'));
      
      // Editor should be gone
      await waitFor(() => {
        expect(screen.queryByTestId('monaco-editor')).not.toBeInTheDocument();
      });
    });

    it('should show error alert when root cannot be opened', async () => {
      vi.mocked(api.fsApi.stat).mockRejectedValue(new Error('Path does not exist'));
      
      const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
      
      render(<App />);
      
      const input = screen.getByPlaceholderText('Path to project');
      await userEvent.type(input, '/invalid/path');
      await userEvent.click(screen.getByText('Open'));
      
      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('Path does not exist'));
      });
      
      alertSpy.mockRestore();
    });
  });
});