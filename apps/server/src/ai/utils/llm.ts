import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface StreamChunk {
  content: string;
  done: boolean;
}

export async function* streamChatCompletion(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature: number = 0.7
): AsyncGenerator<StreamChunk> {
  const stream = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages,
    temperature,
    stream: true,
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content || '';
    const done = chunk.choices[0]?.finish_reason !== null;
    
    if (content) {
      yield { content, done: false };
    }
    
    if (done) {
      yield { content: '', done: true };
    }
  }
}

export async function chatCompletion(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature: number = 0.7
): Promise<string> {
  const response = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages,
    temperature,
  });

  return response.choices[0]?.message?.content || '';
}