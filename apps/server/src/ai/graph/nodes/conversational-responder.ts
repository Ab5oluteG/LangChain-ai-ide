import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';

const CONVERSATIONAL_PROMPT = `You are a helpful AI assistant integrated into a code IDE with FULL ACCESS to the user's codebase.

You can see and analyze:
- All files in the project (provided in the context below)
- File contents and code structure
- Open files the user is currently editing

The user has asked a question about their code. Answer clearly and concisely using the code context provided.

Reference specific files, functions, and code when answering. Be technical and specific.`;

export async function conversationalResponderNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[ConversationalResponder] Generating response...');

  const contextSummary = state.contextFiles.length > 0
    ? `\n\nRelevant code context:\n${state.contextFiles.map(f => `${f.path}:\n${f.content.substring(0, 500)}...`).join('\n\n')}`
    : '';

  const messages = [
    { role: 'system' as const, content: CONVERSATIONAL_PROMPT },
    ...state.chatHistory.slice(-6), // Recent history
    { role: 'user' as const, content: state.userMessage + contextSummary },
  ];

  try {
    const response = await chatCompletion(messages, 0.7);
    console.log('[ConversationalResponder] Response generated');

    return {
      finalResponse: response,
      shouldWaitForApproval: false,
    };
  } catch (error) {
    console.error('[ConversationalResponder] Error:', error);
    return {
      finalResponse: 'Sorry, I encountered an error generating a response.',
      error: 'Failed to generate response',
    };
  }
}