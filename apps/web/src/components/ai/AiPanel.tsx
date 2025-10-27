import { useState, useEffect, useRef } from 'react';
import type { Conversation, Message, PendingAction } from '../../../../../packages/shared/src/index.js';
import { aiApi } from '../../api.js';
import ChatMessage from './ChatMessage.js';
import ActionApproval from './ActionApproval.js';

interface AiPanelProps {
  root: string;
  openFiles: string[];
  onActionExecuted?: () => void;
}

export default function AiPanel({ root, openFiles, onActionExecuted }: AiPanelProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pendingActions, setPendingActions] = useState<(PendingAction & { description?: string; reasoning?: string; createdAt?: number; })[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConversations, setShowConversations] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversations when root changes
  useEffect(() => {
    if (!root) return;

    const loadConversations = async () => {
      try {
        const { conversations: convs } = await aiApi.listConversations(root);
        setConversations(convs);
        
        if (convs.length > 0) {
          loadConversation(convs[0].id);
        }
      } catch (err: any) {
        setError(err.message);
      }
    };

    loadConversations();
  }, [root]);

  const loadConversation = async (id: string) => {
    try {
      const { conversation: conv, messages: msgs } = await aiApi.getConversation(id);
      setConversation(conv);
      setMessages(msgs);
      setPendingActions([]);
      setShowConversations(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const createNewConversation = async () => {
    if (!root) return;
    
    try {
      const title = prompt('Enter conversation title (optional)') || 'New Chat';
      const { conversation: newConv } = await aiApi.createConversation(root, title);
      setConversation(newConv);
      setMessages([]);
      setPendingActions([]);
      
      // Refresh conversations list
      const { conversations: convs } = await aiApi.listConversations(root);
      setConversations(convs);
      setShowConversations(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this conversation?')) {
      return;
    }

    try {
      await aiApi.deleteConversation(id);
      
      // Refresh conversations list
      const { conversations: convs } = await aiApi.listConversations(root);
      setConversations(convs);
      
      // If we deleted the active conversation, clear it
      if (conversation?.id === id) {
        setConversation(null);
        setMessages([]);
        setPendingActions([]);
        
        // Load the next conversation if available
        if (convs.length > 0) {
          loadConversation(convs[0].id);
        }
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingActions]);

  const sendMessage = async () => {
    if (!input.trim() || !conversation || loading) return;

    const userMessage = input.trim();
    setInput('');
    setLoading(true);
    setError(null);

    // Add user message optimistically
    const tempUserMsg: Message = {
      id: Date.now().toString(),
      conversationId: conversation.id,
      role: 'user',
      content: userMessage,
      createdAt: Date.now(),
    };
    setMessages(prev => [...prev, tempUserMsg]);

    try {

      const apiKey = localStorage.getItem('openai_api_key');
  
      // Send POST request with streaming response
      const headers: Record<string, string> = { 
        'Content-Type': 'application/json' 
      };
      
      // Add API key header if it exists
      if (apiKey) {
        headers['X-OpenAI-Key'] = apiKey;
      }
      const response = await fetch(`/api/ai/conversations/${conversation.id}/messages`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ message: userMessage, openFiles }),
      });
    
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
    
      if (!reader) {
        throw new Error('No response body');
      }
    
      let assistantMessage = '';
      let buffer = '';
    
      // Read the stream
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          setLoading(false);
          break;
        }
    
        // Decode the chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });
    
        // Process complete SSE messages (separated by \n\n)
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || ''; // Keep incomplete message in buffer
    
        for (const line of lines) {
          if (!line.trim() || !line.startsWith('data: ')) continue;
    
          try {
            // Extract JSON from "data: {...}"
            const jsonStr = line.substring(6); // Remove "data: " prefix
            const data = JSON.parse(jsonStr);
    
            if (data.type === 'token') {
              assistantMessage += data.data;
              // Update the last message (assistant's response)
              setMessages(prev => {
                const withoutLast = prev.slice(0, -1);
                const lastMsg = prev[prev.length - 1];
                
                if (lastMsg.role === 'assistant') {
                  return [...withoutLast, { ...lastMsg, content: assistantMessage }];
                } else {
                  const newMsg: Message = {
                    id: (Date.now() + 1).toString(),
                    conversationId: conversation.id,
                    role: 'assistant',
                    content: assistantMessage,
                    createdAt: Date.now(),
                  };
                  return [...prev, newMsg];
                }
              });
            } else if (data.type === 'action') {
              console.log('[AiPanel] Received action:', data.data);
              const actionWithStatus = {
                ...data.data,
                status: 'pending' as const,
                createdAt: Date.now(),
              };
              setPendingActions(prev => [...prev, actionWithStatus]);
            } else if (data.type === 'guardrails') {
              console.warn('Guardrail issues:', data.data);
            } else if (data.type === 'complete') {
              setLoading(false);
              break;
            } else if (data.type === 'error') {
              setError(data.data);
              setLoading(false);
              break;
            }
          } catch (err) {
            console.error('Failed to parse SSE message:', err);
          }
        }
      }
    
    } catch (err: any) {
      setError(err.message || 'Failed to send message');
      setLoading(false);
    }
  };

  const handleActionApproved = async (actionId: string) => {
    // Update the action status in state
    setPendingActions(prev => {
      const updated = prev.map(a => a.id === actionId ? { ...a, status: 'approved' as const } : a);
      
      // Check if all actions are now approved
      const allApproved = updated.every(a => a.status === 'approved' || a.status === 'rejected');
      const hasApproved = updated.some(a => a.status === 'approved');
      
      // If all actions are approved/rejected and at least one was approved, continue execution
      if (allApproved && hasApproved && conversation) {
        console.log('[AiPanel] All actions approved, continuing conversation...');
        setTimeout(() => {
          handleContinueConversation();
        }, 500); // Small delay to ensure state is updated
      }
      
      return updated;
    });
    
    // Refetch messages to show the tool result
    if (conversation) {
      try {
        const { messages: msgs } = await aiApi.getConversation(conversation.id);
        setMessages(msgs);
      } catch (err) {
        console.error('Failed to refresh messages after approval:', err);
      }
    }
    onActionExecuted?.();
  };

  const handleContinueConversation = () => {
    if (!conversation || loading) return; // Prevent duplicate calls while already loading
    
    console.log('[AiPanel] Continuing conversation:', conversation.id);
    setLoading(true);
    setError(null);
    
    const eventSource = aiApi.continueConversation(conversation.id);
    
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === 'token') {
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'assistant' && !last.content.startsWith('###')) {
            return [...prev.slice(0, -1), { ...last, content: last.content + data.data }];
          } else {
            return [...prev, { id: Date.now().toString(), conversationId: conversation.id, role: 'assistant' as const, content: data.data, createdAt: Date.now() }];
          }
        });
      } else if (data.type === 'action') {
        setPendingActions(prev => [...prev, data.data]);
      } else if (data.type === 'complete') {
        setLoading(false);
        eventSource.close();
      } else if (data.type === 'error') {
        setError(data.data);
        setLoading(false);
        eventSource.close();
      }
    };
    
    eventSource.onerror = (err) => {
      console.error('[AiPanel] EventSource error during continue:', err);
      setError('Connection error during continuation');
      setLoading(false);
      eventSource.close();
    };
  };
  
  const handleActionRejected = async (actionId: string) => {
    // Update the action status in state instead of refetching
    setPendingActions(prev => 
      prev.map(a => a.id === actionId ? { ...a, status: 'rejected' as const } : a)
    );
  };

  if (!root) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: '#8c8c8c',
        fontSize: 14,
        padding: 20,
        textAlign: 'center',
      }}>
        Select a project root to start using the AI assistant
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      backgroundColor: '#1e1e1e',
    }}>
      {/* Header */}
      <div style={{
        padding: 12,
        borderBottom: '1px solid #3e3e42',
        backgroundColor: '#2d2d30',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#cccccc' }}>
              AI Assistant
            </div>
            {conversation && (
              <div style={{ fontSize: 10, color: '#8c8c8c', marginTop: 4 }}>
                {conversation.title}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={createNewConversation}
              style={{
                padding: '4px 8px',
                fontSize: 11,
                backgroundColor: '#0e639c',
                color: '#ffffff',
                border: 'none',
                borderRadius: 4,
                cursor: 'pointer',
              }}
              title="New conversation"
            >
              + New
            </button>
            <button
              onClick={() => setShowConversations(!showConversations)}
              style={{
                padding: '4px 8px',
                fontSize: 11,
                backgroundColor: '#3c3c3c',
                color: '#cccccc',
                border: '1px solid #3e3e42',
                borderRadius: 4,
                cursor: 'pointer',
              }}
              title="Show conversations"
            >
              {showConversations ? '✕' : '☰'}
            </button>
          </div>
        </div>
      </div>

      {/* Conversations List */}
      {showConversations && (
        <div style={{
          maxHeight: 200,
          overflow: 'auto',
          borderBottom: '1px solid #3e3e42',
          backgroundColor: '#252526',
        }}>
          {conversations.map(conv => (
            <div
              key={conv.id}
              onClick={() => loadConversation(conv.id)}
              style={{
                padding: '8px 12px',
                borderBottom: '1px solid #3e3e42',
                cursor: 'pointer',
                backgroundColor: conversation?.id === conv.id ? '#37373d' : 'transparent',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#37373d'}
              onMouseLeave={(e) => {
                if (conversation?.id !== conv.id) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: 12, color: '#cccccc', fontWeight: 500 }}>
                  {conv.title}
                </div>
                <div style={{ fontSize: 10, color: '#8c8c8c', marginTop: 2 }}>
                  {new Date(conv.updatedAt).toLocaleString()}
                </div>
              </div>
              <button
                onClick={(e) => deleteConversation(conv.id, e)}
                style={{
                  padding: '2px 6px',
                  fontSize: 11,
                  backgroundColor: 'transparent',
                  color: '#f48771',
                  border: '1px solid #f48771',
                  borderRadius: 4,
                  cursor: 'pointer',
                  marginLeft: 8,
                }}
                title="Delete conversation"
              >
                🗑️
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Messages */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        padding: 12,
      }}>
        {!conversation && (
          <div style={{
            textAlign: 'center',
            color: '#8c8c8c',
            fontSize: 13,
            padding: 20,
          }}>
            Click "+ New" to start a conversation
          </div>
        )}

        {conversation && messages.length === 0 && !loading && (
          <div style={{
            textAlign: 'center',
            color: '#8c8c8c',
            fontSize: 13,
            padding: 20,
          }}>
            Ask me anything about your code, or request changes!
          </div>
        )}

        {/* Interleave messages and actions by creation time */}
        {(() => {
          // Create a merged array of messages and actions with type tags
          const items: Array<{ type: 'message' | 'action'; data: Message | typeof pendingActions[0]; createdAt: number }> = [
            ...messages.map(msg => ({ type: 'message' as const, data: msg, createdAt: msg.createdAt })),
            ...pendingActions.map(action => ({ type: 'action' as const, data: action, createdAt: action.createdAt || Date.now() }))
          ];
          
          // Sort by creation time
          items.sort((a, b) => a.createdAt - b.createdAt);
          
          // Render in order
          return items.map((item, index) => {
            if (item.type === 'message') {
              return <ChatMessage key={`msg-${item.data.id}`} message={item.data as Message} />;
            } else {
              const action = item.data as typeof pendingActions[0];
              return (
                <ActionApproval
                  key={`action-${action.id}`}
                  action={action}
                  onApproved={() => handleActionApproved(action.id)}
                  onRejected={() => handleActionRejected(action.id)}
                />
              );
            }
          });
        })()}


        {loading && (
          <div style={{
            padding: 12,
            color: '#8c8c8c',
            fontSize: 12,
            fontStyle: 'italic',
          }}>
            AI is thinking...
          </div>
        )}

        {error && (
          <div style={{
            padding: 12,
            backgroundColor: '#5a1d1d',
            color: '#f48771',
            borderRadius: 4,
            fontSize: 12,
            marginTop: 8,
          }}>
            Error: {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: 12,
        borderTop: '1px solid #3e3e42',
        backgroundColor: '#2d2d30',
      }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask AI to help with your code... (⌘/Ctrl+Enter to send)"
            disabled={loading || !conversation}
            style={{
              flex: 1,
              padding: 8,
              fontSize: 13,
              backgroundColor: '#3c3c3c',
              color: '#cccccc',
              border: '1px solid #3e3e42',
              borderRadius: 4,
              resize: 'none',
              minHeight: 60,
              fontFamily: 'inherit',
            }}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim() || !conversation}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              backgroundColor: '#0e639c',
              color: '#ffffff',
              border: 'none',
              borderRadius: 4,
              cursor: loading || !input.trim() || !conversation ? 'not-allowed' : 'pointer',
              opacity: loading || !input.trim() || !conversation ? 0.5 : 1,
            }}
          >
            Send
          </button>
        </div>
        <div style={{
          fontSize: 10,
          color: '#8c8c8c',
          marginTop: 4,
        }}>
          {openFiles.length > 0 && `Context: ${openFiles.length} open file(s)`}
        </div>
      </div>
    </div>
  );
}
