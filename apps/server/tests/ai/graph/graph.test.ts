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
      proposedActions: [],
      guardrailIssues: [],
      isSafe: true,
    };

    const result = await graph.invoke(initialState);
    
    expect(result.finalResponse).toBeDefined();
    expect(result.intent).toBeDefined();
  }, 30000);
});