import { useState } from 'react';
import type { PendingAction } from '../../../../../packages/shared/src/index.js';
import { aiApi } from '../../api.js';
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/light';
import { vs2015 } from 'react-syntax-highlighter/dist/esm/styles/hljs';

import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript';
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import java from 'react-syntax-highlighter/dist/esm/languages/hljs/java';
import cpp from 'react-syntax-highlighter/dist/esm/languages/hljs/cpp';
import css from 'react-syntax-highlighter/dist/esm/languages/hljs/css';
import xml from 'react-syntax-highlighter/dist/esm/languages/hljs/xml';


SyntaxHighlighter.registerLanguage('typescript', typescript);
SyntaxHighlighter.registerLanguage('javascript', javascript);
SyntaxHighlighter.registerLanguage('python', python);
SyntaxHighlighter.registerLanguage('java', java);
SyntaxHighlighter.registerLanguage('cpp', cpp);
SyntaxHighlighter.registerLanguage('css', css);
SyntaxHighlighter.registerLanguage('html', xml);
SyntaxHighlighter.registerLanguage('ts', typescript);
SyntaxHighlighter.registerLanguage('tsx', typescript);
SyntaxHighlighter.registerLanguage('js', javascript);
SyntaxHighlighter.registerLanguage('jsx', javascript);
SyntaxHighlighter.registerLanguage('py', python);

// interface ActionApprovalProps {
//   action: PendingAction & { description?: string; reasoning?: string };
//   onApproved: () => void;
//   onRejected: () => void;
// }
interface ActionApprovalProps {
  action: PendingAction & { description?: string; reasoning?: string };
  onApproved: () => void;
  onRejected: () => void;
}

function getLanguageFromPath(filePath: string): string {
  const ext = filePath?.split('.').pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    'js': 'javascript',
    'jsx': 'jsx',
    'ts': 'typescript',
    'tsx': 'tsx',
    'py': 'python',
    'java': 'java',
    'cpp': 'cpp',
    'c': 'c',
    'css': 'css',
    'html': 'html',
    'json': 'json',
    'md': 'markdown',
  };
  return langMap[ext || ''] || 'text';
}


export default function ActionApproval({ action, onApproved, onRejected }: ActionApprovalProps) {
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const handleApprove = async () => {
    setLoading(true);
    try {
      await aiApi.approveAction(action.id);
      onApproved();
    } catch (error: any) {
      alert(`Failed to approve: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    setLoading(true);
    try {
      await aiApi.rejectAction(action.id);
      onRejected();
    } catch (error: any) {
      alert(`Failed to reject: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const getActionIcon = (type: string) => {
    switch (type) {
      case 'write': return '📝';
      case 'delete': return '🗑️';
      case 'exec': return '⚡';
      case 'install': return '📦';
      default: return '🔧';
    }
  };

  const getActionColor = (type: string) => {
    switch (type) {
      case 'write': return '#4ec9b0';
      case 'delete': return '#f48771';
      case 'exec': return '#dcdcaa';
      case 'install': return '#569cd6';
      default: return '#cccccc';
    }
  };

  return (
    <div style={{
      border: `2px solid ${getActionColor(action.type)}`,
      borderRadius: 8,
      padding: 12,
      marginBottom: 16,
      backgroundColor: '#2d2d30',
    }}>
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          marginBottom: expanded ? 12 : 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 20 }}>{getActionIcon(action.type)}</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: getActionColor(action.type) }}>
              {action.type.toUpperCase()} ACTION
            </div>
            <div style={{ fontSize: 12, color: '#cccccc' }}>
              {action.description || 'Proposed action'}
            </div>
          </div>
        </div>
        <span style={{ color: '#8c8c8c', fontSize: 12 }}>
          {expanded ? '▼' : '▶'}
        </span>
      </div>

      {expanded && (
      <>
        {action.reasoning && (
          <div style={{
            fontSize: 12,
            color: '#cccccc',
            marginBottom: 12,
            fontStyle: 'italic',
            padding: 8,
            backgroundColor: '#1e1e1e',
            borderRadius: 4,
          }}>
            {action.reasoning}
          </div>
        )}

        {/* Show formatted code if it's an edit_file or write_file action */}
        {action.payload?.filePath && (action.payload.oldString || action.payload.content) ? (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: '#8c8c8c', marginBottom: 4 }}>
              File: {action.payload.filePath}
            </div>
            
            {/* Show before/after for edits */}
            {action.payload.oldString && action.payload.newString && (
              <>
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 10, color: '#f48771', marginBottom: 2, fontWeight: 600 }}>
                    - BEFORE:
                  </div>
                  <SyntaxHighlighter
                    style={vs2015}
                    language={getLanguageFromPath(action.payload.filePath)}
                    PreTag="div"
                    customStyle={{
                      margin: 0,
                      padding: 8,
                      fontSize: 11,
                      maxHeight: 150,
                      overflow: 'auto',
                      borderRadius: 4,
                    }}
                  >
                    {action.payload.oldString}
                  </SyntaxHighlighter>
                </div>
                
                <div>
                  <div style={{ fontSize: 10, color: '#4caf50', marginBottom: 2, fontWeight: 600 }}>
                    + AFTER:
                  </div>
                  <SyntaxHighlighter
                    style={vs2015}
                    language={getLanguageFromPath(action.payload.filePath)}
                    PreTag="div"
                    customStyle={{
                      margin: 0,
                      padding: 8,
                      fontSize: 11,
                      maxHeight: 150,
                      overflow: 'auto',
                      borderRadius: 4,
                    }}
                  >
                    {action.payload.newString}
                  </SyntaxHighlighter>
                </div>
              </>
            )}
            
            {/* Show content for new files */}
            {action.payload.content && (
              <SyntaxHighlighter
                style={vs2015}
                language={getLanguageFromPath(action.payload.filePath)}
                PreTag="div"
                customStyle={{
                  margin: 0,
                  padding: 8,
                  fontSize: 11,
                  maxHeight: 150,
                  overflow: 'auto',
                  borderRadius: 4,
                }}
              >
                {action.payload.content}
            </SyntaxHighlighter>
            )}
          </div>
        ) : (
          /* Fallback to JSON for other action types */
          <div style={{
            backgroundColor: '#1e1e1e',
            padding: 8,
            borderRadius: 4,
            marginBottom: 12,
            maxHeight: 200,
            overflow: 'auto',
          }}>
            <pre style={{
              fontSize: 11,
              color: '#dcdcaa',
              margin: 0,
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}>
              {JSON.stringify(action.payload, null, 2)}
            </pre>
          </div>
        )}

        {/* Show buttons only if pending, show status if approved/rejected */}
        {action.status === 'pending' ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleApprove}
              disabled={loading}
              style={{
                flex: 1,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 600,
                backgroundColor: '#0e639c',
                color: '#ffffff',
                border: 'none',
                borderRadius: 4,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Processing...' : '✓ Approve'}
            </button>
            <button
              onClick={handleReject}
              disabled={loading}
              style={{
                flex: 1,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 600,
                backgroundColor: '#3c3c3c',
                color: '#cccccc',
                border: '1px solid #3e3e42',
                borderRadius: 4,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Processing...' : '✗ Reject'}
            </button>
          </div>
        ) : (
          <div style={{
            padding: 8,
            backgroundColor: action.status === 'approved' ? '#1e3a1e' : '#3a1e1e',
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            textAlign: 'center',
            color: action.status === 'approved' ? '#4caf50' : '#f48771',
          }}>
            {action.status === 'approved' ? '✓ APPROVED & EXECUTED' : '✗ REJECTED'}
          </div>
        )}
      </>
    )}
    </div>
  );
}