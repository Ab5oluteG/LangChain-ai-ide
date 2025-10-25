import { StateGraph, END } from '@langchain/langgraph';
import { AgentState, type AgentStateType } from './state.js';
import { routerNode } from './nodes/router.js';
import { dynamicContextGathererNode } from './nodes/dynamic-context-gather.js';
import { codeWriterNode } from './nodes/code-writer.js';
import { guardrailReviewerNode } from './nodes/guardrail-reviewer.js';
import { conversationalResponderNode } from './nodes/conversational-responder.js';

const MAX_ITERATIONS = 3;

// Decision function: route based on intent
function shouldGatherContext(state: AgentStateType): string {
  if (state.needsClarification) {
    return 'clarification';
  }
  if (state.intent === 'question') {
    return 'question';
  }
  if (state.intent === 'code') {
    return 'gather_context';
  }
  return 'clarification'; // Default to asking for clarification
}

// Decision function: should continue gathering context?
function shouldContinueGathering(state: AgentStateType): string {
  const iteration = state.iterationCount || 0;
  
  // If we've hit max iterations, proceed to next step
  if (iteration >= MAX_ITERATIONS) {
    console.log('[Graph] Max iterations reached, proceeding to next step');
    return 'done';
  }
  // Continue gathering
  return 'continue';
}

// Decision function: check if safe after guardrails
function checkSafety(state: AgentStateType): string {
  if (state.isSafe) {
    return 'safe';
  }
  return 'unsafe';
}

// Build the graph
export function createAgentGraph() {
    const workflow = new StateGraph(AgentState)
      // Add nodes
      .addNode('router', routerNode)
      .addNode('gather_context', dynamicContextGathererNode)
      .addNode('route_to_handler', async (state: AgentStateType) => state) // Move here
      .addNode('code_writer', codeWriterNode)
      .addNode('guardrail_reviewer', guardrailReviewerNode)
      .addNode('conversational_responder', conversationalResponderNode)
      .addNode('clarification', async (state: AgentStateType) => ({
        finalResponse: state.clarificationQuestion || "I need more information to help you.",
        shouldWaitForApproval: false,
      }))
  
      // Add edges
      .addEdge('__start__', 'router')
      .addConditionalEdges('router', shouldGatherContext, {
        'gather_context': 'gather_context',
        'question': 'gather_context',
        'clarification': 'clarification',
      })

      .addConditionalEdges('gather_context', shouldContinueGathering, {
        'continue': 'gather_context',
        'done': 'route_to_handler',
      })
      .addConditionalEdges('route_to_handler', (state: AgentStateType) => {
        if (state.intent === 'question') {
          return 'conversational_responder';
        }
        return 'code_writer';
      }, {
        'code_writer': 'code_writer',
        'conversational_responder': 'conversational_responder',
      })
      .addEdge('code_writer', 'guardrail_reviewer')
      .addConditionalEdges('guardrail_reviewer', checkSafety, {
        'safe': END,
        'unsafe': END,
      })
      .addEdge('conversational_responder', END)
      .addEdge('clarification', END);
  
    return workflow.compile();
  }