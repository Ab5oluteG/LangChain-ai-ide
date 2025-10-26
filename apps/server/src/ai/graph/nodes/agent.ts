import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool, allToolSchemas } from '../tools/index.js';
import { CODING_INSTRUCTIONS } from '../../prompts/coding-instructions.js';

const MAX_ITERATIONS = 25; 

// Tools that require human approval
const APPROVAL_REQUIRED_TOOLS = ['write_file', 'edit_file', 'delete_file', 'install_dependencies', 'execute_command'];

export async function agentNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Agent] Starting agent execution');
  
  const messages = state.messages || [];
  const pendingApprovals = state.pendingApprovals || [];
  const iterationCount = messages.filter(m => m.role === 'assistant').length;
  
  // Check if we're waiting for approval
  if (pendingApprovals.length > 0) {
    console.log('[Agent] Waiting for user approval, pausing execution');
    return {
      messages,
      pendingApprovals,
      finalResponse: '', // Don't set final response yet
      error: null,
    };
  }
  
  // Check iteration limit
  if (iterationCount >= MAX_ITERATIONS) {
    console.log('[Agent] Max iterations reached');
    return {
      messages,
      finalResponse: 'I\'ve completed my analysis. The proposed changes are ready for your review.',
      error: null,
    };
  }

  // Build context about open files
  const openFilesContext = state.openFiles && state.openFiles.length > 0
    ? `\n\nCurrently open files in IDE:\n${state.openFiles.map(f => `- ${f}`).join('\n')}`
    : '';

  // Initialize messages if first iteration
  if (messages.length === 0) {
    const historyMessages = state.chatHistory.slice(-10).map(msg => ({
      role: msg.role,
      content: msg.content,
    }));

    messages.push(
      { role: 'system', content: CODING_INSTRUCTIONS },
      ...historyMessages,
      { 
        role: 'user', 
        content: `${state.userMessage}\n\nProject root: ${state.rootPath}${openFilesContext}`
      }
    );
  }

  try {
    const response = await chatCompletion(messages, 0.7, allToolSchemas, state.apiKey);

    const assistantMessage: any = {
      role: 'assistant',
      content: response.content || null,
    };

    if (response.toolCalls && response.toolCalls.length > 0) {
      assistantMessage.tool_calls = response.toolCalls;
    }

    messages.push(assistantMessage);

    if (!response.toolCalls || response.toolCalls.length === 0) {
      console.log('[Agent] No tool calls, task complete');
      return {
        messages,
        finalResponse: response.content || 'Task completed.',
        error: null,
      };
    }

    console.log(`[Agent] Executing ${response.toolCalls.length} tool call(s)`);
    
    const newPendingApprovals: any[] = [];
    
    for (const toolCall of response.toolCalls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);
      
      console.log(`[Agent] Calling tool: ${toolName}`, toolArgs);
      
      // Check if tool requires approval
      if (APPROVAL_REQUIRED_TOOLS.includes(toolName)) {
        console.log(`[Agent] Tool ${toolName} requires approval, creating pending action`);
        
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
        
        // Add mock tool result to keep conversation flowing
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `File modification proposed and awaiting your approval. You can review and approve/reject this change.`,
        });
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
        messages,
        pendingApprovals: [...pendingApprovals, ...newPendingApprovals],
        finalResponse: '', // Don't complete yet
        error: null,
      };
    }

    // Continue to next iteration
    return {
      messages,
      finalResponse: state.finalResponse,
      error: null,
    };

  } catch (error: any) {
    console.error('[Agent] Error:', error);
    return {
      messages,
      finalResponse: 'I encountered an error. Please try again.',
      error: error.message,
    };
  }
}