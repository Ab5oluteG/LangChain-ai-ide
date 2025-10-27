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
 * Plan phase: Create implementation plan for current step
 */
export async function planNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Plan] Starting planning phase for current step');

  const currentStepIndex = state.currentStepIndex || 0;
  const steps = state.decomposedSteps || [];
  
  if (currentStepIndex >= steps.length) {
    console.log('[Plan] All steps completed');
    const summary = steps.map((step, idx) => 
      `${idx + 1}. ✓ ${step.description}`
    ).join('\n');
    
    return {
      phase: 'plan',
      finalResponse: `✓ All steps completed successfully:\n\n${summary}`,
      error: null,
    };
  }

  const currentStep = steps[currentStepIndex];
  console.log(`[Plan] Planning step ${currentStepIndex + 1}/${steps.length}: ${currentStep.description}`);
  console.log(`[Plan] Step intent: ${currentStep.intent}`);

  // Mark step as planning
  const updatedSteps = [...steps];
  updatedSteps[currentStepIndex] = { ...currentStep, status: 'planning' };

  try {
    // Build context for this specific step
    const stepContext = `
## Current Step (${currentStepIndex + 1}/${steps.length})

**Intent**: ${currentStep.intent}
**Description**: ${currentStep.description}
**Relevant Files**: ${currentStep.relevantFiles?.join(', ') || 'None identified'}

## Overall Request
${state.userMessage}

## Codebase Insights
${state.codebaseInsights || 'None available'}
`;

    const messages: any[] = [
      { role: 'system' as const, content: PLAN_INSTRUCTIONS },
      { 
        role: 'user' as const, 
        content: `Project root: ${state.rootPath}\n${stepContext}\n\nPlease create a focused plan for this specific step only.` 
      },
    ];

    let iterationCount = 0;
    let stepPlan: any = null;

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
            stepPlan = JSON.parse(jsonMatch[0]);
            console.log('[Plan] Step plan extracted:', stepPlan);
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

    if (!stepPlan) {
      console.warn('[Plan] Failed to extract plan, creating default based on intent');
      
      // Create a sensible default plan based on step intent
      switch (currentStep.intent) {
        case 'command_execution':
          stepPlan = {
            action: 'execute',
            command: currentStep.description,
            description: currentStep.description,
            timeout: 30000,
          };
          break;
        
        case 'dependency_install':
          stepPlan = {
            action: 'install',
            packageManager: 'npm', // Default, should be detected
            packages: [],
            description: currentStep.description,
          };
          break;
        
        default:
          stepPlan = {
            action: 'modify',
            files: currentStep.relevantFiles || [],
            description: currentStep.description,
          };
      }
    }

    // Ensure required fields are present
    stepPlan.action = stepPlan.action || 'modify';
    stepPlan.description = stepPlan.description || currentStep.description;

    console.log(`[Plan] Plan for step ${currentStepIndex + 1} complete:`, stepPlan);

    // Move to implementation
    return {
      phase: 'implement',
      decomposedSteps: updatedSteps,
      currentStepPlan: stepPlan,
      messages: [], // Reset messages for next phase
      error: null,
    };

  } catch (error: any) {
    console.error('[Plan] Error:', error);
    updatedSteps[currentStepIndex] = { ...currentStep, status: 'failed' };
    
    return {
      phase: 'plan',
      decomposedSteps: updatedSteps,
      error: `Planning failed for step ${currentStepIndex + 1}: ${error.message}`,
      finalResponse: `Failed to plan step ${currentStepIndex + 1}: ${currentStep.description}. Error: ${error.message}`,
    };
  }
}