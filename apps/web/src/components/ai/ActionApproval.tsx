import { useState } from 'react';
import type { PendingAction } from '../../../../../packages/shared/src/index.js';
import { aiApi } from '../../api.js';

interface ActionApprovalProps {
  action: PendingAction & { description?: string; reasoning?: string };
  onApproved: () => void;
  onRejected: () => void;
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
        </>
      )}
    </div>
  );
}