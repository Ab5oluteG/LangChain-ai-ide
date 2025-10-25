import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType, FileContext, SearchResult } from '../state.js';
import { executeTool, allToolSchemas, type ToolCall } from '../tools/index.js';

const MAX_ITERATIONS = 3;

const CONTEXT_GATHERER_PROMPT = `You are an intelligent code exploration assistant with access to tools for exploring a codebase.

Your goal is to gather relevant context to help answer the user's question or complete their coding task.

Available tools:
- list_directory: Explore project structure
- read_file: Read file contents
- glob_files: Find files by pattern
- ripgrep_search: Search code by text/regex
- semantic_search: Search by meaning (may not always be available)

Strategy:
1. Start broad (list root directory)
2. Read important files like README.md, package.json to understand the project
3. Then narrow down based on the user's question
4. Use multiple tools if needed

You have up to ${MAX_ITERATIONS} iterations to gather context. Use them wisely.`;

export async function dynamicContextGathererNode(
  state: AgentStateType
): Promise<Partial<AgentStateType>> {
  console.log('[DynamicContextGatherer] Starting context gathering...');
  console.log('[DynamicContextGatherer] User message:', state.userMessage);
  console.log('[DynamicContextGatherer] Current iteration:', state.iterationCount || 0);

  const currentIteration = state.iterationCount || 0;
  
  // Check iteration limit
  if (currentIteration >= MAX_ITERATIONS) {
    console.log('[DynamicContextGatherer] Max iterations reached');
    return {
      iterationCount: currentIteration,
    };
  }

  const toolCallHistory = state.toolCallHistory || [];
  const contextFiles: FileContext[] = [...(state.contextFiles || [])];
  const searchResults: SearchResult[] = [...(state.searchResults || [])];

  // Build conversation history with proper OpenAI format
  const messages: any[] = [
    { role: 'system', content: CONTEXT_GATHERER_PROMPT },
  ];

  // Add initial user request
  if (currentIteration === 0) {
    messages.push({
      role: 'user',
      content: `User's request: "${state.userMessage}"\n\nProject root: ${state.rootPath}\n\nGather relevant context to help with this request. Start by exploring the project structure.`
    });
  } else {
    // For subsequent iterations, reconstruct the conversation from toolCallHistory
    messages.push({
      role: 'user',
      content: `User's request: "${state.userMessage}"\n\nProject root: ${state.rootPath}`
    });

    // Add each previous tool interaction as proper messages
    for (const tc of toolCallHistory) {
      // Assistant message with tool call
      messages.push({
        role: 'assistant',
        content: null,
        tool_calls: [{
          id: `call_${Date.now()}_${Math.random()}`,
          type: 'function',
          function: {
            name: tc.toolName,
            arguments: JSON.stringify(tc.arguments)
          }
        }]
      });

      // Tool result message
      messages.push({
        role: 'tool',
        tool_call_id: messages[messages.length - 1].tool_calls[0].id,
        content: tc.result.success 
          ? JSON.stringify(tc.result.data, null, 2)
          : `Error: ${tc.result.error}`
      });
    }

    // Add instruction for next iteration
    messages.push({
      role: 'user',
      content: `Continue gathering context. Iteration ${currentIteration + 1}/${MAX_ITERATIONS}.`
    });
  }

  try {
    const response = await chatCompletion(
      messages, 
      0.3, // Low temperature for consistent tool use
      allToolSchemas // Pass tool schemas
    );

    console.log('[DynamicContextGatherer] LLM response:', response);

    let toolCalls: Array<{ name: string; arguments: any }> = [];

    // Check if LLM returned tool calls
    if (response.toolCalls && response.toolCalls.length > 0) {
      console.log(`[DynamicContextGatherer] LLM requested ${response.toolCalls.length} tool calls`);
      
      // Parse tool calls from OpenAI format
      toolCalls = response.toolCalls.map(tc => ({
        name: tc.function.name,
        arguments: JSON.parse(tc.function.arguments),
      }));
    } else {
      // No more tool calls - we're done
      console.log('[DynamicContextGatherer] No tool calls, context gathering complete');
      return {
        iterationCount: MAX_ITERATIONS, // Force completion
        toolCallHistory,
        contextFiles,
        searchResults,
      };
    }

    // Execute tool calls
    const newToolCalls: ToolCall[] = [];
    for (const toolCall of toolCalls) {
      const result = await executeTool(
        toolCall.name,
        toolCall.arguments,
        state.rootPath
      );

      const call: ToolCall = {
        toolName: toolCall.name,
        arguments: toolCall.arguments,
        result,
        timestamp: Date.now(),
      };

      newToolCalls.push(call);

      // Add successful results to context
      if (result.success && result.data) {
        if (toolCall.name === 'read_file' && result.data.content) {
          contextFiles.push({
            path: result.data.path,
            content: result.data.content,
            relevance: `Retrieved via ${toolCall.name}`,
          });
        } else if (toolCall.name === 'ripgrep_search' && result.data.matches) {
          for (const match of result.data.matches) {
            searchResults.push({
              type: 'ripgrep',
              filePath: match.file,
              content: match.content,
            });
          }
        } else if (toolCall.name === 'semantic_search' && result.data.results) {
          for (const match of result.data.results) {
            searchResults.push({
              type: 'semantic',
              filePath: match.file,
              content: match.content,
              score: match.similarity,
            });
          }
        } else if (toolCall.name === 'list_directory') {
          // Store directory listings as context
          contextFiles.push({
            path: result.data.path || '.',
            content: `Directory contents:\n${result.data.items?.map((i: any) => 
              `${i.type === 'directory' ? '📁' : '📄'} ${i.name}`
            ).join('\n') || ''}`,
            relevance: 'Directory listing',
          });
        } else if (toolCall.name === 'glob_files') {
          // Store glob results
          contextFiles.push({
            path: '.',
            content: `Files matching "${result.data.pattern}":\n${result.data.files?.join('\n') || ''}`,
            relevance: 'File pattern search',
          });
        }
      }
    }

    console.log(`[DynamicContextGatherer] Executed ${newToolCalls.length} tools`);
    console.log(`[DynamicContextGatherer] Total context files: ${contextFiles.length}`);
    console.log(`[DynamicContextGatherer] Total search results: ${searchResults.length}`);

    return {
      iterationCount: currentIteration + 1,
      toolCallHistory: [...toolCallHistory, ...newToolCalls],
      contextFiles,
      searchResults,
    };

  } catch (error: any) {
    console.error('[DynamicContextGatherer] Error:', error);
    return {
      iterationCount: currentIteration + 1,
      error: `Context gathering failed: ${error.message}`,
    };
  }
}