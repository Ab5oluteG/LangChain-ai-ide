import { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

export default function TerminalView({ root }: { root: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    if (!root || !ref.current) return;
    
    const term = new Terminal({ convertEol: true, fontSize: 13 });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(ref.current);
    fit.fit();
    termRef.current = term;

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws/pty?root=${encodeURIComponent(root)}`);
    
    let mounted = true;

    ws.onmessage = (e) => {
      if (mounted) term.write(e.data);
    };
    
    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const element = ref.current;
    
    const resizeObserver = new ResizeObserver(() => {
      if (!mounted || ws.readyState !== WebSocket.OPEN) return;
      
      try {
        fit.fit();
        ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      } catch (err) {
        console.debug('Resize error:', err);
      }
    });
    
    ws.onopen = () => {
      if (mounted && element) {
        resizeObserver.observe(element);
      }
    };

    return () => {
      mounted = false;
      resizeObserver.disconnect();
      ws.close();
      term.dispose();
    };
  }, [root]);

  if (!root) {
    return (
      <div style={{ 
        height: '100%', 
        width: '100%',
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        color: '#888',
        backgroundColor: '#1e1e1e'
      }}>
        Select a project root to use terminal
      </div>
    );
  }

  return <div style={{ height: '100%', width: '100%' }} ref={ref} />;
}
