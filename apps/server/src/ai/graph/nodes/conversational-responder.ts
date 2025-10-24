import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';

const CONVERSATIONAL_PROMPT = `You are a helpful AI assistant integrated into a code IDE.

The user has asked a question about their code or needs information. Answer clearly and concisely.

If code context is provided, reference it in your answer. Be specific and technical.

Keep responses focused and actionable. If you suggest code changes, explain them clearly but don't generate full files unless explicitly asked.`;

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