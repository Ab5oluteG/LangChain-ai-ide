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

  // Multi-step execution tracking
  decomposedSteps: Annotation<Array<{
    stepNumber: number;
    intent: string; // 'feature', 'bugfix', 'dependency_install', 'command_execution', etc.
    description: string;
    status: 'pending' | 'planning' | 'implementing' | 'completed' | 'failed';
    relevantFiles?: string[];
  }>>,
  
  currentStepIndex: Annotation<number>, // Which step we're currently on
  
  // Per-step plan (instead of single plan for everything)
  currentStepPlan: Annotation<{
    action: string;
    files: string[];
    description: string;
    command?: string;
  } | null>,

  // Codebase insights from understanding phase
  codebaseInsights: Annotation<string>,
  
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