import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
//import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
// import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/light';
import { vs2015 } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import type { Message } from '../../../../../packages/shared/src/index.js';

// Import only languages you need
import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript';
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import bash from 'react-syntax-highlighter/dist/esm/languages/hljs/bash';
import json from 'react-syntax-highlighter/dist/esm/languages/hljs/json';
import css from 'react-syntax-highlighter/dist/esm/languages/hljs/css';
import xml from 'react-syntax-highlighter/dist/esm/languages/hljs/xml';

// Register languages
SyntaxHighlighter.registerLanguage('typescript', typescript);
SyntaxHighlighter.registerLanguage('javascript', javascript);
SyntaxHighlighter.registerLanguage('python', python);
SyntaxHighlighter.registerLanguage('bash', bash);
SyntaxHighlighter.registerLanguage('json', json);
SyntaxHighlighter.registerLanguage('css', css);
SyntaxHighlighter.registerLanguage('xml', xml);
SyntaxHighlighter.registerLanguage('html', xml);
SyntaxHighlighter.registerLanguage('ts', typescript);
SyntaxHighlighter.registerLanguage('js', javascript);
SyntaxHighlighter.registerLanguage('jsx', javascript);
SyntaxHighlighter.registerLanguage('tsx', typescript);

interface ChatMessageProps {
  message: Message;
}

export default function ChatMessage({ message }: ChatMessageProps) {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === 'user';

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      marginBottom: 16,
      padding: 12,
      backgroundColor: isUser ? '#2d2d30' : '#1e1e1e',
      borderLeft: isUser ? '3px solid #0e639c' : '3px solid #4ec9b0',
      borderRadius: 4,
    }}>
      <div style={{
        fontSize: 11,
        fontWeight: 600,
        color: isUser ? '#0e639c' : '#4ec9b0',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
      }}>
        {isUser ? 'You' : 'AI Assistant'}
      </div>

      <div style={{
        fontSize: 14,
        color: '#cccccc',
        lineHeight: 1.6,
      }}>
        <ReactMarkdown
          components={{
            code({ inline, className, children, ...props }: any) {
              const match = /language-(\w+)/.exec(className || '');
              const codeString = String(children).replace(/\n$/, '');
        
              return !inline && match ? (
                <div style={{ position: 'relative', marginTop: 8, marginBottom: 8 }}>
                  <button
                    onClick={() => copyToClipboard(codeString)}
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      padding: '4px 8px',
                      fontSize: 11,
                      backgroundColor: '#3c3c3c',
                      color: '#cccccc',
                      border: '1px solid #3e3e42',
                      borderRadius: 4,
                      cursor: 'pointer',
                      zIndex: 1,
                    }}
                  >
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <SyntaxHighlighter
                    style={vs2015}
                    language={match[1]}
                    PreTag="div"
                    {...props}
                    >
                  {/* <SyntaxHighlighter
                    style={vscDarkPlus}
                    language={match[1]}
                    PreTag="div"
                    {...props}
                  > */}
                    {codeString}
                  </SyntaxHighlighter>
                </div>
              ) : (
                <code
                  className={className}
                  style={{
                    backgroundColor: '#3c3c3c',
                    padding: '2px 6px',
                    borderRadius: 3,
                    fontSize: 13,
                    fontFamily: 'monospace',
                  }}
                  {...props}
                >
                  {children}
                </code>
              );
            },
            p({ children }) {
              return <p style={{ margin: '8px 0' }}>{children}</p>;
            },
            ul({ children }) {
              return <ul style={{ marginLeft: 20, marginTop: 8, marginBottom: 8 }}>{children}</ul>;
            },
            ol({ children }) {
              return <ol style={{ marginLeft: 20, marginTop: 8, marginBottom: 8 }}>{children}</ol>;
            },
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>

      <div style={{
        fontSize: 10,
        color: '#8c8c8c',
        marginTop: 8,
      }}>
        {new Date(message.createdAt).toLocaleTimeString()}
      </div>
    </div>
  );
}