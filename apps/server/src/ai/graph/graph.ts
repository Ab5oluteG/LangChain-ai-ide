import { StateGraph, END } from '@langchain/langgraph';
import { AgentState, type AgentStateType } from './state.js';
import { understandNode } from './nodes/understand.js';
import { planNode } from './nodes/plan.js';
import { implementNode } from './nodes/implement.js';

/**
 * Route based on current phase (3-phase architecture)
 */
function phaseRouter(state: AgentStateType): string {
  console.log(`[Graph] Current phase: ${state.phase}`);
  
  // Check for completion conditions first
  if (state.error && state.error !== null) {
    console.log('[Graph] Error detected, ending');
    return 'end';
  }
  
  if (state.finalResponse && state.finalResponse !== '') {
    console.log('[Graph] Final response set, ending');
    return 'end';
  }
  
  // Check for pending approvals (pause implementation)
  if (state.pendingApprovals && state.pendingApprovals.length > 0) {
    console.log('[Graph] Pending approvals, pausing');
    return 'end';
  }
  
  // Route based on phase
  const phase = state.phase || 'understand';
  
  switch (phase) {
    case 'understand':
      return 'understandPhase';
    case 'plan':
      return 'planPhase';
    case 'implement':
      return 'implementPhase';
    default:
      console.warn(`[Graph] Unknown phase: ${phase}, defaulting to understand`);
      return 'understandPhase';
  }
}

/**
 * Flow: Understand → Plan → Implement
 */
export function createAgentGraph() {
  const workflow = new StateGraph(AgentState)
    .addNode('understandPhase', understandNode)
    .addNode('planPhase', planNode)
    .addNode('implementPhase', implementNode)
    
    // Start at router which will direct to the first phase
    .addConditionalEdges('__start__', phaseRouter, {
      'understandPhase': 'understandPhase',
      'planPhase': 'planPhase',
      'implementPhase': 'implementPhase',
      'end': END,
    })
    
    // After each phase, route to the next phase or end
    .addConditionalEdges('understandPhase', phaseRouter, {
      'understandPhase': 'understandPhase',
      'planPhase': 'planPhase',
      'implementPhase': 'implementPhase',
      'end': END,
    })
    
    .addConditionalEdges('planPhase', phaseRouter, {
      'planPhase': 'planPhase',
      'implementPhase': 'implementPhase',
      'end': END,
    })
    
    .addConditionalEdges('implementPhase', phaseRouter, {
      'implementPhase': 'implementPhase',
      'end': END,
    });

  return workflow.compile();
}