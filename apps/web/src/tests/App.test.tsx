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
  aiApi: {
    createConversation: vi.fn(),
    deleteConversation: vi.fn(),
    getConversation: vi.fn(),
    listConversations: vi.fn(),
    sendMessage: vi.fn(),
    getPendingActions: vi.fn(),
    approveAction: vi.fn(),
    rejectAction: vi.fn(),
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

  // Helper function to complete setup and get to main IDE
  const completeSetup = async (projectPath = '/home/user/project') => {
    const apiKeyInput = screen.getByPlaceholderText('sk-...');
    const projectInput = screen.getByPlaceholderText('/path/to/your/project');
    const browseButton = screen.getByText('Browse');
    
    // Enter API key
    await userEvent.type(apiKeyInput, 'sk-test-key-123');
    
    // Enter project path
    await userEvent.type(projectInput, projectPath);
    await userEvent.click(browseButton);
    
    // Wait for path validation
    await waitFor(() => {
      expect(screen.getByText(/Selected:/)).toBeInTheDocument();
    });
    
    // Click continue
    const continueButton = screen.getByText('Continue to IDE');
    await userEvent.click(continueButton);
    
    // Wait for IDE to load
    await waitFor(() => {
      expect(screen.getByTestId('file-tree')).toBeInTheDocument();
    });
  };

  describe('Setup flow integration', () => {
    it('should show setup screen on initial load', () => {
      render(<App />);
      
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('sk-...')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('/path/to/your/project')).toBeInTheDocument();
    });

    it('should transition from setup to IDE after completing setup', async () => {
      render(<App />);
      
      // Should start with setup screen
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
      
      // Complete setup
      await completeSetup('/home/user/project');
      
      // Should now show IDE interface
      expect(screen.queryByText('Welcome to AI IDE')).not.toBeInTheDocument();
      expect(screen.getByTestId('file-tree')).toBeInTheDocument();
      expect(screen.getByTestId('terminal')).toBeInTheDocument();
    });

    it('should save API key to localStorage during setup', async () => {
      render(<App />);
      
      await completeSetup('/home/user/project');
      
      expect(localStorage.getItem('openai_api_key')).toBe('sk-test-key-123');
    });
  });

  describe('localStorage functions', () => {
    it('should save recents to localStorage after completing setup', async () => {
      render(<App />);
      
      await completeSetup('/home/user/project');
      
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
      
      await completeSetup('/new/path');
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        expect(stored.length).toBe(6);
        expect(stored[0]).toBe('/new/path');
      });
    });

    it('should deduplicate recents', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      
      render(<App />);
      
      await completeSetup('/path1');
      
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
      await completeSetup('/home/user/project');
      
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
      await completeSetup('/home/user/project');
      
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
      await completeSetup('/home/user/project');
      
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
      await completeSetup('/home/user/project');
      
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
      await completeSetup('/home/user/project');
      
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
      await completeSetup('/home/user/project');
      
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
      
      await completeSetup('/home/user/project/');
      
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
        expect(stored[0]).toBe('/home/user/project');
      });
    });

    it('should show error when invalid root path is provided', async () => {
      vi.mocked(api.fsApi.stat).mockRejectedValueOnce(new Error('Path does not exist'));
      
      render(<App />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      await userEvent.type(apiKeyInput, 'sk-test-key');
      await userEvent.type(projectInput, '/invalid/path');
      await userEvent.click(browseButton);
      
      // Error should be displayed
      await waitFor(() => {
        expect(screen.getByText(/Path does not exist/)).toBeInTheDocument();
      });
    });
  });
});