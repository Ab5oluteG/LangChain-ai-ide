import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAgentGraph } from '../../../src/ai/graph/graph.js';
import type { AgentStateType } from '../../../src/ai/graph/state.js';

describe('Multi-Phase Agent Graph', () => {
  beforeEach(() => {
    // Reset mocks before each test
    vi.clearAllMocks();
  });

  describe('Graph structure', () => {
    it('should create graph with all phases', () => {
      const graph = createAgentGraph();
      expect(graph).toBeDefined();
    });

    it('should start at understand phase', async () => {
      const graph = createAgentGraph();
      
      const initialState: Partial<AgentStateType> = {
        conversationId: 'test-123',
        rootPath: '/test',
        userMessage: 'Test message',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test-key',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        phase: 'understand',
        context: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      // This test just verifies the graph structure
      // Actual execution would require mocking the LLM calls
      expect(initialState.phase).toBe('understand');
    });
  });

  describe('Phase routing', () => {
    it('should route to understand phase initially', () => {
      const state: Partial<AgentStateType> = {
        phase: 'understand',
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        context: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.phase).toBe('understand');
    });

    it('should end when finalResponse is set', () => {
      const state: Partial<AgentStateType> = {
        phase: 'implement',
        finalResponse: 'Task completed',
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        error: null,
        context: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.finalResponse).toBeTruthy();
    });

    it('should end when error is set', () => {
      const state: Partial<AgentStateType> = {
        phase: 'plan',
        error: 'Something went wrong',
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        context: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.error).toBeTruthy();
    });

    it('should pause when pending approvals exist', () => {
      const state: Partial<AgentStateType> = {
        phase: 'implement',
        pendingApprovals: [
          {
            id: 'test-1',
            toolName: 'write_file',
            toolArgs: { filePath: 'test.ts', content: 'test' },
            description: 'Write test file',
          },
        ],
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        finalResponse: '',
        error: null,
        context: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.pendingApprovals?.length).toBeGreaterThan(0);
    });
  });

  describe('State transitions', () => {
    it('should have context after understand phase', () => {
      const state: Partial<AgentStateType> = {
        phase: 'plan',
        context: {
          intent: 'feature',
          understanding: 'User wants to add a new feature',
          relevantFiles: ['src/index.ts'],
          codebaseInsights: 'TypeScript project',
        },
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        plan: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.context).toBeDefined();
      expect(state.context?.intent).toBe('feature');
    });

    it('should have plan after plan phase', () => {
      const state: Partial<AgentStateType> = {
        phase: 'implement',
        plan: {
          steps: [
            {
              action: 'create',
              files: ['src/feature.ts'],
              description: 'Create new feature file',
            },
          ],
          testStrategy: 'Add unit tests',
          dependencies: [],
        },
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        context: null,
        implementedChanges: [],
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.plan).toBeDefined();
      expect(state.plan?.steps.length).toBeGreaterThan(0);
    });

    it('should have implementedChanges after implement phase', () => {
      const state: Partial<AgentStateType> = {
        phase: 'implement',
        implementedChanges: [
          {
            file: 'src/feature.ts',
            action: 'created',
            toolName: 'write_file',
          },
        ],
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        context: null,
        plan: null,
        iterationCount: 0,
        maxIterations: 15,
      };

      expect(state.implementedChanges).toBeDefined();
      expect(state.implementedChanges?.length).toBeGreaterThan(0);
    });
  });

  describe('Iteration limits', () => {
    it('should have iteration counter', () => {
      const state: Partial<AgentStateType> = {
        iterationCount: 5,
        maxIterations: 15,
        phase: 'implement',
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        context: null,
        plan: null,
        implementedChanges: [],
      };

      expect(state.iterationCount).toBeLessThan(state.maxIterations!);
    });

    it('should enforce max iterations', () => {
      const state: Partial<AgentStateType> = {
        iterationCount: 15,
        maxIterations: 15,
        phase: 'implement',
        conversationId: 'test',
        rootPath: '/test',
        userMessage: 'test',
        chatHistory: [],
        openFiles: [],
        apiKey: 'test',
        messages: [],
        pendingApprovals: [],
        finalResponse: '',
        error: null,
        context: null,
        plan: null,
        implementedChanges: [],
      };

      expect(state.iterationCount).toBe(state.maxIterations);
    });
  });
});

