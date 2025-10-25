import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';

const ROUTER_PROMPT = `You are a routing agent for an AI code assistant that has FULL ACCESS to the user's codebase.

The assistant can:
- Read and analyze all files in the project
- Answer questions about the code
- Write, edit, and delete files
- Run commands and install packages

Analyze the user's message and determine their intent:

- "question": User is asking a question, wants explanation, exploration, or understanding of code
  Examples: "What is this repo about?", "Explain how X works", "What does this function do?", "Explore this codebase"
  
- "code": User wants to CREATE, MODIFY, DELETE files, or EXECUTE commands/installs
  Examples: "Add a login page", "Fix the bug in X", "Delete Y file", "Install package Z", "Run tests"
  
- "clarification": The request is unclear and needs more information
  
- "unknown": Cannot determine intent

**IMPORTANT**: If the user is asking to "explore", "look at", "examine", "describe", "explain", or understand something, choose "question" NOT "code".

Consider the conversation history for context.

Respond with ONLY a JSON object in this format:
{
  "intent": "code" | "question" | "clarification" | "unknown",
  "reasoning": "Brief explanation of why",
  "needsClarification": boolean,
  "clarificationQuestion": "Question to ask user (only if needsClarification is true)"
}`;

export async function routerNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Router] Analyzing user intent...');

  const messages = [
    { role: 'system' as const, content: ROUTER_PROMPT },
    ...state.chatHistory.slice(-10), // Last 10 messages for context
    { role: 'user' as const, content: state.userMessage },
  ];

  try {
    const response = await chatCompletion(messages, 0.7);
    const content = response.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[Router] Failed to parse JSON from response:', response);
      return {
        intent: 'unknown',
        needsClarification: true,
        clarificationQuestion: "I'm not sure I understand. Could you rephrase your request?",
      };
    }

    const parsed = JSON.parse(jsonMatch[0]);
    console.log('[Router] Intent:', parsed.intent);

    return {
      intent: parsed.intent,
      needsClarification: parsed.needsClarification || false,
      clarificationQuestion: parsed.clarificationQuestion || null,
    };
  } catch (error) {
    console.error('[Router] Error:', error);
    return {
      intent: 'unknown',
      error: 'Failed to route request',
    };
  }
}