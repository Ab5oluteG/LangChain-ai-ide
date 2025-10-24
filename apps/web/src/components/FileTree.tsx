import { useEffect, useState } from 'react';
import { fsApi } from '../api';

type Node = { name: string; path: string; isDir: boolean; open: boolean; children?: Node[]; loaded?: boolean };

function toPath(parent: string, name: string) {
  return parent ? `${parent}/${name}` : name;
}

export default function FileTree({
  root,
  version = 0,
  selectedPath = null,
  currentDir = '',
  onOpenFile,
  onSelectDir,
  onRefresh
}: {
  root: string;
  version?: number;
  selectedPath?: string | null;
  currentDir?: string;
  onOpenFile: (absPath: string) => void;
  onSelectDir: (dirPath: string) => void;
  onRefresh: () => void;
}) {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openDirs, setOpenDirs] = useState<Set<string>>(new Set()); // Track which dirs are open

  const loadDir = async (dir: string) => {
    const items = await fsApi.list(root, dir);
    return items.map<Node>(e => ({
      name: e.name,
      path: toPath(dir, e.name),
      isDir: e.isDir,
      open: openDirs.has(toPath(dir, e.name)), // Restore open state
      loaded: openDirs.has(toPath(dir, e.name)) // Mark as loaded if it was open
    }));
  };

  const loadDirRecursive = async (dir: string): Promise<Node[]> => {
    const items = await loadDir(dir);
    
    // For each item that was open, load its children too
    for (const item of items) {
      if (item.isDir && item.open) {
        item.children = await loadDirRecursive(item.path);
      }
    }
    
    return items;
  };

  const init = async () => {
    try {
      setError(null);
      setNodes(await loadDirRecursive(''));
    } catch (e: any) {
      console.error('Failed to load directory:', e);
      setError(e?.message || 'Failed to load directory');
      setNodes([]);
    }
  };

  useEffect(() => {
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, version]);

  const toggle = async (node: Node) => {
    if (!node.isDir) return;
    
    // Set this as the current directory when clicked
    onSelectDir(node.path);
    
    if (!node.loaded) {
      const children = await loadDir(node.path);
      node.children = children;
      node.loaded = true;
    }
    node.open = !node.open;
    
    // Update the set of open directories
    setOpenDirs(prev => {
      const newSet = new Set(prev);
      if (node.open) {
        newSet.add(node.path);
      } else {
        newSet.delete(node.path);
      }
      return newSet;
    });
    
    setNodes([...nodes]);
  };

  const handleDelete = async (node: Node, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmMsg = node.isDir 
      ? `Delete folder "${node.name}" and all its contents?`
      : `Delete file "${node.name}"?`;
    
    if (!confirm(confirmMsg)) return;

    try {
      await fsApi.del(root, node.path);
      
      // Remove from openDirs if it was a directory
      if (node.isDir) {
        setOpenDirs(prev => {
          const newSet = new Set(prev);
          newSet.delete(node.path);
          // Also remove any child paths
          for (const path of prev) {
            if (path.startsWith(node.path + '/')) {
              newSet.delete(path);
            }
          }
          return newSet;
        });
      }
      
      onRefresh();
    } catch (err: any) {
      alert(`Failed to delete: ${err.message}`);
    }
  };

  const render = (list: Node[], depth = 0) => (
    <ul style={{ listStyle: 'none', paddingLeft: depth ? 12 : 0, margin: 0 }}>
      {list.map((n) => {
        const isSelected = selectedPath === n.path;
        const isCurrentDir = currentDir === n.path && n.isDir;
        
        let background = 'none';
        if (isSelected) {
          background = '#094771';
        } else if (isCurrentDir) {
          background = '#3a3d41';
        }
        
        return (
          <li key={n.path} style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                style={{
                  border: 'none',
                  background,
                  cursor: 'pointer',
                  flex: 1,
                  textAlign: 'left',
                  padding: '4px 8px',
                  color: isSelected ? '#ffffff' : '#cccccc',
                  borderRadius: 4,
                  fontWeight: isSelected ? 600 : (isCurrentDir ? 500 : 400),
                  fontSize: 13
                }}
                onClick={() => (n.isDir ? toggle(n) : onOpenFile(n.path))}
                title={n.path}
              >
                {n.isDir ? (n.open ? '📂' : '📁') : '📄'} {n.name}
              </button>
              <button
                onClick={(e) => handleDelete(n, e)}
                style={{
                  border: 'none',
                  background: 'none',
                  color: '#f48771',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  fontSize: 16,
                  opacity: 0.7,
                  borderRadius: 4
                }}
                onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
                onMouseLeave={(e) => e.currentTarget.style.opacity = '0.7'}
                title="Delete"
              >
                🗑️
              </button>
            </div>
            {n.isDir && n.open && n.children && render(n.children, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div>
      {error && (
        <div style={{ color: '#f48771', fontSize: 12, marginBottom: 8, padding: 8, background: '#5a1d1d', borderRadius: 4 }}>
          Error: {error}
        </div>
      )}
      {render(nodes)}
    </div>
  );
}
