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
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    deleteConversation: vi.fn(),
    sendMessage: vi.fn(),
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

// Mock AiPanel
vi.mock('../components/ai/AiPanel', () => ({
  default: () => <div data-testid="ai-panel">AI Panel</div>,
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
    vi.mocked(api.aiApi.listConversations).mockResolvedValue({
      conversations: [],
    });
  });

  /**
   * Helper function to complete the setup screen and get to the main IDE
   */
  async function completeSetup() {
    // Wait for setup screen to render
    await waitFor(() => {
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
    });

    // Enter API key
    const apiKeyInput = screen.getByPlaceholderText('sk-...');
    await userEvent.type(apiKeyInput, 'sk-test123');

    // Select project
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
    const select = screen.getByRole('combobox');
    await userEvent.selectOptions(select, '/home/user/project');

    // Click Continue
    const continueButton = screen.getByText('Continue to IDE');
    await userEvent.click(continueButton);

    // Wait for main IDE to load
    await waitFor(() => {
      expect(screen.queryByText('Welcome to AI IDE')).not.toBeInTheDocument();
    });
  }

  describe('Initial Setup Flow', () => {
    it('should show setup screen on first load', () => {
      render(<App />);
      
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
      expect(screen.getByText(/Select a project and configure your API key/)).toBeInTheDocument();
    });

    it('should transition to main IDE after setup', async () => {
      render(<App />);
      
      await completeSetup();
      
      // Should show main IDE components
      expect(screen.getByTestId('file-tree')).toBeInTheDocument();
      expect(screen.getByTestId('terminal')).toBeInTheDocument();
      expect(screen.getByTestId('ai-panel')).toBeInTheDocument();
    });

    it('should pass root and API key to main IDE', async () => {
      render(<App />);
      
      await completeSetup();
      
      // Check that root is displayed (appears in multiple places)
      await waitFor(() => {
        const elements = screen.getAllByText('/home/user/project');
        expect(elements.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Recent projects management', () => {
    it('should save selected project to recents after setup', async () => {
      render(<App />);
      
      await completeSetup();
      
      const stored = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(stored).toContain('/home/user/project');
    });
  });

  describe('File operations', () => {
    it('should open a file', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Hello World' });
      
      render(<App />);
      await completeSetup();
      
      // Wait for file tree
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
      await completeSetup();
      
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
      await completeSetup();
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      
      await waitFor(() => {
        expect(screen.getByTestId('monaco-editor')).toBeInTheDocument();
      });
      
      // Edit content
      const editor = screen.getByTestId('monaco-editor');
      await userEvent.clear(editor);
      await userEvent.type(editor, 'Updated content');
      
      // Trigger save via keyboard shortcut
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
      await completeSetup();
      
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
      await completeSetup();
      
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
      await completeSetup();
      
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

  describe('File creation', () => {
    it('should create a new file', async () => {
      vi.mocked(api.fsApi.write).mockResolvedValue({ ok: true });
      
      // Mock window.prompt
      window.prompt = vi.fn().mockReturnValue('newfile.txt');
      
      render(<App />);
      await completeSetup();
      
      await waitFor(() => screen.getByText('📄 New File'));
      
      const newFileButton = screen.getByText('📄 New File');
      await userEvent.click(newFileButton);
      
      await waitFor(() => {
        expect(api.fsApi.write).toHaveBeenCalledWith('/home/user/project', 'newfile.txt', '');
      });
    });

    it('should create a new folder', async () => {
      vi.mocked(api.fsApi.mkdir).mockResolvedValue({ ok: true });
      
      // Mock window.prompt
      window.prompt = vi.fn().mockReturnValue('newfolder');
      
      render(<App />);
      await completeSetup();
      
      await waitFor(() => screen.getByText('📁 New Folder'));
      
      const newFolderButton = screen.getByText('📁 New Folder');
      await userEvent.click(newFolderButton);
      
      await waitFor(() => {
        expect(api.fsApi.mkdir).toHaveBeenCalledWith('/home/user/project', 'newfolder');
      });
    });
  });

  describe('Keyboard shortcuts', () => {
    it('should save file with Cmd+S', async () => {
      vi.mocked(api.fsApi.read).mockResolvedValue({ content: 'Original' });
      vi.mocked(api.fsApi.write).mockResolvedValue({ ok: true });
      
      render(<App />);
      await completeSetup();
      
      await waitFor(() => screen.getByTestId('file-tree'));
      await userEvent.click(screen.getByText('test.txt'));
      await waitFor(() => screen.getByTestId('monaco-editor'));
      
      const editor = screen.getByTestId('monaco-editor');
      await userEvent.type(editor, 'x');
      
      // Save with keyboard shortcut
      await userEvent.keyboard('{Meta>}s{/Meta}');
      
      await waitFor(() => {
        expect(api.fsApi.write).toHaveBeenCalled();
      });
    });
  });
});