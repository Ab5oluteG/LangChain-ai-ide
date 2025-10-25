import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';

const CONVERSATIONAL_PROMPT = `You are a helpful AI assistant integrated into a code IDE with FULL ACCESS to the user's codebase.

You just gathered context about the user's project using various tools (file exploration, code search, etc.).

The context below shows what was discovered. Use this information to answer the user's question clearly and specifically.

**Important**: 
- Reference specific files, functions, and code when relevant
- Mention what tools were used to find information if it adds clarity
- Be technical and specific
- If the context doesn't fully answer the question, say so`;

export async function conversationalResponderNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[ConversationalResponder] Generating response...');

  // Build a summary of what tools were called
  const toolSummary = state.toolCallHistory && state.toolCallHistory.length > 0
    ? `\n\nTools used to gather context:\n${state.toolCallHistory
        .map(tc => `- ${tc.toolName}(${JSON.stringify(tc.arguments)}): ${tc.result.success ? '✓' : '✗'}`)
        .join('\n')}`
    : '';

  // Build context from gathered files
  const contextSummary = state.contextFiles && state.contextFiles.length > 0
    ? `\n\nGathered context (${state.contextFiles.length} files):\n${state.contextFiles
        .map(f => `\n--- ${f.path} ---\n${f.content.substring(0, 1000)}${f.content.length > 1000 ? '...' : ''}`)
        .join('\n')}`
    : '\n\nNo specific file context gathered.';

  // Build search results summary
  const searchSummary = state.searchResults && state.searchResults.length > 0
    ? `\n\nSearch results (${state.searchResults.length} matches):\n${state.searchResults
        .slice(0, 10) // Limit to top 10
        .map(r => `- ${r.filePath}: ${r.content.substring(0, 100)}...`)
        .join('\n')}`
    : '';

  const messages = [
    { role: 'system' as const, content: CONVERSATIONAL_PROMPT },
    ...state.chatHistory.slice(-6), // Recent history
    { 
      role: 'user' as const, 
      content: `User question: "${state.userMessage}"${toolSummary}${contextSummary}${searchSummary}\n\nProvide a clear, helpful answer based on the context gathered.`
    },
  ];

  try {
    const response = await chatCompletion(messages, 0.7);
    const content = response.content || '';
    console.log('[ConversationalResponder] Response generated');

    return {
      //finalResponse: response,
      finalResponse: content,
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