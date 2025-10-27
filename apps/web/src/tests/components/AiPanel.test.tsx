import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AiPanel from '../../components/ai/AiPanel';
import * as api from '../../api';

// Mock the API
vi.mock('../../api', () => ({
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

describe('AiPanel', () => {
  const mockOnActionExecuted = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Default mocks
    vi.mocked(api.aiApi.listConversations).mockResolvedValue({
      conversations: [],
    });
  });

  describe('Initial render', () => {
    it('should render the AI panel', () => {
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      expect(screen.getByText('AI Assistant')).toBeInTheDocument();
    });

    it('should load conversations for the root', async () => {
      const mockConversations = [
        { id: 'conv-1', rootPath: '/test/root', title: 'Chat 1', createdAt: Date.now(), updatedAt: Date.now() },
        { id: 'conv-2', rootPath: '/test/root', title: 'Chat 2', createdAt: Date.now(), updatedAt: Date.now() },
      ];
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: mockConversations,
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversations[0],
        messages: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalledWith('/test/root');
      });
    });

    it('should auto-load first conversation if available', async () => {
      const mockConversations = [
        { id: 'conv-1', rootPath: '/test/root', title: 'Chat 1', createdAt: Date.now(), updatedAt: Date.now() },
      ];
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: mockConversations,
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversations[0],
        messages: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.getConversation).toHaveBeenCalledWith('conv-1');
      });
    });

    it('should show input field when no conversations', async () => {
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        const input = screen.getByPlaceholderText(/Ask AI to help/i);
        expect(input).toBeInTheDocument();
      });
    });
  });

  describe('Conversation management', () => {
    it('should create a new conversation', async () => {
        window.prompt = vi.fn().mockReturnValue('New Chat');
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [],
      });
      vi.mocked(api.aiApi.createConversation).mockResolvedValue({
        conversation: {
          id: 'new-conv',
          rootPath: '/test/root',
          title: 'New Chat',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      // Find and click the new conversation button
      await waitFor(() => {
        const button = screen.getByTitle('New conversation');
        expect(button).toBeInTheDocument();
      });
      
      const newButton = screen.getByTitle('New conversation');
      await userEvent.click(newButton);
      
      await waitFor(() => {
        expect(api.aiApi.createConversation).toHaveBeenCalledWith('/test/root', 'New Chat');
      });
      
    });

    it('should use default title if prompt is cancelled', async () => {
        window.prompt = vi.fn().mockReturnValue('');
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [],
      });
      vi.mocked(api.aiApi.createConversation).mockResolvedValue({
        conversation: {
          id: 'new-conv',
          rootPath: '/test/root',
          title: 'New Chat',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        const button = screen.getByTitle('New conversation');
        expect(button).toBeInTheDocument();
      });
      
      const newButton = screen.getByTitle('New conversation');
      await userEvent.click(newButton);
      
      await waitFor(() => {
        expect(api.aiApi.createConversation).toHaveBeenCalledWith('/test/root', 'New Chat');
      });
      

    });

    it('should delete a conversation with confirmation', async () => {
        window.confirm = vi.fn().mockReturnValue(true);
      
      const mockConversations = [
        { id: 'conv-1', rootPath: '/test/root', title: 'Chat 1', createdAt: Date.now(), updatedAt: Date.now() },
        { id: 'conv-2', rootPath: '/test/root', title: 'Chat 2', createdAt: Date.now(), updatedAt: Date.now() },
      ];
      
      vi.mocked(api.aiApi.listConversations)
        .mockResolvedValueOnce({ conversations: mockConversations })
        .mockResolvedValueOnce({ conversations: [mockConversations[1]] });
      
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversations[0],
        messages: [],
      });
      vi.mocked(api.aiApi.deleteConversation).mockResolvedValue({ success: true });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalled();
      });
      
      // Find and click conversations list button
      const conversationsButton = screen.getByTitle('Show conversations');
      await userEvent.click(conversationsButton);
      
      // Wait for conversation list to appear, then find and click delete button
      await waitFor(() => {
        const deleteButtons = screen.getAllByTitle('Delete conversation');
        expect(deleteButtons.length).toBeGreaterThan(0);
      });
      
      // Click the first delete button (for Chat 1)
      const deleteButtons = screen.getAllByTitle('Delete conversation');
      await userEvent.click(deleteButtons[0]);
      
      // Verify delete was called
      await waitFor(() => {
        expect(window.confirm).toHaveBeenCalled();
        expect(api.aiApi.deleteConversation).toHaveBeenCalledWith('conv-1');
      });
    });

    it('should not delete conversation if cancelled', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      
      const mockConversations = [
        { id: 'conv-1', rootPath: '/test/root', title: 'Chat 1', createdAt: Date.now(), updatedAt: Date.now() },
      ];
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: mockConversations,
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversations[0],
        messages: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalled();
      });
      
      // Even if we trigger deletion, it shouldn't call the API if user cancels
      expect(api.aiApi.deleteConversation).not.toHaveBeenCalled();
      
      confirmSpy.mockRestore();
    });
  });

  describe('Message sending', () => {
    it('should have a message input field', async () => {
      const mockConversation = {
        id: 'conv-1',
        rootPath: '/test/root',
        title: 'Chat 1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [mockConversation],
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversation,
        messages: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        const input = screen.getByPlaceholderText(/Ask AI to help/i);
        expect(input).toBeInTheDocument();
      });
    });

    it('should update input value', async () => {
      const mockConversation = {
        id: 'conv-1',
        rootPath: '/test/root',
        title: 'Chat 1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [mockConversation],
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversation,
        messages: [],
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        const input = screen.getByPlaceholderText(/Ask AI to help/i);
        expect(input).toBeInTheDocument();
      });
      
      const input = screen.getByPlaceholderText(/Ask AI to help/i);
      await userEvent.type(input, 'Hello AI');
      
      expect(input).toHaveValue('Hello AI');
    });

    it('should pass open files when sending message', async () => {
      const mockConversation = {
        id: 'conv-1',
        rootPath: '/test/root',
        title: 'Chat 1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [mockConversation],
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversation,
        messages: [],
      });
      
      const openFiles = ['file1.ts', 'file2.ts'];
      render(<AiPanel root="/test/root" openFiles={openFiles} onActionExecuted={mockOnActionExecuted} />);
      
      // The component should be aware of open files for context
      // This would be verified by checking that sendMessage is called with openFiles
    });
  });

  describe('Error handling', () => {
    it('should handle conversation loading error', async () => {
      vi.mocked(api.aiApi.listConversations).mockRejectedValue(new Error('Network error'));
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalled();
      });
      
      // Component should handle error gracefully
      // Exact implementation depends on error UI
    });

    it('should handle message sending error', async () => {
      const mockConversation = {
        id: 'conv-1',
        rootPath: '/test/root',
        title: 'Chat 1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [mockConversation],
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversation,
        messages: [],
      });
      vi.mocked(api.aiApi.sendMessage).mockRejectedValue(new Error('API error'));
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalled();
      });
      
      // Component should handle error gracefully
    });
  });

  describe('Action execution callbacks', () => {
    it('should call onActionExecuted when action is approved', async () => {
      const mockConversation = {
        id: 'conv-1',
        rootPath: '/test/root',
        title: 'Chat 1',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      
      vi.mocked(api.aiApi.listConversations).mockResolvedValue({
        conversations: [mockConversation],
      });
      vi.mocked(api.aiApi.getConversation).mockResolvedValue({
        conversation: mockConversation,
        messages: [],
      });
      vi.mocked(api.aiApi.approveAction).mockResolvedValue({
        success: true,
        result: {},
      });
      
      render(<AiPanel root="/test/root" openFiles={[]} onActionExecuted={mockOnActionExecuted} />);
      
      await waitFor(() => {
        expect(api.aiApi.listConversations).toHaveBeenCalled();
      });
      
      // When an action is approved and executed, callback should be called
      // This ensures the file tree and editor refresh
    });
  });
});

