import { getDatabase } from './database.js';
import { v4 as uuidv4 } from 'uuid';

export interface Conversation {
  id: string;
  rootPath: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
}

export interface PendingAction {
  id: string;
  conversationId: string;
  type: 'write' | 'delete' | 'exec' | 'install';
  payload: any;
  status: 'pending' | 'approved' | 'rejected';
  result?: string;
  createdAt: number;
}

export interface EmbeddingCache {
  id: string;
  rootPath: string;
  filePath: string;
  chunkText: string;
  embedding: Buffer;
  lastModified: number;
}

export class ConversationRepository {
  private db = getDatabase();

  create(rootPath: string, title: string): Conversation {
    const id = uuidv4();
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO conversations (id, root_path, title, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, rootPath, title, now, now);

    return { id, rootPath, title, createdAt: now, updatedAt: now };
  }

  delete(id: string) {
    this.db.prepare(`
      DELETE FROM conversations WHERE id = ?
    `).run(id);
  }

  findById(id: string): Conversation | null {
    const row = this.db.prepare(`
      SELECT id, root_path as rootPath, title, created_at as createdAt, updated_at as updatedAt
      FROM conversations WHERE id = ?
    `).get(id) as Conversation | undefined;

    return row || null;
  }

  findByRootPath(rootPath: string): Conversation[] {
    return this.db.prepare(`
      SELECT id, root_path as rootPath, title, created_at as createdAt, updated_at as updatedAt
      FROM conversations WHERE root_path = ?
      ORDER BY updated_at DESC
    `).all(rootPath) as Conversation[];
  }

  updateTitle(id: string, title: string) {
    this.db.prepare(`
      UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?
    `).run(title, Date.now(), id);
  }

  touch(id: string) {
    this.db.prepare(`
      UPDATE conversations SET updated_at = ? WHERE id = ?
    `).run(Date.now(), id);
  }

  saveGraphState(id: string, state: any) {
    this.db.prepare(`
      UPDATE conversations SET graph_state = ?, updated_at = ? WHERE id = ?
    `).run(JSON.stringify(state), Date.now(), id);
  }

  loadGraphState(id: string): any | null {
    const row = this.db.prepare(`
      SELECT graph_state FROM conversations WHERE id = ?
    `).get(id) as { graph_state: string | null } | undefined;

    if (!row || !row.graph_state) {
      return null;
    }

    try {
      return JSON.parse(row.graph_state);
    } catch (error) {
      console.error('[DB] Failed to parse graph state:', error);
      return null;
    }
  }

  clearGraphState(id: string) {
    this.db.prepare(`
      UPDATE conversations SET graph_state = NULL WHERE id = ?
    `).run(id);
  }
}

export class MessageRepository {
  private db = getDatabase();

  create(conversationId: string, role: Message['role'], content: string): Message {
    const id = uuidv4();
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO messages (id, conversation_id, role, content, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, conversationId, role, content, now);

    return { id, conversationId, role, content, createdAt: now };
  }

  findByConversation(conversationId: string): Message[] {
    return this.db.prepare(`
      SELECT id, conversation_id as conversationId, role, content, created_at as createdAt
      FROM messages WHERE conversation_id = ?
      ORDER BY created_at ASC
    `).all(conversationId) as Message[];
  }
}

export class PendingActionRepository {
  private db = getDatabase();

  create(conversationId: string, type: PendingAction['type'], payload: any): PendingAction {
    const id = uuidv4();
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO pending_actions (id, conversation_id, type, payload, status, created_at)
      VALUES (?, ?, ?, ?, 'pending', ?)
    `).run(id, conversationId, type, JSON.stringify(payload), now);

    return { id, conversationId, type, payload, status: 'pending', createdAt: now };
  }

  findById(id: string): PendingAction | null {
    const row = this.db.prepare(`
      SELECT id, conversation_id as conversationId, type, payload, status, result, created_at as createdAt
      FROM pending_actions WHERE id = ?
    `).get(id) as any;

    if (!row) return null;

    return {
      ...row,
      payload: JSON.parse(row.payload),
      result: row.result ? JSON.parse(row.result) : undefined
    };
  }

  findPendingByConversation(conversationId: string): PendingAction[] {
    const rows = this.db.prepare(`
      SELECT id, conversation_id as conversationId, type, payload, status, result, created_at as createdAt
      FROM pending_actions WHERE conversation_id = ? AND status = 'pending'
      ORDER BY created_at ASC
    `).all(conversationId) as any[];

    return rows.map(row => ({
      ...row,
      payload: JSON.parse(row.payload),
      result: row.result ? JSON.parse(row.result) : undefined
    }));
  }

  findByConversationId(conversationId: string): PendingAction[] {
    const rows = this.db.prepare(`
      SELECT id, conversation_id as conversationId, type, payload, status, result, created_at as createdAt
      FROM pending_actions WHERE conversation_id = ?
      ORDER BY created_at ASC
    `).all(conversationId) as any[];
  
    return rows.map(row => ({
      ...row,
      payload: JSON.parse(row.payload),
      result: row.result ? JSON.parse(row.result) : undefined
    }));
  }

  updateStatus(id: string, status: PendingAction['status'], result?: any) {
    this.db.prepare(`
      UPDATE pending_actions SET status = ?, result = ? WHERE id = ?
    `).run(status, result ? JSON.stringify(result) : null, id);
  }
}

export class EmbeddingRepository {
  private db = getDatabase();

  upsert(rootPath: string, filePath: string, chunkText: string, embedding: Float32Array, lastModified: number) {
    const id = uuidv4();
    const buffer = Buffer.from(embedding.buffer);
    
    this.db.prepare(`
      INSERT INTO embeddings_cache (id, root_path, file_path, chunk_text, embedding, last_modified)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(root_path, file_path, chunk_text) 
      DO UPDATE SET embedding = excluded.embedding, last_modified = excluded.last_modified
    `).run(id, rootPath, filePath, chunkText, buffer, lastModified);
  }

  findByRootPath(rootPath: string): EmbeddingCache[] {
    return this.db.prepare(`
      SELECT id, root_path as rootPath, file_path as filePath, chunk_text as chunkText, embedding, last_modified as lastModified
      FROM embeddings_cache WHERE root_path = ?
    `).all(rootPath) as EmbeddingCache[];
  }

  deleteByFilePath(rootPath: string, filePath: string) {
    this.db.prepare(`
      DELETE FROM embeddings_cache WHERE root_path = ? AND file_path = ?
    `).run(rootPath, filePath);
  }

  deleteByRootPath(rootPath: string) {
    this.db.prepare(`
      DELETE FROM embeddings_cache WHERE root_path = ?
    `).run(rootPath);
  }
}