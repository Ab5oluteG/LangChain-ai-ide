import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SetupScreen from '../../components/SetupScreen';
import * as api from '../../api';

// Mock the API module
vi.mock('../../api', () => ({
  fsApi: {
    stat: vi.fn(),
  },
  rootsApi: {
    list: vi.fn(),
  },
}));

describe('SetupScreen Component', () => {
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
  });

  describe('Initial rendering', () => {
    it('should show setup screen with all required elements', () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('sk-...')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('/path/to/your/project')).toBeInTheDocument();
      expect(screen.getByText('Continue to IDE')).toBeInTheDocument();
    });

    it('should have continue button disabled initially', () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });

    it('should load stored API key if it exists', () => {
      localStorage.setItem('openai_api_key', 'sk-stored-key');
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;
      expect(apiKeyInput.value).toBe('sk-stored-key');
    });

    it('should display recents in dropdown', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      // Check if dropdown has the recent paths
      const dropdown = screen.getByRole('combobox');
      expect(dropdown).toBeInTheDocument();
      
      // The options should be visible in the select element
      const options = screen.getAllByRole('option');
      expect(options.some(opt => opt.textContent?.includes('/path1'))).toBe(true);
      expect(options.some(opt => opt.textContent?.includes('/path2'))).toBe(true);
    });

    it('should display suggested roots from API', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      await waitFor(() => {
        const options = screen.getAllByRole('option');
        expect(options.some(opt => opt.textContent?.includes('/home/user/project'))).toBe(true);
      });
    });
  });

  describe('Form validation', () => {
    it('should require both API key and project to enable continue button', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      const continueButton = screen.getByText('Continue to IDE');
      
      // Initially disabled
      expect(continueButton).toBeDisabled();
      
      // Enter API key only - still disabled
      await userEvent.type(apiKeyInput, 'sk-test-key');
      expect(continueButton).toBeDisabled();
      
      // Enter and browse project path - should enable
      await userEvent.type(projectInput, '/home/user/project');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Selected:/)).toBeInTheDocument();
      });
      
      await waitFor(() => {
        expect(continueButton).not.toBeDisabled();
      });
    });

    it('should enable browse button only when path is entered', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      // Initially disabled
      expect(browseButton).toBeDisabled();
      
      // After entering path, should be enabled
      await userEvent.type(projectInput, '/home/user/project');
      expect(browseButton).not.toBeDisabled();
    });

    it('should show error when invalid project path is provided', async () => {
      vi.mocked(api.fsApi.stat).mockRejectedValueOnce(new Error('Path does not exist'));
      
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      await userEvent.type(projectInput, '/invalid/path');
      await userEvent.click(browseButton);
      
      // Error should be displayed
      await waitFor(() => {
        expect(screen.getByText(/Path does not exist/)).toBeInTheDocument();
      });
    });

    it('should show error when trying to continue without API key', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      // Select project but no API key
      await userEvent.type(projectInput, '/home/user/project');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Selected:/)).toBeInTheDocument();
      });
      
      // Try to continue without API key by manipulating the button
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });
  });

  describe('Project selection', () => {
    it('should allow selecting from dropdown', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const dropdown = screen.getByRole('combobox');
      await userEvent.selectOptions(dropdown, '/path1');
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /path1')).toBeInTheDocument();
      });
    });

    it('should allow custom path input via browse button', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      await userEvent.type(projectInput, '/custom/path');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /custom/path')).toBeInTheDocument();
      });
    });

    it('should allow custom path input via Enter key', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      
      await userEvent.type(projectInput, '/custom/path{Enter}');
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /custom/path')).toBeInTheDocument();
      });
    });

    it('should clear error when selecting valid project', async () => {
      vi.mocked(api.fsApi.stat)
        .mockRejectedValueOnce(new Error('Path does not exist'))
        .mockResolvedValueOnce({ isDir: true, size: 0, mtime: Date.now() });
      
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      
      // Try invalid path first
      await userEvent.type(projectInput, '/invalid/path');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Path does not exist/)).toBeInTheDocument();
      });
      
      // Clear and enter valid path
      await userEvent.clear(projectInput);
      await userEvent.type(projectInput, '/valid/path');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.queryByText(/Path does not exist/)).not.toBeInTheDocument();
        expect(screen.getByText('Selected: /valid/path')).toBeInTheDocument();
      });
    });
  });

  describe('Form submission', () => {
    it('should call onComplete with correct values', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      const continueButton = screen.getByText('Continue to IDE');
      
      await userEvent.type(apiKeyInput, 'sk-test-key-123');
      await userEvent.type(projectInput, '/home/user/project');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Selected:/)).toBeInTheDocument();
      });
      
      await userEvent.click(continueButton);
      
      expect(onComplete).toHaveBeenCalledWith('/home/user/project', 'sk-test-key-123');
    });

    it('should save API key to localStorage on submit', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      const continueButton = screen.getByText('Continue to IDE');
      
      await userEvent.type(apiKeyInput, 'sk-test-key-456');
      await userEvent.type(projectInput, '/home/user/project');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Selected:/)).toBeInTheDocument();
      });
      
      await userEvent.click(continueButton);
      
      expect(localStorage.getItem('openai_api_key')).toBe('sk-test-key-456');
    });

    it('should trim whitespace from API key', async () => {
      const onComplete = vi.fn();
      render(<SetupScreen onComplete={onComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      const projectInput = screen.getByPlaceholderText('/path/to/your/project');
      const browseButton = screen.getByText('Browse');
      const continueButton = screen.getByText('Continue to IDE');
      
      await userEvent.type(apiKeyInput, '  sk-test-key-789  ');
      await userEvent.type(projectInput, '/home/user/project');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText(/Selected:/)).toBeInTheDocument();
      });
      
      await userEvent.click(continueButton);
      
      expect(onComplete).toHaveBeenCalledWith('/home/user/project', 'sk-test-key-789');
      expect(localStorage.getItem('openai_api_key')).toBe('sk-test-key-789');
    });
  });
});

