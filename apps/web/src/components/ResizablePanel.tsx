import { useState, useRef, useEffect, type ReactNode } from 'react';

interface ResizablePanelProps {
  direction: 'horizontal' | 'vertical';
  initialSize?: number;
  minSize?: number;
  maxSizeOffset?: number; // How much space to reserve for the second panel
  children: [ReactNode, ReactNode];
}

export default function ResizablePanel({
  direction,
  initialSize = 280,
  minSize = 200,
  maxSizeOffset = 200, // Reserve at least this much for the second panel
  children
}: ResizablePanelProps) {
  const [size, setSize] = useState(initialSize);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      let newSize: number;
      let maxAllowedSize: number;

      if (direction === 'horizontal') {
        newSize = e.clientX - rect.left;
        maxAllowedSize = rect.width - maxSizeOffset - 4;
      } else {
        newSize = e.clientY - rect.top;
        maxAllowedSize = rect.height - maxSizeOffset - 4;
      }

      setSize(Math.max(minSize, Math.min(maxAllowedSize, newSize)));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, direction, minSize, maxSizeOffset]);

  const isHorizontal = direction === 'horizontal';

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: isHorizontal ? 'row' : 'column',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      <div
        style={{
          [isHorizontal ? 'width' : 'height']: `${size}px`,
          flexShrink: 0,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {children[0]}
      </div>

      <div
        onMouseDown={() => setIsDragging(true)}
        style={{
          [isHorizontal ? 'width' : 'height']: '4px',
          backgroundColor: isDragging ? '#007acc' : '#3e3e42',
          cursor: isHorizontal ? 'col-resize' : 'row-resize',
          flexShrink: 0,
          transition: isDragging ? 'none' : 'background-color 0.2s',
          zIndex: 10,
          position: 'relative'
        }}
        onMouseEnter={(e) => {
          if (!isDragging) e.currentTarget.style.backgroundColor = '#007acc';
        }}
        onMouseLeave={(e) => {
          if (!isDragging) e.currentTarget.style.backgroundColor = '#3e3e42';
        }}
      />

      <div
        style={{
          flex: 1,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          minWidth: 0
        }}
      >
        {children[1]}
      </div>
    </div>
  );
}
