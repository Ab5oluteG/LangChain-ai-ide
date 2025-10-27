import { StateGraph, END } from '@langchain/langgraph';
import { AgentState, type AgentStateType } from './state.js';
import { understandNode } from './nodes/understand.js';
import { planNode } from './nodes/plan.js';
import { implementNode } from './nodes/implement.js';

/**
 * Route based on current phase (multi-step architecture)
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
  
  // Check if all steps are completed
  const steps = state.decomposedSteps || [];
  const currentStepIndex = state.currentStepIndex || 0;
  
  if (steps.length > 0 && currentStepIndex >= steps.length) {
    console.log('[Graph] All steps completed');
    return 'end';
  }
  
  // Log current progress
  if (steps.length > 0) {
    const currentStep = steps[currentStepIndex];
    console.log(`[Graph] Progress: Step ${currentStepIndex + 1}/${steps.length} - ${currentStep?.description || 'unknown'} (status: ${currentStep?.status || 'unknown'})`);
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
 * Flow: Understand (decompose) → [For each step: Plan → Implement] → Complete
 * 
 * The understand phase decomposes the request into steps.
 * Then we loop through: plan step → implement step → move to next step.
 * Each step gets approval before execution.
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
    
    // After understand, route to plan (for first step) or end (for questions)
    .addConditionalEdges('understandPhase', phaseRouter, {
      'understandPhase': 'understandPhase',
      'planPhase': 'planPhase',
      'implementPhase': 'implementPhase',
      'end': END,
    })
    
    // After plan, route to implement (execute the step)
    .addConditionalEdges('planPhase', phaseRouter, {
      'planPhase': 'planPhase',
      'implementPhase': 'implementPhase',
      'end': END,
    })
    
    // After implement, route back to plan (for next step) or end (if done)
    .addConditionalEdges('implementPhase', phaseRouter, {
      'planPhase': 'planPhase', // Go back to plan next step
      'implementPhase': 'implementPhase',
      'end': END,
    });

  return workflow.compile();
}