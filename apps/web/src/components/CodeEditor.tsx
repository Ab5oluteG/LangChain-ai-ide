import Editor, { type OnMount } from '@monaco-editor/react';
import { useMemo, useRef, useEffect } from 'react';

type Props = {
  path: string | null;
  value: string;
  onChange: (v: string) => void;
  readOnly?: boolean;
  onSave?: () => void;
};

function extToLanguage(filePath: string | null) {
  if (!filePath) return 'plaintext';
  const ext = filePath.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts': return 'typescript';
    case 'tsx': return 'typescript';
    case 'js': return 'javascript';
    case 'jsx': return 'javascript';
    case 'json': return 'json';
    case 'css': return 'css';
    case 'scss': return 'scss';
    case 'less': return 'less';
    case 'html': return 'html';
    case 'md': return 'markdown';
    case 'sh': return 'shell';
    case 'bash': return 'shell';
    case 'yml':
    case 'yaml': return 'yaml';
    case 'py': return 'python';
    case 'java': return 'java';
    case 'cpp':
    case 'cc':
    case 'cxx': return 'cpp';
    case 'c': return 'c';
    case 'h':
    case 'hpp': return 'cpp';
    case 'go': return 'go';
    case 'rs': return 'rust';
    case 'rb': return 'ruby';
    case 'php': return 'php';
    case 'sql': return 'sql';
    case 'xml': return 'xml';
    default: return 'plaintext';
  }
}

export default function CodeEditor({ path, value, onChange, readOnly, onSave }: Props) {
  const language = useMemo(() => extToLanguage(path), [path]);
  const onSaveRef = useRef(onSave);

  // Keep the ref updated with the latest onSave callback
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const handleMount: OnMount = (editor, monaco) => {
    // Save on Cmd/Ctrl+S - use ref to get latest callback
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (onSaveRef.current) {
        onSaveRef.current();
      }
    });

    // Better TS experience (optional tweaks)
    monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
      noSemanticValidation: false,
      noSyntaxValidation: false,
    });
    monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
      target: monaco.languages.typescript.ScriptTarget.ESNext,
      allowJs: true,
      allowSyntheticDefaultImports: true,
      jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
      moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
      module: monaco.languages.typescript.ModuleKind.ESNext,
      noEmit: true,
      strict: true,
    });
  };

  return (
    <div style={{ height: '100%', width: '100%', overflow: 'hidden' }}>
      <Editor
        path={path ?? undefined}
        value={value}
        onChange={(v) => onChange(v ?? '')}
        language={language}
        theme="vs-dark"
        options={{
          readOnly: !!readOnly,
          fontSize: 14,
          minimap: { enabled: false },
          wordWrap: 'on',
          smoothScrolling: true,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          renderWhitespace: 'selection',
        }}
        onMount={handleMount}
      />
    </div>
  );
}