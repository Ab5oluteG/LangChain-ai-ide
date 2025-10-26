import { useState, useEffect } from 'react';
import { fsApi, rootsApi } from '../api';

const API_KEY_STORAGE_KEY = 'openai_api_key';
const RECENT_KEY = 'ide_recent_roots';

function loadRecents(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}

function saveRecents(list: string[]) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(Array.from(new Set(list)).slice(0, 6)));
}

interface SetupScreenProps {
  onComplete: (rootPath: string, apiKey: string) => void;
}

export default function SetupScreen({ onComplete }: SetupScreenProps) {
  const [apiKey, setApiKey] = useState('');
  const [rootInput, setRootInput] = useState('');
  const [selectedRoot, setSelectedRoot] = useState('');
  const [recents, setRecents] = useState<string[]>(loadRecents());
  const [suggestedRoots, setSuggestedRoots] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Load stored API key if it exists
    const storedKey = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (storedKey) {
      setApiKey(storedKey);
    }

    // Load suggested roots
    rootsApi.list().then(r => setSuggestedRoots(r.roots));
  }, []);

  const handleSelectRoot = (root: string) => {
    setSelectedRoot(root);
    setError(null);
  };

  const handleOpenCustomRoot = async () => {
    const val = rootInput.trim();
    if (!val) return;
    
    try {
      await fsApi.stat(val, '.');
      setSelectedRoot(val);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to open folder');
    }
  };

  const handleContinue = () => {
    if (!selectedRoot) {
      setError('Please select a project directory');
      return;
    }
    if (!apiKey.trim()) {
      setError('Please enter your OpenAI API key');
      return;
    }

    // Save API key to localStorage
    localStorage.setItem(API_KEY_STORAGE_KEY, apiKey.trim());

    // Update recents
    const next = [selectedRoot, ...recents.filter(r => r !== selectedRoot)];
    saveRecents(next);

    onComplete(selectedRoot, apiKey.trim());
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      backgroundColor: '#1e1e1e',
      padding: 20,
    }}>
      <div style={{
        maxWidth: 600,
        width: '100%',
        backgroundColor: '#252526',
        borderRadius: 8,
        padding: 40,
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
      }}>
        <h1 style={{
          fontSize: 28,
          fontWeight: 600,
          color: '#ffffff',
          marginBottom: 8,
          textAlign: 'center',
        }}>
          Welcome to AI IDE
        </h1>
        <p style={{
          fontSize: 14,
          color: '#8c8c8c',
          marginBottom: 32,
          textAlign: 'center',
        }}>
          Select a project and configure your API key to get started
        </p>

        {/* API Key Section */}
        <div style={{ marginBottom: 32 }}>
          <label style={{
            display: 'block',
            fontSize: 13,
            fontWeight: 600,
            color: '#cccccc',
            marginBottom: 8,
          }}>
            OpenAI API Key
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            style={{
              width: '100%',
              padding: '10px 12px',
              fontSize: 14,
              backgroundColor: '#3c3c3c',
              color: '#cccccc',
              border: '1px solid #3e3e42',
              borderRadius: 4,
              boxSizing: 'border-box',
            }}
          />
          <p style={{
            fontSize: 11,
            color: '#8c8c8c',
            marginTop: 6,
          }}>
            Your API key will be stored locally and never sent to our servers
          </p>
        </div>

        {/* Project Selection */}
        <div style={{ marginBottom: 32 }}>
          <label style={{
            display: 'block',
            fontSize: 13,
            fontWeight: 600,
            color: '#cccccc',
            marginBottom: 8,
          }}>
            Project Directory
          </label>
          
          {/* Dropdown for recent/suggested projects */}
          {(recents.length > 0 || suggestedRoots.length > 0) && (
            <select
              value={selectedRoot}
              onChange={(e) => handleSelectRoot(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: 14,
                backgroundColor: '#3c3c3c',
                color: '#cccccc',
                border: '1px solid #3e3e42',
                borderRadius: 4,
                marginBottom: 12,
                boxSizing: 'border-box',
              }}
            >
              <option value="">Select a recent project...</option>
              {recents.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              {suggestedRoots
                .filter((r) => !recents.includes(r))
                .map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
            </select>
          )}

          {/* Custom path input */}
          <div>
            <p style={{
              fontSize: 12,
              color: '#8c8c8c',
              marginBottom: 8,
            }}>
              Or enter a custom path:
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="/path/to/your/project"
                value={rootInput}
                onChange={(e) => setRootInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleOpenCustomRoot();
                }}
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  fontSize: 14,
                  backgroundColor: '#3c3c3c',
                  color: '#cccccc',
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                }}
              />
              <button
                onClick={handleOpenCustomRoot}
                disabled={!rootInput.trim()}
                style={{
                  padding: '10px 20px',
                  fontSize: 14,
                  backgroundColor: '#3c3c3c',
                  color: '#cccccc',
                  border: '1px solid #3e3e42',
                  borderRadius: 4,
                  cursor: rootInput.trim() ? 'pointer' : 'not-allowed',
                  opacity: rootInput.trim() ? 1 : 0.5,
                }}
              >
                Browse
              </button>
            </div>
          </div>

          {selectedRoot && (
            <div style={{
              marginTop: 12,
              padding: 12,
              backgroundColor: '#094771',
              borderRadius: 4,
              fontSize: 13,
              color: '#ffffff',
            }}>
              Selected: {selectedRoot}
            </div>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div style={{
            padding: 12,
            marginBottom: 20,
            backgroundColor: '#5a1d1d',
            color: '#f48771',
            borderRadius: 4,
            fontSize: 13,
          }}>
            {error}
          </div>
        )}

        {/* Continue Button */}
        <button
          onClick={handleContinue}
          disabled={!selectedRoot || !apiKey.trim()}
          style={{
            width: '100%',
            padding: '12px 24px',
            fontSize: 16,
            fontWeight: 600,
            backgroundColor: '#0e639c',
            color: '#ffffff',
            border: 'none',
            borderRadius: 4,
            cursor: (!selectedRoot || !apiKey.trim()) ? 'not-allowed' : 'pointer',
            opacity: (!selectedRoot || !apiKey.trim()) ? 0.5 : 1,
          }}
        >
          Continue to IDE
        </button>
      </div>
    </div>
  );
}