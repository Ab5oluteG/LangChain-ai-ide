import OpenAI from 'openai';
import { EmbeddingRepository } from '../db/repositories.js';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const embeddingRepo = new EmbeddingRepository();

export async function generateEmbedding(text: string): Promise<Float32Array> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
  });

  return new Float32Array(response.data[0].embedding);
}

export async function generateEmbeddings(texts: string[]): Promise<Float32Array[]> {
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: texts,
  });

  return response.data.map(d => new Float32Array(d.embedding));
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SearchResult {
  filePath: string;
  chunkText: string;
  similarity: number;
}

export async function semanticSearch(
  rootPath: string,
  query: string,
  topK: number = 5
): Promise<SearchResult[]> {
  const queryEmbedding = await generateEmbedding(query);
  const cached = embeddingRepo.findByRootPath(rootPath);

  const results = cached.map(cache => {
    const embedding = new Float32Array(cache.embedding.buffer);
    const similarity = cosineSimilarity(queryEmbedding, embedding);
    
    return {
      filePath: cache.filePath,
      chunkText: cache.chunkText,
      similarity,
    };
  });

  return results
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}