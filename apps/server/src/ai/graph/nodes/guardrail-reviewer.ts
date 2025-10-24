import type { AgentStateType, GuardrailIssue } from '../state.js';

const DANGEROUS_PATTERNS = [
  { pattern: /rm\s+-rf\s+\//, message: 'Dangerous: Recursive delete of root directory' },
  { pattern: /(?:password|secret|api[_-]?key|token)\s*[:=]\s*['"][^'"]+['"]/i, message: 'Possible hardcoded secret detected' },
  { pattern: /eval\(|exec\(/i, message: 'Dangerous: Use of eval/exec' },
  { pattern: /process\.env\s*=/, message: 'Dangerous: Overwriting process.env' },
  { pattern: /__import__\(/i, message: 'Dangerous: Dynamic import' },
];

const WARNING_PATTERNS = [
  { pattern: /console\.log\(/i, message: 'Consider removing console.log statements in production' },
  { pattern: /debugger;/i, message: 'Debugger statement should be removed' },
  { pattern: /TODO:|FIXME:/i, message: 'Contains TODO/FIXME comments' },
];

export async function guardrailReviewerNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[GuardrailReviewer] Checking for security and quality issues...');

  const issues: GuardrailIssue[] = [];

  for (const action of state.proposedActions) {
    // Check write actions
    if (action.type === 'write' && action.payload.content) {
      const content = action.payload.content;

      for (const { pattern, message } of DANGEROUS_PATTERNS) {
        if (pattern.test(content)) {
          issues.push({
            severity: 'error',
            message: `${action.payload.path}: ${message}`,
            suggestion: 'Review this change carefully before approving',
          });
        }
      }

      for (const { pattern, message } of WARNING_PATTERNS) {
        if (pattern.test(content)) {
          issues.push({
            severity: 'warning',
            message: `${action.payload.path}: ${message}`,
          });
        }
      }
    }

    // Check exec actions
    if (action.type === 'exec') {
      const cmd = action.payload.cmd;

      if (/rm\s+-rf/i.test(cmd) || /del\s+\/[sf]/i.test(cmd)) {
        issues.push({
          severity: 'error',
          message: `Dangerous delete command: ${cmd}`,
          suggestion: 'Verify the command is safe before running',
        });
      }

      if (/sudo|su\s+/i.test(cmd)) {
        issues.push({
          severity: 'warning',
          message: `Command requires elevated privileges: ${cmd}`,
        });
      }
    }

    // Check delete actions
    if (action.type === 'delete') {
      issues.push({
        severity: 'warning',
        message: `File will be deleted: ${action.payload.path}`,
        suggestion: 'Ensure you have a backup or can recover this file',
      });
    }
  }

  const hasErrors = issues.some(i => i.severity === 'error');
  console.log(`[GuardrailReviewer] Found ${issues.length} issues (${hasErrors ? 'blocking' : 'non-blocking'})`);

  return {
    guardrailIssues: issues,
    isSafe: !hasErrors,
  };
}