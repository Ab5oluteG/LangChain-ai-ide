export interface ToolResult {
    success: boolean;
    data?: any;
    error?: string;
  }
  
  export interface ToolCall {
    toolName: string;
    arguments: Record<string, any>;
    result: ToolResult;
    timestamp: number;
  }