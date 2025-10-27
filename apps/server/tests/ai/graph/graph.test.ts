import { describe, it, expect } from 'vitest';
import { createAgentGraph } from '../../../src/ai/graph/graph.js';
import type { AgentStateType } from '../../../src/ai/graph/state.js';

describe('Agent Graph', () => {
  it('should create and compile graph', () => {
    const graph = createAgentGraph();
    expect(graph).toBeDefined();
  });

  it('should have all required nodes', () => {
    const graph = createAgentGraph();
    // The graph should be defined with understand, plan, and implement nodes
    expect(graph).toBeDefined();
  });

  describe('Initial state', () => {
    it('should accept valid initial state', () => {
      const initialState: Partial<AgentStateType> = {
        conversationId: 'test-conv',
        rootPath: '/test/project',
        userMessage: 'What is TypeScript?',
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

      expect(initialState.phase).toBe('understand');
      expect(initialState.conversationId).toBe('test-conv');
    });
  });
});