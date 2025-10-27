import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool } from '../tools/index.js';
import { UNDERSTAND_INSTRUCTIONS } from '../../prompts/phase-instructions.js';

// Tool schemas for understanding phase (read-only tools)
import { fileToolSchemas } from '../tools/file-tools.js';
import { searchToolSchemas } from '../tools/search-tools.js';

// Filter to only include read-only tools for understanding phase
const understandToolSchemas = [
  ...fileToolSchemas.filter(schema => 
    ['list_directory', 'read_file', 'glob_files'].includes(schema.function.name)
  ),
  ...searchToolSchemas,
];

const MAX_ITERATIONS = 10;

/**
 * Understand phase: Analyze request and gather context
 */
export async function understandNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Understand] Starting understanding phase');

  try {
    const messages: any[] = [
      { role: 'system' as const, content: UNDERSTAND_INSTRUCTIONS },
      { 
        role: 'user' as const, 
        content: `User request: ${state.userMessage}\n\nProject root: ${state.rootPath}` 
      },
    ];

    // Add context from open files
    if (state.openFiles && state.openFiles.length > 0) {
      messages.push({
        role: 'user' as const,
        content: `Currently open files in IDE:\n${state.openFiles.map(f => `- ${f}`).join('\n')}`,
      });
    }

    let iterationCount = 0;
    let context: any = null;

    // Allow agent to use tools to gather context
    while (iterationCount < MAX_ITERATIONS) {
      iterationCount++;
      console.log(`[Understand] Iteration ${iterationCount}/${MAX_ITERATIONS}`);

      const response = await chatCompletion(
        messages,
        0.7,
        understandToolSchemas,
        state.apiKey
      );

      // Add assistant message
      const assistantMessage: any = {
        role: 'assistant',
        content: response.content || null,
      };

      if (response.toolCalls && response.toolCalls.length > 0) {
        assistantMessage.tool_calls = response.toolCalls;
      }

      messages.push(assistantMessage);

      if (!response.toolCalls || response.toolCalls.length === 0) {
        const content = response.content || '';
        
        // Try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            context = JSON.parse(jsonMatch[0]);
            console.log('[Understand] Context extracted:', context);
            break;
          } catch (error) {
            console.error('[Understand] Failed to parse JSON:', error);
            // Continue to allow retry
          }
        }
        
        // If no JSON found, ask for it
        messages.push({
          role: 'user' as const,
          content: 'Please provide your response in the JSON format specified.',
        });
        continue;
      }

      // Execute tools
      console.log(`[Understand] Executing ${response.toolCalls.length} tool call(s)`);
      
      for (const toolCall of response.toolCalls) {
        const toolName = toolCall.function.name;
        const toolArgs = JSON.parse(toolCall.function.arguments);
        
        console.log(`[Understand] Calling tool: ${toolName}`, toolArgs);
        
        const result = await executeTool(toolName, toolArgs, state.rootPath);
        
        messages.push({
          role: 'tool' as any,
          tool_call_id: toolCall.id,
          content: result.success 
            ? JSON.stringify(result.data, null, 2)
            : `Error: ${result.error}`,
        });
      }
    }

    if (!context) {
      console.warn('[Understand] Failed to extract context, using defaults');
      context = {
        intent: 'unknown',
        understanding: state.userMessage,
        relevantFiles: [],
        codebaseInsights: 'Unable to analyze codebase',
      };
    }

    // Ensure all required fields are present
    context.intent = context.intent || 'unknown';
    context.understanding = context.understanding || state.userMessage;
    context.relevantFiles = context.relevantFiles || [];
    context.codebaseInsights = context.codebaseInsights || '';

    // If exploratory/question intent, provide answer directly and skip other phases
    if (context.intent === 'explanation' || 
        context.intent === 'question' || 
        context.intent === 'exploration' ||
        context.intent === 'unknown') {
      console.log('[Understand] Detected question/exploration intent, providing direct answer');
      
      let answer = context.understanding;
      
      if (context.codebaseInsights) {
        answer += `\n\n**Key Insights:**\n${context.codebaseInsights}`;
      }
      
      if (context.relevantFiles && context.relevantFiles.length > 0) {
        answer += `\n\n**Relevant Files:**\n${context.relevantFiles.map((f:string)=> `- ${f}`).join('\n')}`;
      }
      
      return {
        phase: 'understand',
        context,
        finalResponse: answer,
        error: null,
      };
    }

    // Otherwise continue to planning for code changes
    console.log('[Understand] Detected code change intent, proceeding to plan phase');
    return {
      phase: 'plan',
      context,
      messages: [], 
      error: null,
    };

  } catch (error: any) {
    console.error('[Understand] Error:', error);
    return {
      phase: 'understand',
      error: `Understanding phase failed: ${error.message}`,
      finalResponse: 'I encountered an error while analyzing your request. Please try again.',
    };
  }
}

