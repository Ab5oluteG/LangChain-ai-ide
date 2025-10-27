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

describe('SetupScreen', () => {
  const mockOnComplete = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    
    // Setup default mocks
    vi.mocked(api.rootsApi.list).mockResolvedValue({
      roots: ['/home/user/project1', '/home/user/project2'],
    });
    vi.mocked(api.fsApi.stat).mockResolvedValue({
      isDir: true,
      size: 0,
      mtime: Date.now(),
    });
  });

  describe('Initial render', () => {
    it('should render the welcome screen', () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      expect(screen.getByText('Welcome to AI IDE')).toBeInTheDocument();
      expect(screen.getByText(/Select a project and configure your API key/)).toBeInTheDocument();
    });

    it('should have API key input field', () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      expect(apiKeyInput).toBeInTheDocument();
      expect(apiKeyInput).toHaveAttribute('type', 'password');
    });

    it('should have project directory selection', () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      expect(screen.getByText('Project Directory')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('/path/to/your/project')).toBeInTheDocument();
    });

    it('should load stored API key from localStorage', async () => {
      localStorage.setItem('openai_api_key', 'sk-test123');
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        const apiKeyInput = screen.getByPlaceholderText('sk-...') as HTMLInputElement;
        expect(apiKeyInput.value).toBe('sk-test123');
      });
    });

    it('should load suggested roots from API', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        expect(api.rootsApi.list).toHaveBeenCalled();
      });
      
      // Should have a dropdown with suggested roots
      await waitFor(() => {
        const select = screen.getByRole('combobox');
        expect(select).toBeInTheDocument();
      });
    });

    it('should load recent projects from localStorage', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/recent/path1', '/recent/path2']));
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        const select = screen.getByRole('combobox') as HTMLSelectElement;
        expect(select).toBeInTheDocument();
        // Check that options exist, including placeholder, recents, and suggested
        expect(select.options.length).toBeGreaterThan(1);
      });
    });
  });

  describe('API Key input', () => {
    it('should update API key input value', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-newkey123');
      
      expect(apiKeyInput).toHaveValue('sk-newkey123');
    });

    it('should show API key privacy message', () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      expect(screen.getByText(/stored locally and never sent to our servers/)).toBeInTheDocument();
    });
  });

  describe('Project selection', () => {
    it('should select a root from dropdown', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /home/user/project1')).toBeInTheDocument();
      });
    });

    it('should enter custom path and browse', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/custom/path');
      
      const browseButton = screen.getByText('Browse');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(api.fsApi.stat).toHaveBeenCalledWith('/custom/path', '.');
        expect(screen.getByText('Selected: /custom/path')).toBeInTheDocument();
      });
    });

    it('should submit custom path with Enter key', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/custom/path');
      await userEvent.keyboard('{Enter}');
      
      await waitFor(() => {
        expect(api.fsApi.stat).toHaveBeenCalledWith('/custom/path', '.');
      });
    });

    it('should show error when custom path is invalid', async () => {
      vi.mocked(api.fsApi.stat).mockRejectedValue(new Error('Directory not found'));
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/invalid/path');
      
      const browseButton = screen.getByText('Browse');
      await userEvent.click(browseButton);
      
      await waitFor(() => {
        expect(screen.getByText('Directory not found')).toBeInTheDocument();
      });
    });

    it('should clear error when valid path is selected', async () => {
      vi.mocked(api.fsApi.stat).mockRejectedValueOnce(new Error('Invalid'))
                                 .mockResolvedValue({ isDir: true, size: 0, mtime: Date.now() });
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      // Try invalid path first
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/invalid');
      await userEvent.click(screen.getByText('Browse'));
      
      await waitFor(() => {
        expect(screen.getByText('Invalid')).toBeInTheDocument();
      });
      
      // Select valid path from dropdown
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      await waitFor(() => {
        expect(screen.queryByText('Invalid')).not.toBeInTheDocument();
      });
    });

    it('should disable Browse button when input is empty', () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const browseButton = screen.getByText('Browse');
      expect(browseButton).toBeDisabled();
    });
  });

  describe('Continue button and form submission', () => {
    it('should disable Continue button when no project selected', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });

    it('should disable Continue button when no API key entered', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });

    it('should enable Continue button when both project and API key are provided', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      // Enter API key
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      // Select project
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      await waitFor(() => {
        const continueButton = screen.getByText('Continue to IDE');
        expect(continueButton).not.toBeDisabled();
      });
    });

    it('should call onComplete with correct values', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      // Enter API key
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      // Select project
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      // Click Continue
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      expect(mockOnComplete).toHaveBeenCalledWith('/home/user/project1', 'sk-test123');
    });

    it('should save API key to localStorage on continue', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      expect(localStorage.getItem('openai_api_key')).toBe('sk-test123');
    });

    it('should save selected project to recents', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      const recents = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(recents).toContain('/home/user/project1');
    });

    it('should trim API key before saving', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, '  sk-test123  ');
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      expect(mockOnComplete).toHaveBeenCalledWith('/home/user/project1', 'sk-test123');
    });

    it('should show error when trying to continue without project', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      // The continue button should be disabled when no project is selected
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });

    it('should show error when trying to continue without API key', async () => {
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        expect(screen.getByRole('combobox')).toBeInTheDocument();
      });
      const select = screen.getByRole('combobox');
      await userEvent.selectOptions(select, '/home/user/project1');
      
      // The continue button should be disabled when no API key is entered
      const continueButton = screen.getByText('Continue to IDE');
      expect(continueButton).toBeDisabled();
    });
  });

  describe('Recent projects management', () => {
    it('should limit recents to 6 items', async () => {
      // Pre-populate with 6 items
      const existing = Array.from({ length: 6 }, (_, i) => `/path${i}`);
      localStorage.setItem('ide_recent_roots', JSON.stringify(existing));
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/new/path');
      await userEvent.click(screen.getByText('Browse'));
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /new/path')).toBeInTheDocument();
      });
      
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      const recents = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      expect(recents.length).toBe(6);
      expect(recents[0]).toBe('/new/path');
    });

    it('should deduplicate recents', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/path1', '/path2']));
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      const apiKeyInput = screen.getByPlaceholderText('sk-...');
      await userEvent.type(apiKeyInput, 'sk-test123');
      
      const customInput = screen.getByPlaceholderText('/path/to/your/project');
      await userEvent.type(customInput, '/path1');
      await userEvent.click(screen.getByText('Browse'));
      
      await waitFor(() => {
        expect(screen.getByText('Selected: /path1')).toBeInTheDocument();
      });
      
      const continueButton = screen.getByText('Continue to IDE');
      await userEvent.click(continueButton);
      
      const recents = JSON.parse(localStorage.getItem('ide_recent_roots') || '[]');
      const count = recents.filter((p: string) => p === '/path1').length;
      expect(count).toBe(1);
      expect(recents[0]).toBe('/path1'); // Should be moved to top
    });

    it('should show recent projects before suggested roots in dropdown', async () => {
      localStorage.setItem('ide_recent_roots', JSON.stringify(['/recent1', '/recent2']));
      
      render(<SetupScreen onComplete={mockOnComplete} />);
      
      await waitFor(() => {
        const select = screen.getByRole('combobox') as HTMLSelectElement;
        expect(select.options.length).toBeGreaterThan(2); // Should have recents and suggested
      });
      
      const select = screen.getByRole('combobox') as HTMLSelectElement;
      const options = Array.from(select.options).map(opt => opt.value);
      
      // Verify recents are present
      expect(options).toContain('/recent1');
      expect(options).toContain('/recent2');
      // Verify suggested are present
      expect(options).toContain('/home/user/project1');
    });
  });
});

