import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { registerAiRoutes } from '../../src/ai/routes.js';
import { getDatabase, closeDatabase } from '../../src/ai/db/database.js';

describe('AI Routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    getDatabase();
    app = Fastify();
    await registerAiRoutes(app);
  });

  afterAll(async () => {
    await app.close();
    closeDatabase();
  });

  it('should create a conversation', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/ai/conversations',
      payload: { rootPath: '/test/project', title: 'Test Chat' }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.conversation).toBeDefined();
    expect(body.conversation.rootPath).toBe('/test/project');
  });

  it('should get a conversation', async () => {
    // Create first
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/ai/conversations',
      payload: { rootPath: '/test/project2' }
    });
    const { conversation } = JSON.parse(createRes.body);

    // Get
    const response = await app.inject({
      method: 'GET',
      url: `/api/ai/conversations/${conversation.id}`
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.conversation.id).toBe(conversation.id);
    expect(body.messages).toBeDefined();
  });

  it('should list conversations by root path', async () => {
    const rootPath = '/test/multi';
    
    await app.inject({
      method: 'POST',
      url: '/api/ai/conversations',
      payload: { rootPath, title: 'Chat 1' }
    });

    await app.inject({
      method: 'POST',
      url: '/api/ai/conversations',
      payload: { rootPath, title: 'Chat 2' }
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/ai/conversations',
      query: { rootPath }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.conversations.length).toBeGreaterThanOrEqual(2);
  });
});