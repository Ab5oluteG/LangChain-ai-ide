import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool } from '../tools/index.js';
import { PLAN_INSTRUCTIONS } from '../../prompts/phase-instructions.js';

// Tool schemas for planning phase (read-only tools)
import { fileToolSchemas } from '../tools/file-tools.js';
import { searchToolSchemas } from '../tools/search-tools.js';

// Filter to only include read-only tools for planning phase
const planToolSchemas = [
  ...fileToolSchemas.filter(schema => 
    ['list_directory', 'read_file', 'glob_files'].includes(schema.function.name)
  ),
  ...searchToolSchemas,
];

const MAX_ITERATIONS = 10;

/**
 * Plan phase: Create implementation plan
 */
export async function planNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Plan] Starting planning phase');

  try {
    // Build context message from understanding phase
    const contextSummary = state.context
      ? `
## Understanding from Previous Phase

**Intent**: ${state.context.intent}

**Understanding**: ${state.context.understanding}

**Relevant Files**: ${state.context.relevantFiles.join(', ') || 'None identified'}

**Codebase Insights**: ${state.context.codebaseInsights}
`
      : '';

    const messages: any[] = [
      { role: 'system' as const, content: PLAN_INSTRUCTIONS },
      { 
        role: 'user' as const, 
        content: `User request: ${state.userMessage}\n\nProject root: ${state.rootPath}\n${contextSummary}` 
      },
    ];

    let iterationCount = 0;
    let plan: any = null;

    // Allow agent to gather additional context if needed
    while (iterationCount < MAX_ITERATIONS) {
      iterationCount++;
      console.log(`[Plan] Iteration ${iterationCount}/${MAX_ITERATIONS}`);

      const response = await chatCompletion(
        messages,
        0.7,
        planToolSchemas,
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

      // Check if we got the final JSON response
      if (!response.toolCalls || response.toolCalls.length === 0) {
        const content = response.content || '';
        
        // Try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            plan = JSON.parse(jsonMatch[0]);
            console.log('[Plan] Plan extracted:', plan);
            break;
          } catch (error) {
            console.error('[Plan] Failed to parse JSON:', error);
            // Continue to allow retry
          }
        }
        
        // If no JSON found, ask for it
        messages.push({
          role: 'user' as const,
          content: 'Please provide your plan in the JSON format specified.',
        });
        continue;
      }

      // Execute tools (for additional context gathering)
      console.log(`[Plan] Executing ${response.toolCalls.length} tool call(s)`);
      
      for (const toolCall of response.toolCalls) {
        const toolName = toolCall.function.name;
        const toolArgs = JSON.parse(toolCall.function.arguments);
        
        console.log(`[Plan] Calling tool: ${toolName}`, toolArgs);
        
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

    if (!plan) {
      console.warn('[Plan] Failed to extract plan, using defaults');
      plan = {
        steps: [
          {
            action: 'modify',
            files: state.context?.relevantFiles || [],
            description: state.userMessage,
          },
        ],
        testStrategy: 'Manual testing required',
        dependencies: [],
      };
    }

    // Ensure all required fields are present
    plan.steps = plan.steps || [];
    plan.testStrategy = plan.testStrategy || 'No specific test strategy';
    plan.dependencies = plan.dependencies || [];

    const isReadOnly = plan.steps.every((step: any) => 
      step.action === 'read' || step.action === 'explore'
    );
    
    if (isReadOnly) {
      // For exploratory tasks, provide answer directly
      return {
        phase: 'plan',
        plan,
        messages: [],
        finalResponse: `Based on my analysis:\n\n${state.context?.understanding || ''}\n\n${state.context?.codebaseInsights || ''}`,
        error: null,
      };
    }
    return {
      phase: 'implement',
      plan,
      messages: [], // Reset messages for next phase
      error: null,
    };

  } catch (error: any) {
    console.error('[Plan] Error:', error);
    return {
      phase: 'plan',
      error: `Planning phase failed: ${error.message}`,
      finalResponse: 'I encountered an error while planning the implementation. Please try again.',
    };
  }
}

