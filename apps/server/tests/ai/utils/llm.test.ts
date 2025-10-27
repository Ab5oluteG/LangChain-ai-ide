import { describe, it, expect } from 'vitest';
import { chatCompletion, streamChatCompletion } from '../../../src/ai/utils/llm.js';

describe('LLM Utils', () => {
  it('should complete a chat request', async () => {
    const response = await chatCompletion([
      { role: 'user', content: 'Say "Hello, World!" and nothing else.' }
    ]);

    expect(response).toBeDefined();
    expect(response.content).toBeDefined();
    expect(response.content).not.toBeNull();
    expect(response.content!.toLowerCase()).toContain('hello');
  }, 30000); // 30 second timeout for API call

  it('should complete a chat request with tools', async () => {
    const tools = [
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get the current weather',
          parameters: {
            type: 'object',
            properties: {
              location: { type: 'string', description: 'The city name' }
            },
            required: ['location']
          }
        }
      }
    ];

    const response = await chatCompletion(
      [{ role: 'user', content: 'What is the weather in San Francisco?' }],
      0.7,
      tools
    );

    expect(response).toBeDefined();
    // Response should either have content or tool calls
    expect(response.content !== null || response.toolCalls !== undefined).toBe(true);
  }, 30000);

  it('should stream chat completion', async () => {
    const chunks: string[] = [];

    const stream = await streamChatCompletion([
      { role: 'user', content: 'Count from 1 to 3, one number per word.' }
    ]);

    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBeGreaterThan(0);
    
    const fullResponse = chunks.join('');
    expect(fullResponse).toBeDefined();
    expect(fullResponse.length).toBeGreaterThan(0);
  }, 30000);

  it('should handle system messages', async () => {
    const response = await chatCompletion([
      { role: 'system', content: 'You are a helpful assistant that speaks like a pirate.' },
      { role: 'user', content: 'Say hello.' }
    ]);

    expect(response).toBeDefined();
    expect(response.content).toBeDefined();
    expect(response.content).not.toBeNull();
  }, 30000);

  it('should respect temperature parameter', async () => {
    const response = await chatCompletion(
      [{ role: 'user', content: 'Say "test"' }],
      0.0 // Low temperature for deterministic output
    );

    expect(response).toBeDefined();
    expect(response.content).toBeDefined();
  }, 30000);
});