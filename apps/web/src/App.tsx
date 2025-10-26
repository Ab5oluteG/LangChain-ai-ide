import { useEffect, useState } from 'react';
import { fsApi, rootsApi } from './api';
import TerminalView from './terminal';
import CodeEditor from './components/CodeEditor';
import FileTree from './components/FileTree.tsx';
import ResizablePanel from './components/ResizablePanel';
import AiPanel from './components/ai/AiPanel';

const RECENT_KEY = 'ide_recent_roots';

function loadRecents(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}
function saveRecents(list: string[]) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(Array.from(new Set(list)).slice(0, 6)));
}

type OpenFile = {
  path: string;
  savedContent: string;
  currentContent: string;
  isDirty: boolean;
};

export default function App() {
  const [treeVersion, setTreeVersion] = useState(0);
  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [currentDir, setCurrentDir] = useState<string>('');
  const [root, setRoot] = useState<string>('');
  const [recents, setRecents] = useState<string[]>(loadRecents());
  const [suggestedRoots, setSuggestedRoots] = useState<string[]>([]);
  const [rootInput, setRootInput] = useState('');

  const activeFile = openFiles.find(f => f.path === activeFilePath);

  useEffect(() => {
    rootsApi.list().then(r => setSuggestedRoots(r.roots));
  }, []);

  const setActiveRoot = async (newRoot: string) => {
    const normalized = newRoot.replace(/\/+$/, '');
    setRoot(normalized);
    const next = [normalized, ...recents.filter(r => r !== normalized)];
    setRecents(next);
    saveRecents(next);
    setActiveFilePath(null);
    setOpenFiles([]);
    refreshTree();
  };

  const tryOpenRoot = async () => {
    const val = rootInput.trim();
    if (!val) return;
    try {
      await fsApi.stat(val, '.');
      await setActiveRoot(val);
    } catch (e: any) {
      alert(e?.message ?? 'Failed to open folder');
    }
  };

  const refreshTree = () => setTreeVersion(v => v + 1);

  const reloadOpenFiles = async () => {
    if (!root || openFiles.length === 0) return;
    
    try {
      // Reload all open files from disk
      const updatedFiles = await Promise.all(
        openFiles.map(async (file) => {
          try {
            const { content } = await fsApi.read(root, file.path);
            // If the file hasn't been modified by the user (not dirty), update it
            // If it's dirty, keep the user's changes
            if (!file.isDirty) {
              return {
                ...file,
                savedContent: content,
                currentContent: content,
              };
            }
            return file;
          } catch (err) {
            // If file doesn't exist anymore, keep the current state
            console.warn(`Failed to reload file ${file.path}:`, err);
            return file;
          }
        })
      );
      
      setOpenFiles(updatedFiles);
      console.log('Reloaded open files from disk');
    } catch (err: any) {
      console.error('Failed to reload open files:', err);
    }
  };

  const save = async () => {
    if (!activeFile || !root) return;
    try {
      await fsApi.write(root, activeFile.path, activeFile.currentContent);
      // Update the file to mark it as saved
      setOpenFiles(prev => prev.map(f => 
        f.path === activeFile.path 
          ? { ...f, savedContent: f.currentContent, isDirty: false }
          : f
      ));
      console.log('File saved:', activeFile.path);
    } catch (err: any) {
      alert(`Failed to save: ${err.message}`);
    }
  };

  const openFile = async (filePath: string) => {
    // Check if already open
    const existing = openFiles.find(f => f.path === filePath);
    if (existing) {
      setActiveFilePath(filePath);
      return;
    }

    // Load from disk
    try {
      const { content } = await fsApi.read(root, filePath);
      const newFile: OpenFile = {
        path: filePath,
        savedContent: content,
        currentContent: content,
        isDirty: false
      };
      setOpenFiles(prev => [...prev, newFile]);
      setActiveFilePath(filePath);
    } catch (err: any) {
      alert(`Failed to open file: ${err.message}`);
    }
  };

  const closeFile = (filePath: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    const file = openFiles.find(f => f.path === filePath);
    if (file?.isDirty) {
      if (!confirm(`"${file.path}" has unsaved changes. Close anyway?`)) {
        return;
      }
    }

    setOpenFiles(prev => prev.filter(f => f.path !== filePath));
    
    // If closing active file, switch to another
    if (activeFilePath === filePath) {
      const remaining = openFiles.filter(f => f.path !== filePath);
      setActiveFilePath(remaining.length > 0 ? remaining[0].path : null);
    }
  };

  const updateFileContent = (content: string) => {
    if (!activeFilePath) return;
    setOpenFiles(prev => prev.map(f =>
      f.path === activeFilePath
        ? { ...f, currentContent: content, isDirty: content !== f.savedContent }
        : f
    ));
  };

  const createNewFile = async () => {
    if (!root) return;
    const prefix = currentDir ? `${currentDir}/` : '';
    const fileName = prompt(`Enter file name:`, prefix);
    if (!fileName) return;
    
    try {
      await fsApi.write(root, fileName, '');
      refreshTree();
      openFile(fileName);
    } catch (err: any) {
      alert(`Failed to create file: ${err.message}`);
    }
  };

  const createNewFolder = async () => {
    if (!root) return;
    const prefix = currentDir ? `${currentDir}/` : '';
    const folderName = prompt(`Enter folder name:`, prefix);
    if (!folderName) return;
    
    try {
      await fsApi.mkdir(root, folderName);
      refreshTree();
    } catch (err: any) {
      alert(`Failed to create folder: ${err.message}`);
    }
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeFile && root) {
          save();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeFile, root]);

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden', margin: 0, padding: 0, backgroundColor: '#1e1e1e' }}>
      <ResizablePanel direction="horizontal" initialSize={280} minSize={200} maxSizeOffset={200}>
        {/* Left Sidebar - File Tree */}
        <div style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          height: '100%', 
          backgroundColor: '#252526',
          overflow: 'hidden'
        }}>
          {/* Header */}
          <div style={{ 
            padding: '12px', 
            borderBottom: '1px solid #3e3e42',
            flexShrink: 0,
            backgroundColor: '#252526'
          }}>
            <div style={{ marginBottom: 8 }}>
              <label style={{ fontSize: 11, color: '#cccccc', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Project Root
              </label>
            </div>
            
            <select
              value={root}
              onChange={(e) => setActiveRoot(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                fontSize: 12,
                border: '1px solid #3e3e42',
                borderRadius: 4,
                backgroundColor: '#3c3c3c',
                color: '#cccccc',
                marginBottom: 8
              }}
            >
              <option value="" disabled>Select a folder…</option>
              {recents.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              {suggestedRoots
                .filter((r) => !recents.includes(r))
                .map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
            </select>

            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="text"
                placeholder="Path to project"
                value={rootInput}
                onChange={(e) => setRootInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') tryOpenRoot();
                }}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  fontSize: 12,
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                  backgroundColor: '#3c3c3c',
                  color: '#cccccc',
                  minWidth: 0
                }}
              />
              <button 
                onClick={tryOpenRoot} 
                disabled={!rootInput.trim()}
                style={{
                  padding: '6px 12px',
                  fontSize: 12,
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                  backgroundColor: '#0e639c',
                  color: '#ffffff',
                  cursor: rootInput.trim() ? 'pointer' : 'not-allowed',
                  opacity: rootInput.trim() ? 1 : 0.5,
                  flexShrink: 0
                }}
              >
                Open
              </button>
            </div>
          </div>

          {/* Actions Bar */}
          {root && (
            <div style={{ 
              padding: '8px 12px', 
              borderBottom: '1px solid #3e3e42',
              display: 'flex',
              gap: 4,
              flexShrink: 0,
              backgroundColor: '#252526'
            }}>
              <button 
                onClick={createNewFile}
                style={{
                  padding: '4px 8px',
                  fontSize: 11,
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                  backgroundColor: '#3c3c3c',
                  color: '#cccccc',
                  cursor: 'pointer',
                  flex: 1
                }}
                title="Create new file"
              >
                📄 New File
              </button>
              <button 
                onClick={createNewFolder}
                style={{
                  padding: '4px 8px',
                  fontSize: 11,
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                  backgroundColor: '#3c3c3c',
                  color: '#cccccc',
                  cursor: 'pointer',
                  flex: 1
                }}
                title="Create new folder"
              >
                📁 New Folder
              </button>
            </div>
          )}

          {/* Current Path Display */}
          {root && (
            <div style={{ 
              padding: '8px 12px', 
              fontSize: 11, 
              color: '#8c8c8c',
              borderBottom: '1px solid #3e3e42',
              overflow: 'hidden',
              flexShrink: 0,
              backgroundColor: '#252526'
            }}>
              <div style={{ fontWeight: 600, marginBottom: 2, color: '#cccccc' }}>Root:</div>
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {root}
              </div>
            </div>
          )}

          {/* File Tree */}
          <div style={{ flex: 1, overflow: 'auto', padding: '8px 0', backgroundColor: '#252526' }}>
            {root ? (
              <FileTree
                root={root}
                version={treeVersion}
                selectedPath={activeFilePath}
                currentDir={currentDir}
                onOpenFile={openFile}
                onSelectDir={setCurrentDir}
                onRefresh={refreshTree}
              />
            ) : (
              <div style={{ padding: '12px', fontSize: 12, color: '#8c8c8c', textAlign: 'center' }}>
                Choose a project root to begin
              </div>
            )}
          </div>
        </div>
        {/* Middle & Right - Editor/Terminal + AI Panel */}
        <ResizablePanel direction="horizontal" initialSize={600} minSize={400} maxSizeOffset={300}>
          
          {/* Right Side - Editor and Terminal */}
          <ResizablePanel direction="vertical" initialSize={500} minSize={200} maxSizeOffset={200}>
            {/* Editor */}
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              height: '100%',
              backgroundColor: '#1e1e1e',
              overflow: 'hidden'
            }}>
              {/* Tab Bar */}
              <div style={{
                display: 'flex',
                backgroundColor: '#2d2d30',
                borderBottom: '1px solid #3e3e42',
                overflow: 'auto',
                flexShrink: 0
              }}>
                {openFiles.map(file => (
                  <div
                    key={file.path}
                    onClick={() => setActiveFilePath(file.path)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 12px',
                      backgroundColor: activeFilePath === file.path ? '#1e1e1e' : 'transparent',
                      borderRight: '1px solid #3e3e42',
                      cursor: 'pointer',
                      minWidth: 0,
                      maxWidth: 200
                    }}
                  >
                    <span style={{
                      fontSize: 13,
                      color: activeFilePath === file.path ? '#ffffff' : '#cccccc',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      flex: 1
                    }}>
                      {file.isDirty && '• '}
                      {file.path.split('/').pop()}
                    </span>
                    <button
                      onClick={(e) => closeFile(file.path, e)}
                      style={{
                        border: 'none',
                        background: 'none',
                        color: '#cccccc',
                        cursor: 'pointer',
                        padding: 2,
                        fontSize: 16,
                        lineHeight: 1,
                        opacity: 0.6
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
                      onMouseLeave={(e) => e.currentTarget.style.opacity = '0.6'}
                      title="Close"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              {/* Editor Header with hint */}
              {activeFile && (
                <div style={{ 
                  padding: '6px 12px', 
                  borderBottom: '1px solid #3e3e42',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexShrink: 0,
                  backgroundColor: '#2d2d30'
                }}>
                  <span style={{
                    fontSize: 11,
                    color: '#8c8c8c',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: 1
                  }}>
                    {activeFile.path}
                  </span>
                  <span style={{
                    fontSize: 11,
                    color: '#8c8c8c',
                    marginLeft: 'auto',
                    flexShrink: 0
                  }}>
                    {activeFile.isDirty ? '• Unsaved • ' : ''}⌘S to save
                  </span>
                </div>
              )}

              {/* Editor Content */}
              <div style={{ flex: 1, overflow: 'hidden' }}>
                {activeFile ? (
                  <CodeEditor
                    path={activeFile.path}
                    value={activeFile.currentContent}
                    onChange={updateFileContent}
                    onSave={save}
                  />
                ) : (
                  <div style={{
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#8c8c8c',
                    fontSize: 14
                  }}>
                    Select a file to edit
                  </div>
                )}
              </div>
            </div>

            {/* Terminal */}
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              height: '100%',
              backgroundColor: '#1e1e1e',
              overflow: 'hidden'
            }}>
              <div style={{ 
                padding: '8px 12px', 
                borderBottom: '1px solid #3e3e42',
                flexShrink: 0,
                backgroundColor: '#2d2d30'
              }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#cccccc' }}>Terminal</span>
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <TerminalView root={root} />
              </div>
            </div>
          </ResizablePanel>
          {/* AI Panel */}
          <AiPanel 
            root={root} 
            openFiles={openFiles.map(f => f.path)}
            onActionExecuted={() => {
              refreshTree();
              reloadOpenFiles();
            }}
          />
        </ResizablePanel>
      </ResizablePanel>
    </div>
  );
}
