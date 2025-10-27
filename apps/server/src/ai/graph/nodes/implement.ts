import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool, allToolSchemas } from '../tools/index.js';
import { IMPLEMENT_INSTRUCTIONS } from '../../prompts/phase-instructions.js';

const MAX_ITERATIONS = 15;

// Tools that require human approval
const APPROVAL_REQUIRED_TOOLS = ['write_file', 'edit_file', 'delete_file', 'install_dependencies', 'execute_command'];

/**
 * Implement phase: Execute the plan by making file changes
 */
export async function implementNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Implement] Starting implementation phase');

  const messages = state.messages || [];
  const pendingApprovals = state.pendingApprovals || [];
  const implementedChanges = state.implementedChanges || [];
  const iterationCount = state.iterationCount || 0;

  // Check if we're waiting for approval
  if (pendingApprovals.length > 0) {
    console.log('[Implement] Waiting for user approval, pausing execution');
    return {
      messages,
      pendingApprovals,
      implementedChanges,
      finalResponse: '', // Don't set final response yet
      error: null,
    };
  }

  // Check iteration limit
  if (iterationCount >= MAX_ITERATIONS) {
    console.log('[Implement] Max iterations reached');
    const filesList = implementedChanges.length > 0 
      ? implementedChanges.map(c => `${c.action}: ${c.file}`).join(', ')
      : 'No changes made';
    return {
      phase: 'implement',
      messages,
      implementedChanges,
      finalResponse: `Implementation completed after ${MAX_ITERATIONS} iterations. ${filesList}`,
      error: null,
    };
  }

  try {
    // Initialize messages if first iteration
    if (messages.length === 0) {
      // Build context from previous phases
      const contextSummary = state.context
        ? `
## Understanding

**Intent**: ${state.context.intent}
**Understanding**: ${state.context.understanding}
**Relevant Files**: ${state.context.relevantFiles.join(', ') || 'None'}
`
        : '';

      const planSummary = state.plan
        ? `
## Implementation Plan

${state.plan.steps.map((step, idx) => 
  `${idx + 1}. **${step.action}** ${step.files.join(', ')}: ${step.description}`
).join('\n')}

**Test Strategy**: ${state.plan.testStrategy}
`
        : '';

      messages.push(
        { role: 'system', content: IMPLEMENT_INSTRUCTIONS },
        { 
          role: 'user', 
          content: `User request: ${state.userMessage}\n\nProject root: ${state.rootPath}\n${contextSummary}\n${planSummary}\n\nPlease implement the planned changes.`
        }
      );
    }

    const response = await chatCompletion(messages, 0.7, allToolSchemas, state.apiKey);

    const assistantMessage: any = {
      role: 'assistant',
      content: response.content || null,
    };

    if (response.toolCalls && response.toolCalls.length > 0) {
      assistantMessage.tool_calls = response.toolCalls;
    }

    messages.push(assistantMessage);

    // If no tool calls, implementation might be complete
    if (!response.toolCalls || response.toolCalls.length === 0) {
      console.log('[Implement] No tool calls, checking if implementation is complete');
      
      if (implementedChanges.length > 0) {
        const filesList = implementedChanges.map(c => `${c.action}: ${c.file}`).join(', ');
        return {
          phase: 'implement',
          messages,
          implementedChanges,
          iterationCount: iterationCount + 1,
          finalResponse: `✓ Implementation complete. Modified ${implementedChanges.length} file(s): ${filesList}`,
          error: null,
        };
      }
      
      // Otherwise, continue iterating
      return {
        phase: 'implement',
        messages,
        implementedChanges,
        iterationCount: iterationCount + 1,
        finalResponse: '',
        error: null,
      };
    }

    console.log(`[Implement] Executing ${response.toolCalls.length} tool call(s)`);
    
    const newPendingApprovals: any[] = [];
    
    for (const toolCall of response.toolCalls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);
      
      console.log(`[Implement] Calling tool: ${toolName}`, toolArgs);
      
      // Check if tool requires approval
      if (APPROVAL_REQUIRED_TOOLS.includes(toolName)) {
        console.log(`[Implement] Tool ${toolName} requires approval, creating pending action`);
        
        // Create pending approval
        let description: string;
        switch (toolName) {
          case 'write_file':
            description = `Create/write file: ${toolArgs.filePath}`;
            break;
          case 'edit_file':
            description = `Edit file: ${toolArgs.filePath}`;
            break;
          case 'delete_file':
            description = `Delete: ${toolArgs.filePath}`;
            break;
          case 'install_dependencies':
            const pkgs = toolArgs.packages?.join(', ') || 'all dependencies';
            description = `Install (${toolArgs.packageManager}): ${pkgs}`;
            break;
          case 'execute_command':
            description = `Execute: ${toolArgs.command}`;
            break;
          default:
            description = `Execute ${toolName}`;
        }
        
        newPendingApprovals.push({
          id: toolCall.id,
          toolName,
          toolArgs,
          description,
        });
        
        // Track as implemented change
        if (['write_file', 'edit_file', 'delete_file'].includes(toolName)) {
          implementedChanges.push({
            file: toolArgs.filePath,
            action: toolName === 'write_file' ? 'created' : 
                   toolName === 'edit_file' ? 'modified' : 'deleted',
            toolName,
          });
        }
        
        // Add mock tool result to keep conversation flowing
        // messages.push({
        //   role: 'tool',
        //   tool_call_id: toolCall.id,
        //   content: `File modification proposed and awaiting your approval. You can review and approve/reject this change.`,
        // });
      } else {
        // Execute non-approval tools immediately
        const result = await executeTool(toolName, toolArgs, state.rootPath);
        
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: result.success 
            ? JSON.stringify(result.data, null, 2)
            : `Error: ${result.error}`,
        });
      }
    }

    // If we created pending approvals, return them
    if (newPendingApprovals.length > 0) {
      return {
        phase: 'implement',
        messages,
        pendingApprovals: [...pendingApprovals, ...newPendingApprovals],
        implementedChanges,
        iterationCount: iterationCount + 1,
        finalResponse: '', // Don't complete yet
        error: null,
      };
    }

    // Continue to next iteration
    return {
      phase: 'implement',
      messages,
      implementedChanges,
      iterationCount: iterationCount + 1,
      finalResponse: '',
      error: null,
    };

  } catch (error: any) {
    console.error('[Implement] Error:', error);
    return {
      phase: 'implement',
      messages,
      implementedChanges,
      finalResponse: 'I encountered an error during implementation. Please try again.',
      error: error.message,
    };
  }
}

