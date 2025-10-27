import { Annotation } from '@langchain/langgraph';

// Define the state shape for the multi-phase graph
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

  // 3-phase architecture fields
  phase: Annotation<'understand' | 'plan' | 'implement'>,
  
  // Understanding phase output
  context: Annotation<{
    intent: string;
    relevantFiles: string[];
    understanding: string;
    codebaseInsights: string;
  } | null>,
  
  // Planning phase output
  plan: Annotation<{
    steps: Array<{
      action: string;
      files: string[];
      description: string;
    }>;
    testStrategy: string;
    dependencies: string[];
  } | null>,
  
  // Implementation tracking
  implementedChanges: Annotation<Array<{
    file: string;
    action: 'created' | 'modified' | 'deleted';
    toolName: string;
  }>>,
  
  // Iteration tracking
  iterationCount: Annotation<number>,
  maxIterations: Annotation<number>,
});

export type AgentStateType = typeof AgentState.State;