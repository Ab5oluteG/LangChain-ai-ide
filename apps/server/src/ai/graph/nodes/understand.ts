import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool } from '../tools/index.js';
import { UNDERSTAND_INSTRUCTIONS } from '../../prompts/phase-instructions.js';

// Tool schemas for understanding phase (read-only tools + execute_command for checking)
import { fileToolSchemas } from '../tools/file-tools.js';
import { searchToolSchemas } from '../tools/search-tools.js';
import { systemToolSchemas } from '../tools/system-tools.js';

// Filter to only include read-only tools for understanding phase
const understandToolSchemas = [
  ...fileToolSchemas.filter(schema => 
    ['list_directory', 'read_file', 'glob_files'].includes(schema.function.name)
  ),
  ...searchToolSchemas,
  ...systemToolSchemas.filter(schema =>
    schema.function.name === 'execute_command' // Allow execute_command for checking dependencies, versions, etc.
  ),
];

const MAX_ITERATIONS = 10;

/**
 * Understand phase: Analyze request and decompose into steps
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
    let analysisResult: any = null;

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

      // Check if we got a final response (no tool calls)
      if (!response.toolCalls || response.toolCalls.length === 0) {
        const content = response.content || '';
        
        // Try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            analysisResult = JSON.parse(jsonMatch[0]);
            console.log('[Understand] Analysis result extracted:', analysisResult);
            break;
          } catch (error) {
            console.error('[Understand] Failed to parse JSON:', error);
            // Continue to allow retry
          }
        }
        
        // If no JSON found, ask for it
        messages.push({
          role: 'user' as const,
          content: 'Please provide your response in the JSON format specified with decomposed steps.',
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

    if (!analysisResult) {
      console.warn('[Understand] Failed to extract analysis, using defaults');
      analysisResult = {
        overallIntent: state.userMessage,
        steps: [
          {
            stepNumber: 1,
            intent: 'other',
            description: state.userMessage,
            relevantFiles: [],
          }
        ],
        codebaseInsights: 'Unable to analyze codebase',
      };
    }

    // Ensure required fields are present
    analysisResult.overallIntent = analysisResult.overallIntent || state.userMessage;
    analysisResult.steps = analysisResult.steps || [];
    analysisResult.codebaseInsights = analysisResult.codebaseInsights || '';

    // If no steps provided, create a default one
    if (analysisResult.steps.length === 0) {
      analysisResult.steps = [
        {
          stepNumber: 1,
          intent: 'other',
          description: state.userMessage,
          relevantFiles: [],
        }
      ];
    }

    // Normalize steps to ensure all have required fields
    const normalizedSteps = analysisResult.steps.map((step: any, index: number) => ({
      stepNumber: step.stepNumber || index + 1,
      intent: step.intent || 'other',
      description: step.description || state.userMessage,
      relevantFiles: step.relevantFiles || [],
      status: 'pending' as const,
    }));

    console.log(`[Understand] Decomposed into ${normalizedSteps.length} step(s)`);

    // Check if it's a single explanation-only request
    if (normalizedSteps.length === 1 && 
        (normalizedSteps[0].intent === 'explanation' || 
         normalizedSteps[0].intent === 'question')) {
      console.log('[Understand] Detected question/explanation intent, providing direct answer');
      
      // Mark the step as completed
      normalizedSteps[0].status = 'completed';
      
      let answer = analysisResult.overallIntent;
      
      if (normalizedSteps[0].description && normalizedSteps[0].description !== analysisResult.overallIntent) {
        answer = normalizedSteps[0].description;
      }
      
      if (analysisResult.codebaseInsights) {
        answer += `\n\n**Key Insights:**\n${analysisResult.codebaseInsights}`;
      }
      
      if (normalizedSteps[0].relevantFiles && normalizedSteps[0].relevantFiles.length > 0) {
        answer += `\n\n**Relevant Files:**\n${normalizedSteps[0].relevantFiles.map((f: string) => `- ${f}`).join('\n')}`;
      }
      
      return {
        phase: 'understand',
        decomposedSteps: normalizedSteps,
        currentStepIndex: 0,
        codebaseInsights: analysisResult.codebaseInsights,
        finalResponse: answer,
        error: null,
      };
    }

    // Otherwise, set up for step-by-step execution
    console.log('[Understand] Setting up for step-by-step execution');
    console.log(`[Understand] Steps: ${normalizedSteps.map((s: any) => `${s.stepNumber}. ${s.intent}: ${s.description}`).join('; ')}`);
    
    return {
      phase: 'plan', // Move to planning first step
      decomposedSteps: normalizedSteps,
      currentStepIndex: 0, // Start with first step
      codebaseInsights: analysisResult.codebaseInsights,
      context: null, // Clear old context format (not needed with new approach)
      plan: null, // Clear old plan format
      messages: [], // Clear messages for next phase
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