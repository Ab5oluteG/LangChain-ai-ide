import { describe, it, expect } from 'vitest';
import { 
  UNDERSTAND_INSTRUCTIONS, 
  PLAN_INSTRUCTIONS, 
  IMPLEMENT_INSTRUCTIONS, 
  getPhaseInstructions 
} from '../../../../src/ai/prompts/phase-instructions.js';

describe('Phase Instructions', () => {
  describe('Understand instructions', () => {
    it('should contain understanding phase guidelines', () => {
      expect(UNDERSTAND_INSTRUCTIONS).toContain('UNDERSTAND phase');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('gather relevant context');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('intent');
    });

    it('should mention available tools', () => {
      expect(UNDERSTAND_INSTRUCTIONS).toContain('list_directory');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('read_file');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('ripgrep_search');
    });

    it('should specify JSON output format', () => {
      expect(UNDERSTAND_INSTRUCTIONS).toContain('JSON');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('relevantFiles');
      expect(UNDERSTAND_INSTRUCTIONS).toContain('understanding');
    });

    it('should prohibit file modifications', () => {
      expect(UNDERSTAND_INSTRUCTIONS).toContain('DO NOT use file modification tools');
    });
  });

  describe('Plan instructions', () => {
    it('should contain planning phase guidelines', () => {
      expect(PLAN_INSTRUCTIONS).toContain('PLAN phase');
      expect(PLAN_INSTRUCTIONS).toContain('implementation plan');
      expect(PLAN_INSTRUCTIONS).toContain('steps');
    });

    it('should require test strategy', () => {
      expect(PLAN_INSTRUCTIONS).toContain('testStrategy');
      expect(PLAN_INSTRUCTIONS).toContain('test');
    });

    it('should mention dependencies', () => {
      expect(PLAN_INSTRUCTIONS).toContain('dependencies');
    });

    it('should specify JSON output format', () => {
      expect(PLAN_INSTRUCTIONS).toContain('JSON');
      expect(PLAN_INSTRUCTIONS).toContain('steps');
      expect(PLAN_INSTRUCTIONS).toContain('action');
      expect(PLAN_INSTRUCTIONS).toContain('files');
    });
  });

  describe('Implement instructions', () => {
    it('should contain implementation guidelines', () => {
      expect(IMPLEMENT_INSTRUCTIONS).toContain('IMPLEMENT phase');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('execute');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('plan');
    });

    it('should emphasize code quality', () => {
      expect(IMPLEMENT_INSTRUCTIONS).toContain('conventions');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('Quality');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('readable');
    });

    it('should require reading before editing', () => {
      expect(IMPLEMENT_INSTRUCTIONS).toContain('read before editing');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('Use `read_file` before `edit_file`');
    });

    it('should explain edit_file requirements', () => {
      expect(IMPLEMENT_INSTRUCTIONS).toContain('oldString must match EXACTLY');
      expect(IMPLEMENT_INSTRUCTIONS).toContain('context');
    });
  });

  describe('Phase instruction retrieval', () => {
    it('should return understand instructions', () => {
      const instructions = getPhaseInstructions('understand');
      expect(instructions).toBe(UNDERSTAND_INSTRUCTIONS);
    });

    it('should return plan instructions', () => {
      const instructions = getPhaseInstructions('plan');
      expect(instructions).toBe(PLAN_INSTRUCTIONS);
    });

    it('should return implement instructions', () => {
      const instructions = getPhaseInstructions('implement');
      expect(instructions).toBe(IMPLEMENT_INSTRUCTIONS);
    });
  });

  describe('Phase progression logic', () => {
    it('should have clear output expectations for each phase', () => {
      // Understand should output context
      expect(UNDERSTAND_INSTRUCTIONS).toContain('context');
      
      // Plan should output plan
      expect(PLAN_INSTRUCTIONS).toContain('plan');
      
      // Implement should output changes
      expect(IMPLEMENT_INSTRUCTIONS).toContain('changes');
    });
  });
});

