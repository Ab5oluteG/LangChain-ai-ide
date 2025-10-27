import { chatCompletion } from '../../utils/llm.js';
import type { AgentStateType } from '../state.js';
import { executeTool, allToolSchemas } from '../tools/index.js';
import { IMPLEMENT_INSTRUCTIONS } from '../../prompts/phase-instructions.js';

const MAX_ITERATIONS = 15;

// Tools that require human approval
const APPROVAL_REQUIRED_TOOLS = ['write_file', 'edit_file', 'delete_file', 'install_dependencies', 'execute_command'];

/**
 * Implement phase: Execute the plan for current step
 */
export async function implementNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[Implement] Starting implementation phase for current step');

  const currentStepIndex = state.currentStepIndex || 0;
  const steps = state.decomposedSteps || [];
  const currentStep = steps[currentStepIndex];
  const currentPlan = state.currentStepPlan;

  if (!currentStep) {
    console.error('[Implement] No current step found');
    return {
      phase: 'implement',
      error: 'No current step to implement',
      finalResponse: 'Implementation error: no current step found',
    };
  }

  console.log(`[Implement] Implementing step ${currentStepIndex + 1}/${steps.length}: ${currentStep.description}`);

  const messages = state.messages || [];
  const pendingApprovals = state.pendingApprovals || [];
  const implementedChanges = state.implementedChanges || [];
  const iterationCount = state.iterationCount || 0;

  // Check if we're waiting for approval
  if (pendingApprovals.length > 0) {
    console.log('[Implement] Waiting for user approval, pausing execution');
    return {
      phase: 'implement',
      messages,
      pendingApprovals,
      implementedChanges,
      finalResponse: '', // Don't set final response yet
      error: null,
    };
  }

  // Check iteration limit
  if (iterationCount >= MAX_ITERATIONS) {
    console.log('[Implement] Max iterations reached for current step');
    
    // Mark step as completed (or failed if no changes)
    const updatedSteps = [...steps];
    updatedSteps[currentStepIndex] = { 
      ...currentStep, 
      status: implementedChanges.length > 0 ? 'completed' : 'failed'
    };
    
    // Check if more steps remain
    if (currentStepIndex + 1 < steps.length) {
      return {
        phase: 'plan', // Move to next step
        decomposedSteps: updatedSteps,
        currentStepIndex: currentStepIndex + 1,
        currentStepPlan: null,
        messages: [],
        implementedChanges: [],
        iterationCount: 0,
        error: null,
      };
    } else {
      const summary = updatedSteps.map((step, idx) => 
        `${idx + 1}. ${step.status === 'completed' ? '✓' : '✗'} ${step.description}`
      ).join('\n');
      
      return {
        phase: 'implement',
        decomposedSteps: updatedSteps,
        finalResponse: `All steps processed:\n\n${summary}`,
        error: null,
      };
    }
  }

  try {
    // Initialize messages if first iteration OR if starting fresh (no tool_calls in messages)
    // This ensures each step starts with fresh context
    const hasToolCalls = messages.some((m: any) => m.role === 'assistant' && m.tool_calls);
    
    if (messages.length === 0 || !hasToolCalls) {
      console.log('[Implement] Initializing fresh messages for step implementation');
      
      // Build summary of completed steps to provide context
      const completedSteps = steps
        .slice(0, currentStepIndex)
        .filter(s => s.status === 'completed')
        .map((s, idx) => `${idx + 1}. ✓ ${s.description}`)
        .join('\n');
      
      const completedStepsContext = completedSteps 
        ? `\n## Previously Completed Steps\n\n${completedSteps}\n\n**Note**: The above steps have already been completed. Do not repeat them.\n`
        : '';
      
      const stepContext = `
## Current Step (${currentStepIndex + 1}/${steps.length})

**Intent**: ${currentStep.intent}
**Description**: ${currentStep.description}
**Relevant Files**: ${currentStep.relevantFiles?.join(', ') || 'None'}
${completedStepsContext}
## Step Plan

${JSON.stringify(currentPlan, null, 2)}

## Overall Request
${state.userMessage}
`;

      messages.length = 0; // Clear any old messages
      messages.push(
        { role: 'system', content: IMPLEMENT_INSTRUCTIONS },
        { 
          role: 'user', 
          content: `Project root: ${state.rootPath}\n${stepContext}\n\nPlease implement this step according to the plan.`
        }
      );
    }

    const response = await chatCompletion(messages, 0.7, allToolSchemas, state.apiKey);

    const assistantMessage: any = {
      role: 'assistant',
      content: response.content || null,
    };

    if (response.toolCalls && response.toolCalls.length > 0) {
      assistantMessage.tool_calls = response.toolCalls;
    }

    messages.push(assistantMessage);

    // If no tool calls, step might be complete
    if (!response.toolCalls || response.toolCalls.length === 0) {
      console.log('[Implement] No tool calls, checking if step is complete');
      
      // Mark current step as completed
      const updatedSteps = [...steps];
      updatedSteps[currentStepIndex] = { ...currentStep, status: 'completed' };
      
      // Check if more steps remain
      if (currentStepIndex + 1 < steps.length) {
        console.log(`[Implement] Step ${currentStepIndex + 1} complete, moving to step ${currentStepIndex + 2}`);
        return {
          phase: 'plan', // Plan next step
          decomposedSteps: updatedSteps,
          currentStepIndex: currentStepIndex + 1,
          currentStepPlan: null,
          messages: [], // Clear messages for fresh start on next step
          implementedChanges: [],
          iterationCount: 0,
          pendingApprovals: [], // Clear pending approvals
          error: null,
        };
      } else {
        // All steps completed
        console.log('[Implement] All steps completed');
        const summary = updatedSteps.map((step, idx) => 
          `${idx + 1}. ✓ ${step.description}`
        ).join('\n');
        
        return {
          phase: 'implement',
          decomposedSteps: updatedSteps,
          finalResponse: `✓ All steps completed successfully:\n\n${summary}`,
          error: null,
        };
      }
    }

    console.log(`[Implement] Executing ${response.toolCalls.length} tool call(s)`);
    
    const newPendingApprovals: any[] = [];
    
    for (const toolCall of response.toolCalls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);
      
      console.log(`[Implement] Calling tool: ${toolName}`, toolArgs);
      
      // Check if tool requires approval
      if (APPROVAL_REQUIRED_TOOLS.includes(toolName)) {
        console.log(`[Implement] Tool ${toolName} requires approval, creating pending action`);
        
        // Create pending approval
        let description: string;
        switch (toolName) {
          case 'write_file':
            description = `Create/write file: ${toolArgs.filePath}`;
            break;
          case 'edit_file':
            description = `Edit file: ${toolArgs.filePath}`;
            break;
          case 'delete_file':
            description = `Delete: ${toolArgs.filePath}`;
            break;
          case 'install_dependencies':
            const pkgs = toolArgs.packages?.join(', ') || 'all dependencies';
            description = `Install (${toolArgs.packageManager}): ${pkgs}`;
            break;
          case 'execute_command':
            description = `Execute: ${toolArgs.command}`;
            break;
          default:
            description = `Execute ${toolName}`;
        }
        
        newPendingApprovals.push({
          id: toolCall.id,
          toolName,
          toolArgs,
          description,
        });
        
        // Track as implemented change
        if (['write_file', 'edit_file', 'delete_file'].includes(toolName)) {
          implementedChanges.push({
            file: toolArgs.filePath,
            action: toolName === 'write_file' ? 'created' : 
                   toolName === 'edit_file' ? 'modified' : 'deleted',
            toolName,
          });
        }
      } else {
        // Execute non-approval tools immediately
        const result = await executeTool(toolName, toolArgs, state.rootPath);
        
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: result.success 
            ? JSON.stringify(result.data, null, 2)
            : `Error: ${result.error}`,
        });
      }
    }

    // If we created pending approvals, return them
    if (newPendingApprovals.length > 0) {
      return {
        phase: 'implement',
        decomposedSteps: steps, // **ADD THIS**
        currentStepIndex, // **ADD THIS** 
        currentStepPlan: currentPlan,
        messages,
        pendingApprovals: [...pendingApprovals, ...newPendingApprovals],
        implementedChanges,
        iterationCount: iterationCount + 1,
        finalResponse: '', // Don't complete yet
        error: null,
      };
    }

    // Continue to next iteration
    return {
      phase: 'implement',
      messages,
      implementedChanges,
      iterationCount: iterationCount + 1,
      finalResponse: '',
      error: null,
    };

  } catch (error: any) {
    console.error('[Implement] Error:', error);
    
    // Mark step as failed
    const updatedSteps = [...steps];
    updatedSteps[currentStepIndex] = { ...currentStep, status: 'failed' };
    
    return {
      phase: 'implement',
      decomposedSteps: updatedSteps,
      messages,
      implementedChanges,
      finalResponse: `Step ${currentStepIndex + 1} failed: ${error.message}`,
      error: error.message,
    };
  }
}