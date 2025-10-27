import { describe, it, expect } from 'vitest';
import { createAgentGraph } from '../../../src/ai/graph/graph.js';
import type { AgentStateType } from '../../../src/ai/graph/state.js';

describe('Agent Graph', () => {
  it('should create and compile graph', () => {
    const graph = createAgentGraph();
    expect(graph).toBeDefined();
  });

  it('should handle a simple question', async () => {
    const graph = createAgentGraph();
    
    const initialState: Partial<AgentStateType> = {
      conversationId: 'test-conv',
      rootPath: '/test/project',
      userMessage: 'What is TypeScript?',
      chatHistory: [],
      openFiles: [],
      messages: [],
      pendingApprovals: [],
      finalResponse: '',
      error: null,
    };

    const result = await graph.invoke(initialState);
    
    expect(result.finalResponse).toBeDefined();
    expect(result.finalResponse).not.toBe('');
    expect(result.error).toBeNull();
    expect(result.messages).toBeDefined();
    expect(Array.isArray(result.messages)).toBe(true);
  }, 30000);
});