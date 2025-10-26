import { StateGraph, END } from '@langchain/langgraph';
import { AgentState, type AgentStateType } from './state.js';
import { agentNode } from './nodes/agent.js';

// Decision function: should continue or end?
function shouldContinue(state: AgentStateType): string {
  // If we have pending approvals, stop and wait
  if (state.pendingApprovals && state.pendingApprovals.length > 0) {
    return 'end';
  }

  // If we have a final response, we're done
  if (state.finalResponse && state.finalResponse !== '') {
    return 'end';
  }
  
  // If there's an error, end
  if (state.error) {
    return 'end';
  }
  
  // Otherwise continue the agent loop
  return 'continue';
}

// Build the simplified graph
export function createAgentGraph() {
  const workflow = new StateGraph(AgentState)
    // Single agent node that handles everything
    .addNode('agent', agentNode)
    
    // Start at agent
    .addEdge('__start__', 'agent')
    
    // Conditional: continue or end
    .addConditionalEdges('agent', shouldContinue, {
      'continue': 'agent',  // Loop back to agent
      'end': END,
    });

  return workflow.compile();
}