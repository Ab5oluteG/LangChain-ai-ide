import { Annotation } from '@langchain/langgraph';

// Define the state shape for the simplified graph
export const AgentState = Annotation.Root({
  // Core conversation data
  conversationId: Annotation<string>,
  rootPath: Annotation<string>,
  userMessage: Annotation<string>,
  chatHistory: Annotation<Array<{ role: 'user' | 'assistant' | 'system'; content: string }>>,
  
  // Open files context (from IDE)
  openFiles: Annotation<string[]>,
  
  // OpenAI API key
  apiKey: Annotation<string>,
  
  // Agent execution
  messages: Annotation<any[]>, // LangChain messages for agent execution

  pendingApprovals: Annotation<Array<{
    id: string;
    toolName: string;
    toolArgs: any;
    description: string;
  }>>,
  
  // Final output
  finalResponse: Annotation<string>,
  
  // Error handling
  error: Annotation<string | null>,
});

export type AgentStateType = typeof AgentState.State;