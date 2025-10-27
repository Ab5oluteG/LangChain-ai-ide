import { FastifyInstance } from 'fastify';
import { ConversationRepository, MessageRepository, PendingActionRepository } from './db/repositories.js';
import { createAgentGraph } from './graph/graph.js';
import type { AgentStateType } from './graph/state.js';
import path from 'path';

const convRepo = new ConversationRepository();
const msgRepo = new MessageRepository();
const actionRepo = new PendingActionRepository();

function getLanguageFromPath(filePath: string): string {
  const ext = filePath?.split('.').pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'py': 'python',
    'java': 'java',
    'cpp': 'cpp',
    'c': 'c',
    'css': 'css',
    'html': 'html',
    'json': 'json',
    'md': 'markdown',
  };
  return langMap[ext || ''] || 'text';
}

export async function registerAiRoutes(app: FastifyInstance) {
  // Create a new conversation
  app.post('/api/ai/conversations', async (req, reply) => {
    const body = req.body as { rootPath: string; title?: string };
    
    if (!body.rootPath) {
      return reply.code(400).send({ error: 'rootPath is required' });
    }

    const absolutePath = path.resolve(body.rootPath);

    const title = body.title || 'New Conversation';
    const conversation = convRepo.create(body.rootPath, title);

    return { conversation };
  });

  // Delete a conversation
  app.delete('/api/ai/conversations/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    
    const conversation = convRepo.findById(id);
    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  
    convRepo.delete(id);
    
    return { success: true };
  });

  // Get conversation with messages
  app.get('/api/ai/conversations/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    
    const conversation = convRepo.findById(id);
    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }

    const messages = msgRepo.findByConversation(id);
    
    return { conversation, messages };
  });

  // List conversations for a root path
  app.get('/api/ai/conversations', async (req, reply) => {
    const { rootPath } = req.query as { rootPath?: string };
    
    if (!rootPath) {
      return reply.code(400).send({ error: 'rootPath is required' });
    }

    const conversations = convRepo.findByRootPath(rootPath);
    return { conversations };
  });

  // Send a message (with SSE streaming)
  app.post('/api/ai/conversations/:id/messages', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { message: string; openFiles?: string[] };

    const apiKey = req.headers['x-openai-key'] as string | undefined;
  
    console.log('[AI Routes] Received message for conversation:', id);
    console.log('[AI Routes] Message:', body.message);
    console.log('[AI Routes] Open files:', body.openFiles);
    console.log('[AI Routes] Has API key:', !!apiKey);
  
    const conversation = convRepo.findById(id);
    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  
    if (!body.message) {
      return reply.code(400).send({ error: 'message is required' });
    }
  
    // Check for OpenAI API key
    if (!apiKey && !process.env.OPENAI_API_KEY) {
      return reply.code(500).send({ error: 'OpenAI API key not provided' });
    }
  
    // Save user message
    msgRepo.create(id, 'user', body.message);
    convRepo.touch(id);
  
    // Set up SSE
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });
  
    // Build state
    const allMessages = msgRepo.findByConversation(id);
    const history = allMessages.slice(0, -1).map(m => ({
      role: m.role,
      content: m.content,
    }));
  
    console.log('[AI Routes] Chat history length:', history.length);
    console.log('[AI Routes] Root path:', conversation.rootPath);
  
    const initialState: Partial<AgentStateType> = {
      conversationId: id,
      rootPath: conversation.rootPath,
      userMessage: body.message,
      chatHistory: history,
      openFiles: body.openFiles || [],
      apiKey: apiKey || process.env.OPENAI_API_KEY,
      messages: [],
      finalResponse: '',
      error: null,
      phase: 'understand',
      context: null,
      plan: null,
      implementedChanges: [],
      iterationCount: 0,
      maxIterations: 15,
    };
  
    try {
      console.log('[AI Routes] Starting agent graph...');
      const graph = createAgentGraph();
      
      // Stream the graph execution
      let finalResponse = '';
      let lastMessageCount = 0;
      let sentApprovalCount = 0;
      let lastPhase = 'understand';
      let lastValidState: Partial<AgentStateType> | null = null;
      
      for await (const event of await graph.stream(initialState)) {
        console.log('[AI Routes] Graph event:', Object.keys(event));
        
        const nodeOutput = Object.values(event)[0] as Partial<AgentStateType>;
        lastValidState = nodeOutput;
        
        // Stream phase changes
        if (nodeOutput.phase && nodeOutput.phase !== lastPhase) {
          console.log(`[AI Routes] Phase changed: ${lastPhase} -> ${nodeOutput.phase}`);
          lastPhase = nodeOutput.phase;
          reply.raw.write(`data: ${JSON.stringify({
            type: 'phase',
            data: {
              phase: nodeOutput.phase,
              timestamp: Date.now(),
            }
          })}\n\n`);
        }
        
        if (nodeOutput.messages) {
          const messages = nodeOutput.messages;
          
          for (let i = lastMessageCount; i < messages.length; i++) {
            const msg = messages[i];
            
            if (msg.role === 'assistant' && msg.tool_calls) {
              for (const toolCall of msg.tool_calls) {
                reply.raw.write(`data: ${JSON.stringify({
                  type: 'tool_call',
                  data: {
                    tool: toolCall.function.name,
                    args: JSON.parse(toolCall.function.arguments),
                  }
                })}\n\n`);
              }
            }
            
            if (msg.role === 'tool') {
              reply.raw.write(`data: ${JSON.stringify({
                type: 'tool_result',
                data: {
                  success: !msg.content.startsWith('Error:'),
                  content: msg.content.substring(0, 200) + (msg.content.length > 200 ? '...' : ''),
                }
              })}\n\n`);
            }
          }
          
          lastMessageCount = messages.length;
        }
        
        // Check BOTH nodeOutput AND if pendingApprovals increased
        const currentPendingCount = nodeOutput.pendingApprovals?.length || 0;
        const previouslySent = sentApprovalCount || 0;
        
        if (currentPendingCount > previouslySent) {
          console.log(`[AI Routes] Found ${currentPendingCount - previouslySent} new pending approvals`);
          
          // Send only the NEW approvals (not already sent)
          const newApprovals = nodeOutput.pendingApprovals!.slice(previouslySent);
          
          for (const approval of newApprovals) {
            console.log('[AI Routes] Creating pending action:', approval.description);
            
            const action = actionRepo.create(
              id, 
              'write',
              {
                ...approval.toolArgs,
                _toolName: approval.toolName,  // Store toolName in payload with _ prefix
                _toolCallId: approval.id  // Store tool call ID for later use
              }
            );

            
          // reply.raw.write(`data: ${JSON.stringify({
          //   type: 'action',
          //   data: {
          //     id: action.id,
          //     conversationId: id,
          //     type: 'write',  
          //     status: 'pending',
          //     description: approval.description,
          //     reasoning: approval.description,
          //     payload: approval.toolArgs,
          //   }
          // })}\n\n`);
          // console.log('[AI Routes] Sent action event to frontend:', action.id);
          // Create a message with the action details for persistence
          const actionMessage = `### Proposed Change: ${approval.description}\n\n`;
          let detailedMessage = actionMessage;
          
          if (approval.toolArgs.filePath) {
            detailedMessage += `**File:** \`${approval.toolArgs.filePath}\`\n\n`;
            
            if (approval.toolArgs.oldString && approval.toolArgs.newString) {
              detailedMessage += `**Before:**\n\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.oldString}\n\`\`\`\n\n`;
              detailedMessage += `**After:**\n\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.newString}\n\`\`\``;
            } else if (approval.toolArgs.content) {
              detailedMessage += `\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.content}\n\`\`\``;
            }
          }
          
          // Save as assistant message so it persists
          msgRepo.create(id, 'assistant', detailedMessage);
          
          reply.raw.write(`data: ${JSON.stringify({
            type: 'action',
            data: {
              id: action.id,
              conversationId: id,
              type: 'write',  
              status: 'pending',
              description: approval.description,
              reasoning: approval.description,
              payload: approval.toolArgs,
            }
          })}\n\n`);
          console.log('[AI Routes] Sent action event to frontend:', action.id);
        }

          sentApprovalCount = currentPendingCount;
          //finalResponse = 'I\'ve prepared file modifications for your review. Please approve or reject them.';
          
          // Save graph state when pausing for approvals
          console.log('[AI Routes] Saving graph state for resumption');
          convRepo.saveGraphState(id, {
            decomposedSteps: nodeOutput.decomposedSteps,
            currentStepIndex: nodeOutput.currentStepIndex,
            currentStepPlan: nodeOutput.currentStepPlan,
            codebaseInsights: nodeOutput.codebaseInsights,
            phase: nodeOutput.phase,
            iterationCount: nodeOutput.iterationCount,
            implementedChanges: nodeOutput.implementedChanges,
            messages: nodeOutput.messages, // Save messages with pending tool calls
          });
        }
        
        if (nodeOutput.finalResponse) {
          finalResponse = nodeOutput.finalResponse;
        }
      }
      
      // Clear state when complete (no pending approvals)
      if (!lastValidState?.pendingApprovals || lastValidState.pendingApprovals.length === 0) {
        console.log('[AI Routes] Clearing graph state (task complete)');
        convRepo.clearGraphState(id);
      }

      if (finalResponse === '') {
        finalResponse = 'I\'ve prepared the changes above for your review.';
      }

      console.log('[AI Routes] Graph completed');
      console.log('[AI Routes] Final response length:', finalResponse.length);
  
      // Stream the final response
      if (finalResponse) {
        console.log('[AI Routes] Streaming response...');
        const words = finalResponse.split(' ');
        for (const word of words) {
          reply.raw.write(`data: ${JSON.stringify({ type: 'token', data: word + ' ' })}\n\n`);
          await new Promise(resolve => setTimeout(resolve, 30));
        }
  
        // Save assistant message
        msgRepo.create(id, 'assistant', finalResponse);
      } else {
        console.warn('[AI Routes] No final response from graph!');
        reply.raw.write(`data: ${JSON.stringify({ 
          type: 'error', 
          data: 'No response generated. Check server logs.' 
        })}\n\n`);
      }
  
      // Send completion
      reply.raw.write(`data: ${JSON.stringify({ type: 'complete', data: null })}\n\n`);
      reply.raw.end();
  
    } catch (error: any) {
      console.error('[AI Routes] Graph execution error:', error);
      console.error('[AI Routes] Error stack:', error.stack);
      reply.raw.write(`data: ${JSON.stringify({ type: 'error', data: error.message })}\n\n`);
      reply.raw.end();
    }
  });

  // Get pending actions for a conversation 
  app.get('/api/ai/conversations/:id/pending-actions', async (req, reply) => {
    const { id } = req.params as { id: string };
    const actions = actionRepo.findPendingByConversation(id);
    return { actions };
  });

  app.post('/api/ai/actions/:id/approve', async (req, reply) => {
    const { id } = req.params as { id: string };
    
    console.log('[Action Approve] Approving action:', id);
    
    const action = actionRepo.findById(id);
    if (!action) {
      console.log('[Action Approve] Action not found:', id);
      return reply.code(404).send({ error: 'Action not found' });
    }
  
    console.log('[Action Approve] Action found:', action);
  
    if (action.status !== 'pending') {
      console.log('[Action Approve] Action not pending:', action.status);
      return reply.code(400).send({ error: 'Action is not pending' });
    }
  
    const conversation = convRepo.findById(action.conversationId);
    if (!conversation) {
      console.log('[Action Approve] Conversation not found:', action.conversationId);
      return reply.code(404).send({ error: 'Conversation not found' });
    }
  
    console.log('[Action Approve] Conversation root:', conversation.rootPath);
    console.log('[Action Approve] Action payload:', JSON.stringify(action.payload, null, 2));
  
    try {
      const { executeTool } = await import('./graph/tools/index.js');
      
      // Extract toolName from payload (if stored) or detect from payload structure
      let toolName = action.payload._toolName;
      
      if (!toolName) {
        if (action.payload.oldString !== undefined) {
          toolName = 'edit_file';
        } else if (action.payload.content !== undefined) {
          toolName = 'write_file';
        } else if (action.payload.packageManager !== undefined) {
          toolName = 'install_dependencies';
        } else if (action.payload.command !== undefined) {
          toolName = 'execute_command';
        } else if (action.payload.filePath !== undefined) {
          // Must be delete_file if only filePath is present
          toolName = 'delete_file';
        } else {
          throw new Error('Unknown payload format');
        }
      }
      
      // Remove internal fields from args before executing
      const { _toolName, _toolCallId, ...toolArgs } = action.payload;
      
      console.log('[Action Approve] Executing tool:', toolName);
      console.log('[Action Approve] Tool args:', toolArgs);
      

      const result = await executeTool(toolName, toolArgs, conversation.rootPath);

      console.log('[Action Approve] Tool result:', result);

      if (!result.success) {
        throw new Error(result.error || 'Tool execution failed');
      }

      actionRepo.updateStatus(id, 'approved', result);

      // Add the tool result to conversation messages for visibility
      let resultMessage = '';

      if (toolName === 'execute_command') {
        resultMessage = `**Command executed:** \`${toolArgs.command}\`\n`;
        resultMessage += `**Working Directory:** \`${result.data?.workingDirectory || conversation.rootPath}\`\n\n`;
        if (result.data?.stdout) {
          resultMessage += `**Output:**\n\`\`\`\n${result.data.stdout}\n\`\`\``;
        }
        if (result.data?.stderr) {
          resultMessage += `\n\n**Warnings/Errors:**\n\`\`\`\n${result.data.stderr}\n\`\`\``;
        }
      } else if (toolName === 'install_dependencies') {
        const pkgs = toolArgs.packages?.join(', ') || 'all dependencies';
        resultMessage = `**Installed (${toolArgs.packageManager}):** ${pkgs}\n\n`;
        if (result.data?.output) {
          resultMessage += `**Output:**\n\`\`\`\n${result.data.output.substring(0, 500)}${result.data.output.length > 500 ? '...' : ''}\n\`\`\``;
        }
      } else if (toolName === 'delete_file') {
        resultMessage = `**Deleted:** ${toolArgs.filePath} (${result.data?.type})`;
      } else if (toolName === 'write_file') {
        resultMessage = `**File written:** ${toolArgs.filePath} (${result.data?.size} bytes)`;
      } else if (toolName === 'edit_file') {
        resultMessage = `**File edited:** ${toolArgs.filePath} (${result.data?.replacements} replacement(s))`;
      }

      // Save the result as an assistant message
      if (resultMessage) {
        msgRepo.create(action.conversationId, 'assistant', resultMessage);
        convRepo.touch(action.conversationId);
      }

      return { success: true, result };
    } catch (error: any) {
      console.error('[Action Approve] Error executing action:', error);
      actionRepo.updateStatus(id, 'rejected', { error: error.message });
      return reply.code(500).send({ 
        error: 'Action execution failed', 
        details: error.message 
      });
    }
  });

  // Support both GET (for EventSource) and POST for continue endpoint
  const handleContinue = async (req: any, reply: any) => {
    const { id } = req.params as { id: string };
    const apiKeyHeader = req.headers['x-openai-key'] as string | undefined;
    const apiKeyQuery = (req.query as any)?.apiKey as string | undefined;
    const apiKey = apiKeyHeader || apiKeyQuery;
    
    console.log('[AI Routes] Continuing conversation:', id);
    
    const conversation = convRepo.findById(id);
    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }

    if (!apiKey && !process.env.OPENAI_API_KEY) {
      return reply.code(500).send({ error: 'OpenAI API key not provided' });
    }
  
    // Check if there are pending actions
    const allActions = actionRepo.findByConversationId(id);
    const stillPending = allActions.filter(a => a.status === 'pending');
    
    if (stillPending.length > 0) {
      return reply.code(400).send({ 
        error: 'Cannot continue with pending actions',
        pendingCount: stillPending.length 
      });
    }

    // Load saved graph state
    const savedState = convRepo.loadGraphState(id);
    if (!savedState) {
      return reply.code(400).send({ error: 'No saved state found to continue' });
    }

    console.log('[AI Routes] Restored state:', {
      phase: savedState.phase,
      currentStepIndex: savedState.currentStepIndex,
      stepsCount: savedState.decomposedSteps?.length,
    });

    // Get messages for context
    const allMessages = msgRepo.findByConversation(id);
    const lastUserMessage = [...allMessages].reverse().find(m => m.role === 'user');

    // Set up SSE
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    // Inject tool responses for approved actions back into messages
    const approvedActions = allActions.filter(a => a.status === 'approved');
    const restoredMessages = [...(savedState.messages || [])];
    
    // First, collect all tool_call_ids that exist in the current messages
    const existingToolCallIds = new Set<string>();
    for (const msg of restoredMessages) {
      if (msg.role === 'assistant' && msg.tool_calls) {
        for (const toolCall of msg.tool_calls) {
          existingToolCallIds.add(toolCall.id);
        }
      }
    }
    
    console.log('[AI Routes] Existing tool_call_ids in messages:', Array.from(existingToolCallIds));
    
    // Only add tool response messages for actions whose tool_call_id exists in current messages
    let addedResponses = 0;
    for (const action of approvedActions) {
      if (action.result && action.payload._toolCallId) {
        const toolCallId = action.payload._toolCallId;
        
        // Only add if this tool_call_id exists in the current messages
        if (existingToolCallIds.has(toolCallId)) {
          restoredMessages.push({
            role: 'tool',
            tool_call_id: toolCallId,
            content: JSON.stringify(action.result, null, 2),
          });
          addedResponses++;
          console.log(`[AI Routes] Added tool response for tool_call_id: ${toolCallId}`);
        } else {
          console.log(`[AI Routes] Skipped tool response for tool_call_id ${toolCallId} (not in current messages)`);
        }
      }
    }
    
    console.log('[AI Routes] Restored messages count:', restoredMessages.length);
    console.log('[AI Routes] Added tool responses:', addedResponses, 'of', approvedActions.length, 'approved actions');

    // Restore state with cleared approvals
    const continueState: Partial<AgentStateType> = {
      conversationId: id,
      rootPath: conversation.rootPath,
      userMessage: lastUserMessage?.content || '',
      chatHistory: allMessages.slice(0, -1).map(m => ({ role: m.role, content: m.content })),
      openFiles: [],
      apiKey: apiKey || process.env.OPENAI_API_KEY,
      pendingApprovals: [], // Clear approvals - they've been processed
      finalResponse: '',
      error: null,
      maxIterations: 15,
      ...savedState, // Restore saved state
      // Only restore messages if they have pending tool calls that need responses
      // Otherwise start fresh to avoid confusion between steps
      messages: addedResponses > 0 ? restoredMessages : [],
    };

    try {
      console.log('[AI Routes] Resuming graph execution...');
      const graph = createAgentGraph();
      let finalResponse = '';
      let lastMessageCount = savedState.messages?.length || 0;
      let sentApprovalCount = 0;
      let lastPhase = savedState.phase || 'implement';
      let lastValidState: Partial<AgentStateType> | null = null;
      
      for await (const event of await graph.stream(continueState)) {
        console.log('[AI Routes] Graph event:', Object.keys(event));
        
        const nodeOutput = Object.values(event)[0] as Partial<AgentStateType>;
        lastValidState = nodeOutput;
        
        // Stream phase changes
        if (nodeOutput.phase && nodeOutput.phase !== lastPhase) {
          console.log(`[AI Routes] Phase changed: ${lastPhase} -> ${nodeOutput.phase}`);
          lastPhase = nodeOutput.phase;
          reply.raw.write(`data: ${JSON.stringify({
            type: 'phase',
            data: {
              phase: nodeOutput.phase,
              timestamp: Date.now(),
            }
          })}\n\n`);
        }
        
        if (nodeOutput.messages) {
          const messages = nodeOutput.messages;
          
          for (let i = lastMessageCount; i < messages.length; i++) {
            const msg = messages[i];
            
            if (msg.role === 'assistant' && msg.tool_calls) {
              for (const toolCall of msg.tool_calls) {
                reply.raw.write(`data: ${JSON.stringify({
                  type: 'tool_call',
                  data: {
                    tool: toolCall.function.name,
                    args: JSON.parse(toolCall.function.arguments),
                  }
                })}\n\n`);
              }
            }
            
            if (msg.role === 'tool') {
              reply.raw.write(`data: ${JSON.stringify({
                type: 'tool_result',
                data: {
                  success: !msg.content.startsWith('Error:'),
                  content: msg.content.substring(0, 200) + (msg.content.length > 200 ? '...' : ''),
                }
              })}\n\n`);
            }
          }
          
          lastMessageCount = messages.length;
        }
        
        // Check for new pending approvals
        const currentPendingCount = nodeOutput.pendingApprovals?.length || 0;
        const previouslySent = sentApprovalCount || 0;
        
        if (currentPendingCount > previouslySent) {
          console.log(`[AI Routes] Found ${currentPendingCount - previouslySent} new pending approvals`);
          
          const newApprovals = nodeOutput.pendingApprovals!.slice(previouslySent);
          
          for (const approval of newApprovals) {
            console.log('[AI Routes] Creating pending action:', approval.description);
            
            const action = actionRepo.create(
              id, 
              'write',
              {
                ...approval.toolArgs,
                _toolName: approval.toolName,
                _toolCallId: approval.id  // Store tool call ID for later use
              }
            );

            const actionMessage = `### Proposed Change: ${approval.description}\n\n`;
            let detailedMessage = actionMessage;
            
            if (approval.toolArgs.filePath) {
              detailedMessage += `**File:** \`${approval.toolArgs.filePath}\`\n\n`;
              
              if (approval.toolArgs.oldString && approval.toolArgs.newString) {
                detailedMessage += `**Before:**\n\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.oldString}\n\`\`\`\n\n`;
                detailedMessage += `**After:**\n\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.newString}\n\`\`\``;
              } else if (approval.toolArgs.content) {
                detailedMessage += `\`\`\`${getLanguageFromPath(approval.toolArgs.filePath)}\n${approval.toolArgs.content}\n\`\`\``;
              }
            }
            
            msgRepo.create(id, 'assistant', detailedMessage);
            
            reply.raw.write(`data: ${JSON.stringify({
              type: 'action',
              data: {
                id: action.id,
                conversationId: id,
                type: 'write',  
                status: 'pending',
                description: approval.description,
                reasoning: approval.description,
                payload: approval.toolArgs,
              }
            })}\n\n`);
            console.log('[AI Routes] Sent action event to frontend:', action.id);
          }

          sentApprovalCount = currentPendingCount;
          
          // Save graph state again when pausing for more approvals
          console.log('[AI Routes] Saving graph state for resumption');
          convRepo.saveGraphState(id, {
            decomposedSteps: nodeOutput.decomposedSteps,
            currentStepIndex: nodeOutput.currentStepIndex,
            currentStepPlan: nodeOutput.currentStepPlan,
            codebaseInsights: nodeOutput.codebaseInsights,
            phase: nodeOutput.phase,
            iterationCount: nodeOutput.iterationCount,
            implementedChanges: nodeOutput.implementedChanges,
            messages: nodeOutput.messages, // Save messages with pending tool calls
          });
        }
        
        if (nodeOutput.finalResponse) {
          finalResponse = nodeOutput.finalResponse;
        }
      }

      // Clear state when complete (no pending approvals)
      if (!lastValidState?.pendingApprovals || lastValidState.pendingApprovals.length === 0) {
        console.log('[AI Routes] Clearing graph state (task complete)');
        convRepo.clearGraphState(id);
      }

      if (finalResponse === '') {
        finalResponse = 'I\'ve prepared the changes above for your review.';
      }

      console.log('[AI Routes] Graph continuation completed');
      console.log('[AI Routes] Final response length:', finalResponse.length);

      // Stream the final response
      if (finalResponse) {
        console.log('[AI Routes] Streaming response...');
        const words = finalResponse.split(' ');
        for (const word of words) {
          reply.raw.write(`data: ${JSON.stringify({ type: 'token', data: word + ' ' })}\n\n`);
          await new Promise(resolve => setTimeout(resolve, 30));
        }

        // Save assistant message
        msgRepo.create(id, 'assistant', finalResponse);
      } else {
        console.warn('[AI Routes] No final response from graph!');
        reply.raw.write(`data: ${JSON.stringify({ 
          type: 'error', 
          data: 'No response generated. Check server logs.' 
        })}\n\n`);
      }

      // Send completion
      reply.raw.write(`data: ${JSON.stringify({ type: 'complete', data: null })}\n\n`);
      reply.raw.end();
    } catch (error: any) {
      console.error('[Continue] Error:', error);
      console.error('[Continue] Error stack:', error.stack);
      reply.raw.write(`data: ${JSON.stringify({ type: 'error', data: error.message })}\n\n`);
      reply.raw.end();
    }
  };

  // Register continue endpoint for both GET (EventSource) and POST
  app.get('/api/ai/conversations/:id/continue', handleContinue);
  app.post('/api/ai/conversations/:id/continue', handleContinue);

  // Reject an action 
  app.post('/api/ai/actions/:id/reject', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { reason?: string };
    
    const action = actionRepo.findById(id);
    if (!action) {
      return reply.code(404).send({ error: 'Action not found' });
    }

    actionRepo.updateStatus(id, 'rejected', { reason: body.reason || 'User rejected' });
    return { success: true };
  });
}