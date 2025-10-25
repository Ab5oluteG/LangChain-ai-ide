import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { ConversationRepository, MessageRepository, PendingActionRepository } from './db/repositories.js';
import { createAgentGraph } from './graph/graph.js';
import type { AgentStateType } from './graph/state.js';
import { streamChatCompletion } from './utils/llm.js';

const convRepo = new ConversationRepository();
const msgRepo = new MessageRepository();
const actionRepo = new PendingActionRepository();

export async function registerAiRoutes(app: FastifyInstance) {
  // Create a new conversation
  app.post('/api/ai/conversations', async (req, reply) => {
    const body = req.body as { rootPath: string; title?: string };
    
    if (!body.rootPath) {
      return reply.code(400).send({ error: 'rootPath is required' });
    }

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
  
    // Note: SQLite foreign keys with CASCADE will automatically delete messages and actions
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

    const conversation = convRepo.findById(id);
    if (!conversation) {
      return reply.code(404).send({ error: 'Conversation not found' });
    }

    if (!body.message) {
      return reply.code(400).send({ error: 'message is required' });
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
    const history = msgRepo.findByConversation(id).map(m => ({
      role: m.role,
      content: m.content,
    }));

    const initialState: Partial<AgentStateType> = {
      conversationId: id,
      rootPath: conversation.rootPath,
      userMessage: body.message,
      chatHistory: history,
      openFiles: body.openFiles || [],
      proposedActions: [],
      guardrailIssues: [],
      isSafe: true,
      shouldWaitForApproval: false,
      error: null,
    };

    try {
      // Run the graph
      const graph = createAgentGraph();
      const result = await graph.invoke(initialState);

      // If there are proposed actions, create pending actions
      if (result.proposedActions && result.proposedActions.length > 0) {
        for (const action of result.proposedActions) {
          const pendingAction = actionRepo.create(id, action.type, action.payload);
          
          reply.raw.write(`data: ${JSON.stringify({
            type: 'action',
            data: {
              ...pendingAction,
              description: action.description,
              reasoning: action.reasoning,
            }
          })}\n\n`);
        }
      }

      // Send guardrail issues if any
      if (result.guardrailIssues && result.guardrailIssues.length > 0) {
        reply.raw.write(`data: ${JSON.stringify({
          type: 'guardrails',
          data: result.guardrailIssues
        })}\n\n`);
      }

      // Stream the final response
      if (result.finalResponse) {
        const words = result.finalResponse.split(' ');
        for (const word of words) {
          reply.raw.write(`data: ${JSON.stringify({ type: 'token', data: word + ' ' })}\n\n`);
          await new Promise(resolve => setTimeout(resolve, 50)); // Simulate streaming
        }

        // Save assistant message
        msgRepo.create(id, 'assistant', result.finalResponse);
      }

      // Send completion
      reply.raw.write(`data: ${JSON.stringify({ type: 'complete', data: null })}\n\n`);
      reply.raw.end();

    } catch (error: any) {
      console.error('Graph execution error:', error);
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

  // Approve an action
  app.post('/api/ai/actions/:id/approve', async (req, reply) => {
    const { id } = req.params as { id: string };
    
    const action = actionRepo.findById(id);
    if (!action) {
      return reply.code(404).send({ error: 'Action not found' });
    }

    if (action.status !== 'pending') {
      return reply.code(400).send({ error: 'Action is not pending' });
    }

    // Execute the action
    try {
      const result = await executeAction(action);
      actionRepo.updateStatus(id, 'approved', result);
      return { success: true, result };
    } catch (error: any) {
      actionRepo.updateStatus(id, 'rejected', { error: error.message });
      return reply.code(500).send({ error: 'Action execution failed', details: error.message });
    }
  });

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

// Helper to execute approved actions
async function executeAction(action: any) {
  const { type, payload } = action;

  // Import the existing routes helpers
  const { resolveSafe } = await import('../routes.js');
  const fse = await import('fs-extra');
  const { execa } = await import('execa');

  // Get conversation to find root path
  const conversation = convRepo.findById(action.conversationId);
  if (!conversation) throw new Error('Conversation not found');

  switch (type) {
    case 'write': {
      const { abs } = resolveSafe(conversation.rootPath, payload.path);
      await fse.ensureDir(abs.substring(0, abs.lastIndexOf('/')));
      await fse.writeFile(abs, payload.content, 'utf-8');
      return { success: true, path: payload.path };
    }

    case 'delete': {
      const { abs } = resolveSafe(conversation.rootPath, payload.path);
      await fse.remove(abs);
      return { success: true, path: payload.path };
    }

    case 'exec': {
      const { abs: cwd } = resolveSafe(conversation.rootPath, payload.cwd || '.');
      const result = await execa(payload.cmd, [], {
        cwd,
        shell: true,
        all: true,
      });
      return { exitCode: result.exitCode, output: result.all };
    }

    case 'install': {
      const { abs: cwd } = resolveSafe(conversation.rootPath, payload.cwd || '.');
      const manager = payload.manager || 'pnpm';
      const args = manager === 'pnpm'
        ? ['add', ...(payload.dev ? ['-D'] : []), ...payload.packages]
        : ['install', ...(payload.dev ? ['-D'] : []), ...payload.packages];
      
      const result = await execa(manager, args, { cwd, all: true });
      return { exitCode: result.exitCode, output: result.all };
    }

    default:
      throw new Error(`Unknown action type: ${type}`);
  }
}