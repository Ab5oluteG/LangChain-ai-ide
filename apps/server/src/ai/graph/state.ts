import { Annotation } from '@langchain/langgraph';
import type { ToolCall } from './tools/index.js';

export interface FileContext {
  path: string;
  content: string;
  relevance: string; // Why this file is relevant
}

export interface SearchResult {
  type: 'ripgrep' | 'semantic';
  filePath: string;
  content: string;
  score?: number;
}

export interface ProposedAction {
  type: 'write' | 'delete' | 'exec' | 'install';
  description: string;
  payload: any;
  reasoning: string;
}

export interface GuardrailIssue {
  severity: 'error' | 'warning';
  message: string;
  suggestion?: string;
}

// Define the state shape for the graph
export const AgentState = Annotation.Root({
  // Core conversation data
  conversationId: Annotation<string>,
  rootPath: Annotation<string>,
  userMessage: Annotation<string>,
  chatHistory: Annotation<Array<{ role: 'user' | 'assistant' | 'system'; content: string }>>,
  
  // Routing and planning
  intent: Annotation<'code' | 'question' | 'clarification' | 'unknown'>,
  needsClarification: Annotation<boolean>,
  clarificationQuestion: Annotation<string | null>,
  
  // Context gathering - NEW FIELDS
  openFiles: Annotation<string[]>, // Paths to files currently open in IDE
  searchResults: Annotation<SearchResult[]>,
  contextFiles: Annotation<FileContext[]>,
  toolCallHistory: Annotation<ToolCall[]>,
  iterationCount: Annotation<number>,
  
  // Code generation
  proposedActions: Annotation<ProposedAction[]>,
  generatedCode: Annotation<string | null>,
  
  // Guardrails
  guardrailIssues: Annotation<GuardrailIssue[]>,
  isSafe: Annotation<boolean>,
  
  // Response
  finalResponse: Annotation<string>,
  shouldWaitForApproval: Annotation<boolean>,
  
  // Error handling
  error: Annotation<string | null>,
});

export type AgentStateType = typeof AgentState.State;