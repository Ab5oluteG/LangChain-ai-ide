import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Enhanced response type that includes tool calls
export interface ChatCompletionResponse {
  content: string | null;
  toolCalls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string; // JSON string
    };
  }>;
}

export async function chatCompletion(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  temperature: number = 0.7,
  tools?: any[] // OpenAI tool schemas
): Promise<ChatCompletionResponse> {
  const params: any = {
    model: 'gpt-4-turbo-preview',
    messages,
    temperature,
  };

  // Add tools if provided
  if (tools && tools.length > 0) {
    params.tools = tools;
    params.tool_choice = 'auto';
  }

  const response = await openai.chat.completions.create(params);
  const message = response.choices[0]?.message;

  return {
    content: message?.content || null,
    toolCalls: message?.tool_calls as any, // OpenAI tool calls format
  };
}

export async function streamChatCompletion(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  temperature: number = 0.7
): Promise<AsyncIterable<string>> {
  const stream = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages,
    temperature,
    stream: true,
  });

  async function* generate() {
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  }

  return generate();
}