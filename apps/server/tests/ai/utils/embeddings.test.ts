import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { generateEmbedding, semanticSearch } from '../../../src/ai/utils/embeddings.ts';
import { EmbeddingRepository } from '../../../src/ai/db/repositories.ts';
import { getDatabase, closeDatabase } from '../../../src/ai/db/database.ts';

describe('Embeddings Utils', () => {
  beforeAll(() => {
    getDatabase();
  });

  afterAll(() => {
    closeDatabase();
  });

  it('should generate an embedding vector', async () => {
    const embedding = await generateEmbedding('Test text for embedding');

    expect(embedding).toBeInstanceOf(Float32Array);
    expect(embedding.length).toBeGreaterThan(0);
    expect(embedding.length).toBe(1536); // text-embedding-3-small dimension
  }, 30000);

  it('should perform semantic search', async () => {
    const embRepo = new EmbeddingRepository();
    const testRoot = '/test/semantic-search';

    // Create test embeddings
    const chunks = [
      'function calculateSum(a, b) { return a + b; }',
      'class UserAuthentication { login(username, password) {} }',
      'const API_URL = "https://api.example.com"; fetch(API_URL)',
    ];

    for (let i = 0; i < chunks.length; i++) {
      const embedding = await generateEmbedding(chunks[i]);
      embRepo.upsert(testRoot, `file${i}.ts`, chunks[i], embedding, Date.now());
    }

    // Search for authentication-related code
    const results = await semanticSearch(testRoot, 'user login authentication', 2);

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].similarity).toBeGreaterThan(0);
    expect(results[0].similarity).toBeLessThanOrEqual(1);
    
    // The authentication chunk should rank highest
    expect(results[0].chunkText).toContain('Authentication');

    // Cleanup
    embRepo.deleteByRootPath(testRoot);
  }, 60000); // Longer timeout for multiple API calls
});