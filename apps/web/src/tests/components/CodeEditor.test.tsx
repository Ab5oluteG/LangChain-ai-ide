import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import CodeEditor from '../../components/CodeEditor';

// Mock Monaco Editor
vi.mock('@monaco-editor/react', () => ({
  default: ({ language, value, path }: any) => (
    <div data-testid="monaco-editor" data-language={language} data-path={path}>
      {value}
    </div>
  ),
}));

describe('CodeEditor Component', () => {
  const mockOnChange = vi.fn();
  const mockOnSave = vi.fn();

  describe('Language detection', () => {
    it('should detect TypeScript from .ts extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="index.ts"
          value="const x: string = 'hello';"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'typescript');
    });

    it('should detect TypeScript from .tsx extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="Component.tsx"
          value="export const App = () => <div>Hello</div>;"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'typescript');
    });

    it('should detect JavaScript from .js extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="script.js"
          value="const x = 'hello';"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'javascript');
    });

    it('should detect JavaScript from .jsx extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="Component.jsx"
          value="export const App = () => <div>Hello</div>;"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'javascript');
    });

    it('should detect JSON from .json extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="package.json"
          value='{"name": "test"}'
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'json');
    });

    it('should detect CSS from .css extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="styles.css"
          value=".class { color: red; }"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'css');
    });

    it('should detect HTML from .html extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="index.html"
          value="<div>Hello</div>"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'html');
    });

    it('should detect Markdown from .md extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="README.md"
          value="# Title"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'markdown');
    });

    it('should detect Shell from .sh extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="script.sh"
          value="#!/bin/bash\necho 'hello'"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'shell');
    });

    it('should detect YAML from .yml extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="config.yml"
          value="name: test"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'yaml');
    });

    it('should detect YAML from .yaml extension', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="config.yaml"
          value="name: test"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'yaml');
    });

    it('should default to plaintext for unknown extensions', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="file.xyz"
          value="some content"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'plaintext');
    });

    it('should default to plaintext when path is null', () => {
      const { getByTestId } = render(
        <CodeEditor
          path={null}
          value="some content"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'plaintext');
    });

    it('should handle files without extensions', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="Dockerfile"
          value="FROM node:18"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'plaintext');
    });

    it('should handle case-insensitive extensions', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="Script.JS"
          value="const x = 1;"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'javascript');
    });

    it('should handle multiple dots in filename', () => {
      const { getByTestId } = render(
        <CodeEditor
          path="config.test.ts"
          value="test('test', () => {})"
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-language', 'typescript');
    });
  });

  describe('Content rendering', () => {
    it('should render the provided value', () => {
      const testContent = 'const x = 42;';
      const { getByTestId } = render(
        <CodeEditor
          path="test.js"
          value={testContent}
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveTextContent(testContent);
    });

    it('should pass the path to Monaco', () => {
      const testPath = 'src/components/Button.tsx';
      const { getByTestId } = render(
        <CodeEditor
          path={testPath}
          value=""
          onChange={mockOnChange}
        />
      );

      const editor = getByTestId('monaco-editor');
      expect(editor).toHaveAttribute('data-path', testPath);
    });
  });

  describe('Props handling', () => {
    it('should accept readOnly prop', () => {
      const { rerender } = render(
        <CodeEditor
          path="test.js"
          value="const x = 1;"
          onChange={mockOnChange}
          readOnly={false}
        />
      );

      rerender(
        <CodeEditor
          path="test.js"
          value="const x = 1;"
          onChange={mockOnChange}
          readOnly={true}
        />
      );

      // Test passes if no errors thrown
      expect(true).toBe(true);
    });

    it('should accept onSave callback', () => {
      render(
        <CodeEditor
          path="test.js"
          value="const x = 1;"
          onChange={mockOnChange}
          onSave={mockOnSave}
        />
      );

      // Test passes if no errors thrown
      expect(true).toBe(true);
    });
  });
});