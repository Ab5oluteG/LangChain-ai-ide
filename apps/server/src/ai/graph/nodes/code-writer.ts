import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType, ProposedAction } from '../state.js';

const CODE_WRITER_PROMPT = `You are an expert code assistant with FULL ACCESS to the user's codebase.

You can:
- Read and analyze all files in their project
- See the current code structure
- Generate new code or modify existing files
- Run commands and install packages

Based on the user's request and the provided code context, generate the necessary actions.

IMPORTANT: The code context below shows you the actual files from their project. Use this information to make informed decisions.

For each action you propose, provide:
1. Clear description of what it does
2. The actual code/command
3. Reasoning for why it's needed

Respond with a JSON array of actions:
[
  {
    "type": "write" | "delete" | "exec" | "install",
    "description": "Brief description",
    "payload": {
      // For "write": { "path": "file/path.ts", "content": "full file content" }
      // For "delete": { "path": "file/path.ts" }
      // For "exec": { "cmd": "command to run", "cwd": "optional/working/dir" }
      // For "install": { "packages": ["pkg1", "pkg2"], "dev": true/false, "manager": "pnpm" }
    },
    "reasoning": "Why this action is necessary"
  }
]

IMPORTANT:
- For file writes, include the FULL file content, not just snippets
- Be conservative - only propose necessary changes
- Prioritize safety and correctness`;

export async function codeWriterNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
console.log('[CodeWriter] Generating code changes...');

// Check if we have any context
if (!state.contextFiles || state.contextFiles.length === 0) {
    console.warn('[CodeWriter] No context files available, cannot generate code');
    return {
    proposedActions: [],
    finalResponse: "I don't have enough context about your codebase to generate code. Could you open some relevant files or be more specific about what you'd like me to create?",
    shouldWaitForApproval: false,
    };
}

const contextSummary = state.contextFiles
    .map(f => `File: ${f.path}\n${f.content.substring(0, 2000)}...`)
    .join('\n\n---\n\n');

const messages = [
    { role: 'system' as const, content: CODE_WRITER_PROMPT },
    { role: 'user' as const, content: `User Request: ${state.userMessage}\n\nRelevant Code Context:\n${contextSummary}` },
];

try {
    //const response = await chatCompletion(messages, 0.7);
    const response = await chatCompletion(messages, 0.7);
    const content = response.content || '';
    //console.log('[CodeWriter] Raw response:', response.substring(0, 200));
    console.log('[CodeWriter] Raw response:', content.substring(0, 200));
    // Parse JSON array
    //const jsonMatch = response.match(/\[[\s\S]*\]/);
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
    console.error('[CodeWriter] Failed to parse JSON from response');
    console.error('[CodeWriter] Response was:', response);
    
    if (content.length > 500) {
        return {
        proposedActions: [],
        finalResponse: content,
        shouldWaitForApproval: false,
        };
    }
    
    return {
        proposedActions: [],
        error: 'Failed to generate actions',
        finalResponse: "I had trouble generating specific actions. Could you rephrase your request?",
    };
    }

    const actions: ProposedAction[] = JSON.parse(jsonMatch[0]);
    console.log(`[CodeWriter] Generated ${actions.length} proposed actions`);

    return {
        // proposedActions: actions,
        // shouldWaitForApproval: actions.length > 0,
        proposedActions: actions,
        shouldWaitForApproval: actions.length > 0,
        finalResponse: `I've prepared ${actions.length} action(s) to ${
            actions.map(a => a.description).join(', ')
        }. Please review and approve them.`,
    };
} catch (error) {
    console.error('[CodeWriter] Error:', error);
    return {
    proposedActions: [],
    error: 'Failed to generate code',
    finalResponse: "I encountered an error while trying to generate code. Please try again.",
    };
}
}