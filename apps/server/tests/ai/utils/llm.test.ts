import { describe, it, expect } from 'vitest';
import { chatCompletion, streamChatCompletion } from '../../../src/ai/utils/llm.ts';

describe('LLM Utils', () => {
  it('should complete a chat request', async () => {
    const response = await chatCompletion([
      { role: 'user', content: 'Say "Hello, World!" and nothing else.' }
    ], 0.7);

    expect(response).toBeDefined();
    expect(response.content).toBeDefined();
    expect(response.content?.toLowerCase()).toContain('hello');
  }, 30000); // 30 second timeout for API call

  it('should handle tool calls in response', async () => {
    const tools = [
      {
        type: 'function' as const,
        function: {
          name: 'get_weather',
          description: 'Get weather information',
          parameters: {
            type: 'object',
            properties: {
              location: {
                type: 'string',
                description: 'The city name',
              },
            },
            required: ['location'],
          },
        },
      },
    ];

    const response = await chatCompletion(
      [{ role: 'user', content: 'What is the weather in San Francisco?' }],
      0.7,
      tools
    );

    expect(response).toBeDefined();
    expect(response.content !== null || response.toolCalls !== undefined).toBe(true);
  }, 30000);

  it('should stream chat completion', async () => {
    const chunks: string[] = [];

    for await (const chunk of await streamChatCompletion([
      { role: 'user', content: 'Count from 1 to 3, one number per word.' }
    ], 0.7)) {
      if (chunk) {
        chunks.push(chunk);
      }
    }

    expect(chunks.length).toBeGreaterThan(0);
    
    const fullResponse = chunks.join('');
    expect(fullResponse).toBeDefined();
    expect(fullResponse.length).toBeGreaterThan(0);
  }, 30000);
});