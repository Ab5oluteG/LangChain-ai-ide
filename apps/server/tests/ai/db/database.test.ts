import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDatabase, closeDatabase } from '../../../src/ai/db/database.ts';
import { ConversationRepository, MessageRepository, PendingActionRepository } from '../../../src/ai/db/repositories.ts';

describe('Database Layer', () => {
  beforeAll(() => {
    getDatabase();
  });

  afterAll(() => {
    closeDatabase();
  });

  describe('ConversationRepository', () => {
    it('should create a conversation', () => {
      const convRepo = new ConversationRepository();
      const conv = convRepo.create('/test/path', 'Test Conversation');

      expect(conv).toBeDefined();
      expect(conv.id).toBeDefined();
      expect(conv.rootPath).toBe('/test/path');
      expect(conv.title).toBe('Test Conversation');
      expect(conv.createdAt).toBeGreaterThan(0);
    });

    it('should find conversation by id', () => {
      const convRepo = new ConversationRepository();
      const conv = convRepo.create('/test/path2', 'Test Conversation 2');
      
      const found = convRepo.findById(conv.id);
      expect(found).toBeDefined();
      expect(found?.id).toBe(conv.id);
      expect(found?.title).toBe('Test Conversation 2');
    });

    it('should find conversations by root path', () => {
      const convRepo = new ConversationRepository();
      const rootPath = '/test/multi-conv';
      
      convRepo.create(rootPath, 'Conv 1');
      convRepo.create(rootPath, 'Conv 2');
      
      const conversations = convRepo.findByRootPath(rootPath);
      expect(conversations.length).toBeGreaterThanOrEqual(2);
      expect(conversations.every(c => c.rootPath === rootPath)).toBe(true);
    });

    it('should update conversation title', () => {
      const convRepo = new ConversationRepository();
      const conv = convRepo.create('/test/update', 'Original Title');
      
      convRepo.updateTitle(conv.id, 'New Title');
      
      const updated = convRepo.findById(conv.id);
      expect(updated?.title).toBe('New Title');
    });
  });

  describe('MessageRepository', () => {
    it('should create a message', () => {
      const convRepo = new ConversationRepository();
      const msgRepo = new MessageRepository();
      
      const conv = convRepo.create('/test/msg', 'Message Test');
      const msg = msgRepo.create(conv.id, 'user', 'Hello, AI!');

      expect(msg).toBeDefined();
      expect(msg.id).toBeDefined();
      expect(msg.conversationId).toBe(conv.id);
      expect(msg.role).toBe('user');
      expect(msg.content).toBe('Hello, AI!');
    });

    it('should retrieve messages by conversation', () => {
      const convRepo = new ConversationRepository();
      const msgRepo = new MessageRepository();
      
      const conv = convRepo.create('/test/msgs', 'Messages Test');
      msgRepo.create(conv.id, 'user', 'Message 1');
      msgRepo.create(conv.id, 'assistant', 'Message 2');
      msgRepo.create(conv.id, 'user', 'Message 3');

      const messages = msgRepo.findByConversation(conv.id);
      expect(messages.length).toBe(3);
      expect(messages[0].content).toBe('Message 1');
      expect(messages[1].content).toBe('Message 2');
      expect(messages[2].content).toBe('Message 3');
    });
  });

  describe('PendingActionRepository', () => {
    it('should create a pending action', () => {
      const convRepo = new ConversationRepository();
      const actionRepo = new PendingActionRepository();
      
      const conv = convRepo.create('/test/action', 'Action Test');
      const action = actionRepo.create(conv.id, 'write', { 
        path: 'test.ts', 
        content: 'console.log("hi");' 
      });

      expect(action).toBeDefined();
      expect(action.id).toBeDefined();
      expect(action.type).toBe('write');
      expect(action.status).toBe('pending');
      expect(action.payload.path).toBe('test.ts');
    });

    it('should find pending actions by conversation', () => {
      const convRepo = new ConversationRepository();
      const actionRepo = new PendingActionRepository();
      
      const conv = convRepo.create('/test/actions', 'Actions Test');
      actionRepo.create(conv.id, 'write', { path: 'file1.ts', content: 'x' });
      actionRepo.create(conv.id, 'delete', { path: 'file2.ts' });

      const pending = actionRepo.findPendingByConversation(conv.id);
      expect(pending.length).toBe(2);
      expect(pending.every(a => a.status === 'pending')).toBe(true);
    });

    it('should update action status', () => {
      const convRepo = new ConversationRepository();
      const actionRepo = new PendingActionRepository();
      
      const conv = convRepo.create('/test/status', 'Status Test');
      const action = actionRepo.create(conv.id, 'exec', { cmd: 'npm test' });

      actionRepo.updateStatus(action.id, 'approved', { exitCode: 0 });

      const updated = actionRepo.findById(action.id);
      expect(updated?.status).toBe('approved');
      expect(updated?.result).toEqual({ exitCode: 0 });
    });

    it('should find action by id', () => {
      const convRepo = new ConversationRepository();
      const actionRepo = new PendingActionRepository();
      
      const conv = convRepo.create('/test/find-id', 'Find ID Test');
      const action = actionRepo.create(conv.id, 'install', { 
        packageManager: 'npm',
        packages: ['express']
      });

      const found = actionRepo.findById(action.id);
      expect(found).toBeDefined();
      expect(found?.id).toBe(action.id);
      expect(found?.type).toBe('install');
      expect(found?.payload.packageManager).toBe('npm');
    });

    it('should return null for non-existent action', () => {
      const actionRepo = new PendingActionRepository();
      const found = actionRepo.findById('non-existent-id');

      expect(found).toBeNull();
    });

    it('should not return approved/rejected actions as pending', () => {
      const convRepo = new ConversationRepository();
      const actionRepo = new PendingActionRepository();
      
      const conv = convRepo.create('/test/status-filter', 'Status Filter Test');
      const action1 = actionRepo.create(conv.id, 'write', { path: 'file1.ts', content: 'x' });
      const action2 = actionRepo.create(conv.id, 'write', { path: 'file2.ts', content: 'y' });
      
      // Approve one action
      actionRepo.updateStatus(action1.id, 'approved');

      const pending = actionRepo.findPendingByConversation(conv.id);
      expect(pending.length).toBe(1);
      expect(pending[0].id).toBe(action2.id);
    });
  });

  describe('ConversationRepository - Additional Tests', () => {
    it('should delete a conversation', () => {
      const convRepo = new ConversationRepository();
      const conv = convRepo.create('/test/delete', 'Delete Test');

      convRepo.delete(conv.id);

      const found = convRepo.findById(conv.id);
      expect(found).toBeNull();
    });

    it('should touch conversation to update timestamp', () => {
      const convRepo = new ConversationRepository();
      const conv = convRepo.create('/test/touch', 'Touch Test');
      
      const initialTimestamp = conv.updatedAt;
      
      // Wait a bit to ensure timestamp changes
      setTimeout(() => {
        convRepo.touch(conv.id);
        
        const updated = convRepo.findById(conv.id);
        expect(updated?.updatedAt).toBeGreaterThan(initialTimestamp);
      }, 10);
    });

    it('should return null for non-existent conversation', () => {
      const convRepo = new ConversationRepository();
      const found = convRepo.findById('non-existent-id');

      expect(found).toBeNull();
    });

    it('should return empty array for root path with no conversations', () => {
      const convRepo = new ConversationRepository();
      const conversations = convRepo.findByRootPath('/test/empty-path-' + Date.now());

      expect(conversations).toEqual([]);
    });
  });

  describe('MessageRepository - Additional Tests', () => {
    it('should return empty array for conversation with no messages', () => {
      const convRepo = new ConversationRepository();
      const msgRepo = new MessageRepository();
      
      const conv = convRepo.create('/test/no-msgs', 'No Messages Test');
      const messages = msgRepo.findByConversation(conv.id);

      expect(messages).toEqual([]);
    });

    it('should order messages by creation time', () => {
      const convRepo = new ConversationRepository();
      const msgRepo = new MessageRepository();
      
      const conv = convRepo.create('/test/order', 'Order Test');
      
      const msg1 = msgRepo.create(conv.id, 'user', 'First');
      const msg2 = msgRepo.create(conv.id, 'assistant', 'Second');
      const msg3 = msgRepo.create(conv.id, 'user', 'Third');

      const messages = msgRepo.findByConversation(conv.id);
      
      expect(messages[0].content).toBe('First');
      expect(messages[1].content).toBe('Second');
      expect(messages[2].content).toBe('Third');
      expect(messages[0].createdAt).toBeLessThanOrEqual(messages[1].createdAt);
      expect(messages[1].createdAt).toBeLessThanOrEqual(messages[2].createdAt);
    });
  });
});