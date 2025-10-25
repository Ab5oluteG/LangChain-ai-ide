// import { describe, it, expect } from 'vitest';
// import { chatCompletion, streamChatCompletion } from '../../../src/ai/utils/llm.ts';

// describe('LLM Utils', () => {
//   it('should complete a chat request', async () => {
//     const response = await chatCompletion([
//       { role: 'user', content: 'Say "Hello, World!" and nothing else.' }
//     ]);

//     expect(response).toBeDefined();
//     expect(response.toLowerCase()).toContain('hello');
//   }, 30000); // 30 second timeout for API call

//   it('should stream chat completion', async () => {
//     const chunks: string[] = [];
//     let isDone = false;

//     for await (const chunk of streamChatCompletion([
//       { role: 'user', content: 'Count from 1 to 3, one number per word.' }
//     ])) {
//       if (chunk.content) {
//         chunks.push(chunk.content);
//       }
//       if (chunk.done) {
//         isDone = true;
//       }
//     }

//     expect(chunks.length).toBeGreaterThan(0);
//     expect(isDone).toBe(true);
    
//     const fullResponse = chunks.join('');
//     expect(fullResponse).toBeDefined();
//   }, 30000);
// });