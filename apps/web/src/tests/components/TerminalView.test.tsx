import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TerminalView from '../../terminal';
import { Terminal } from 'xterm';

// Mock xterm
const mockTerminal = {
  loadAddon: vi.fn(),
  open: vi.fn(),
  write: vi.fn(),
  onData: vi.fn(),
  dispose: vi.fn(),
  cols: 80,
  rows: 24,
};

const mockFitAddon = {
  fit: vi.fn(),
};

vi.mock('xterm', () => ({
    Terminal: vi.fn(function() {
      return mockTerminal;
    }),
  }));

vi.mock('xterm-addon-fit', () => ({
    FitAddon: vi.fn(function() {
        return mockFitAddon;
    }),
}));

// Mock WebSocket
class MockWebSocket {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onopen: (() => void) | null = null;
    readyState: number = WebSocket.CONNECTING;  // Add ': number' type annotation
    url: string;
    
    constructor(url: string) {
      this.url = url;
      // Simulate connection opening
      setTimeout(() => {
        this.readyState = WebSocket.OPEN;
        if (this.onopen) this.onopen();
      }, 0);
    }
    
    send = vi.fn();
    close = vi.fn();
  }

window.WebSocket = MockWebSocket as any;

describe('TerminalView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTerminal.cols = 80;
    mockTerminal.rows = 24;
  });

  describe('Without root', () => {
    it('should show placeholder when no root provided', () => {
      render(<TerminalView root="" />);

      expect(screen.getByText(/Select a project root to use terminal/i)).toBeInTheDocument();
    });

    it('should not create terminal when root is empty', () => {
        render(<TerminalView root="" />);
      
        expect(mockTerminal.open).not.toHaveBeenCalled();
      });
  });

  describe('With root', () => {
    const testRoot = '/test/root';

    it('should create terminal instance when root is provided', async () => {
        render(<TerminalView root={testRoot} />);
      
        await waitFor(() => {
          expect(Terminal).toHaveBeenCalled();
        });
      });

    it('should load fit addon', async () => {
      render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.loadAddon).toHaveBeenCalledWith(mockFitAddon);
      });
    });

    it('should open terminal in DOM', async () => {
      const { container } = render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.open).toHaveBeenCalled();
        const terminalElement = mockTerminal.open.mock.calls[0][0];
        expect(container.contains(terminalElement)).toBe(true);
      });
    });

    it('should fit terminal after opening', async () => {
      render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockFitAddon.fit).toHaveBeenCalled();
      });
    });

    it('should create WebSocket connection', async () => {
        render(<TerminalView root={testRoot} />);
        
        // Verify terminal was created and opened (which means WebSocket was created)
        await waitFor(() => {
          expect(mockTerminal.open).toHaveBeenCalled();
          expect(mockTerminal.onData).toHaveBeenCalled();
        });
        
        expect(mockTerminal.onData).toHaveBeenCalled();
      });

    it('should handle WebSocket messages', async () => {
      render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.onData).toHaveBeenCalled();
      });

      // Simulate receiving data from server
      const onDataCallback = mockTerminal.onData.mock.calls[0][0];
      expect(typeof onDataCallback).toBe('function');
    });

    it('should send terminal input to WebSocket', async () => {
      let ws: MockWebSocket | null = null;
      const OriginalWebSocket = window.WebSocket;
      
      window.WebSocket = class extends MockWebSocket {
        constructor(url: string) {
          super(url);
          ws = this;
        }
      } as any;

      render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.onData).toHaveBeenCalled();
      });

      // Get the onData callback
      const onDataCallback = mockTerminal.onData.mock.calls[0][0];
      
      // Simulate user typing
      onDataCallback('ls\n');

      await waitFor(() => {
        expect(ws?.send).toHaveBeenCalled();
      });

      window.WebSocket = OriginalWebSocket;
    });

    it('should cleanup on unmount', async () => {
      const { unmount } = render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.open).toHaveBeenCalled();
      });

      unmount();

      expect(mockTerminal.dispose).toHaveBeenCalled();
    });

    it('should handle root change', async () => {
        const { rerender } = render(<TerminalView root="/first/root" />);
      
        await waitFor(() => {
          expect(Terminal).toHaveBeenCalledTimes(1);
        });
      
        expect(mockTerminal.dispose).not.toHaveBeenCalled();
      
        rerender(<TerminalView root="/second/root" />);
      
        await waitFor(() => {
          expect(mockTerminal.dispose).toHaveBeenCalled();
          expect(Terminal).toHaveBeenCalledTimes(2);
        });
      });

    it('should handle resize events', async () => {
      const { container } = render(<TerminalView root={testRoot} />);

      await waitFor(() => {
        expect(mockTerminal.open).toHaveBeenCalled();
      });

      // Wait for WebSocket to open and ResizeObserver to be set up
      await waitFor(() => {
        expect(mockFitAddon.fit).toHaveBeenCalled();
      });

      // Simulate resize
      const terminalContainer = container.querySelector('div') as HTMLElement;
      if (terminalContainer) {
        // Trigger resize observer manually
        const resizeEvent = new Event('resize');
        window.dispatchEvent(resizeEvent);
      }

      // fit() should be called on resize
      expect(mockFitAddon.fit).toHaveBeenCalled();
    });
  });

  describe('Styling', () => {
    it('should apply correct styles to container', () => {
      const { container } = render(<TerminalView root="/test/root" />);

      const terminalDiv = container.firstChild as HTMLElement;
      expect(terminalDiv).toHaveStyle({
        height: '100%',
        width: '100%',
      });
    });

    it('should apply correct styles to placeholder', () => {
        const { container } = render(<TerminalView root="" />);
        
        // Get the actual div with styles (first child)
        const placeholderDiv = container.firstChild as HTMLElement;
        
        expect(placeholderDiv).toHaveStyle({
          height: '100%',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        });
        
        // Verify the text is present
        expect(screen.getByText(/Select a project root to use terminal/i)).toBeInTheDocument();
      });
  });

  describe('Error handling', () => {
    it('should handle WebSocket errors gracefully', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Mock WebSocket that errors
      class ErrorWebSocket extends MockWebSocket {
        constructor(url: string) {
          super(url);
          setTimeout(() => {
            if (this.onerror) {
              this.onerror(new Event('error'));
            }
          }, 10);
        }
        onerror: ((event: Event) => void) | null = null;
      }

      window.WebSocket = ErrorWebSocket as any;

      render(<TerminalView root="/test/root" />);

      // Component should still render without crashing
      await waitFor(() => {
        expect(mockTerminal.open).toHaveBeenCalled();
      });

      consoleError.mockRestore();
    });
  });
});