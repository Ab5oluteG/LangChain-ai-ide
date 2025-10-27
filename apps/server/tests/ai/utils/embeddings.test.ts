import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { generateEmbedding, generateEmbeddings, semanticSearch } from '../../../src/ai/utils/embeddings.js';
import { EmbeddingRepository } from '../../../src/ai/db/repositories.js';
import { getDatabase, closeDatabase } from '../../../src/ai/db/database.js';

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
    expect(embedding.length).toBe(1536); // text-embedding-ada-002 dimension
  }, 30000);

  it('should generate multiple embeddings at once', async () => {
    const texts = [
      'First test text',
      'Second test text',
      'Third test text'
    ];
    
    const embeddings = await generateEmbeddings(texts);

    expect(Array.isArray(embeddings)).toBe(true);
    expect(embeddings.length).toBe(3);
    
    embeddings.forEach(embedding => {
      expect(embedding).toBeInstanceOf(Float32Array);
      expect(embedding.length).toBe(1536);
    });
  }, 30000);

  it('should generate different embeddings for different texts', async () => {
    const embedding1 = await generateEmbedding('Hello world');
    const embedding2 = await generateEmbedding('Goodbye world');

    // Embeddings should be different
    let isDifferent = false;
    for (let i = 0; i < Math.min(10, embedding1.length); i++) {
      if (Math.abs(embedding1[i] - embedding2[i]) > 0.0001) {
        isDifferent = true;
        break;
      }
    }
    
    expect(isDifferent).toBe(true);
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