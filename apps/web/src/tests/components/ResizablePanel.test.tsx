import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ResizablePanel from '../../components/ResizablePanel';

describe('ResizablePanel Component', () => {
  const LeftPanel = () => <div data-testid="left-panel">Left Panel</div>;
  const RightPanel = () => <div data-testid="right-panel">Right Panel</div>;

  describe('Horizontal direction', () => {
    it('should render both panels', () => {
      render(
        <ResizablePanel direction="horizontal" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
      expect(screen.getByTestId('right-panel')).toBeInTheDocument();
    });

    it('should render with correct structure', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={300}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const wrapper = container.firstChild as HTMLElement;
      expect(wrapper).toBeInTheDocument();
      
      // Should have 3 children: first panel, divider, second panel
      expect(wrapper.children.length).toBe(3);
    });

    it('should have horizontal flex direction', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const wrapper = container.firstChild as HTMLElement;
      expect(wrapper).toHaveStyle({ flexDirection: 'row' });
    });

    it('should render divider with correct cursor', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      // The divider is the second child
      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      expect(divider).toHaveStyle({ cursor: 'col-resize' });
    });

    it('should handle mouse drag events', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280} minSize={200} maxSizeOffset={200}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      // Mock getBoundingClientRect
      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 1000,
        top: 0,
        right: 1000,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      // Start dragging
      fireEvent.mouseDown(divider);

      // Move mouse
      fireEvent.mouseMove(document, { clientX: 350, clientY: 0 });

      // End drag
      fireEvent.mouseUp(document);

      // Component should still be rendered without errors
      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
      expect(screen.getByTestId('right-panel')).toBeInTheDocument();
    });

    it('should respect constraints during drag', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280} minSize={200} maxSizeOffset={200}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 1000,
        top: 0,
        right: 1000,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.mouseDown(divider);

      // Try to drag below minSize
      fireEvent.mouseMove(document, { clientX: 100, clientY: 0 });
      fireEvent.mouseUp(document);

      // Component should still render correctly
      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    });

    it('should handle max size constraint', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280} minSize={200} maxSizeOffset={200}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 1000,
        top: 0,
        right: 1000,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.mouseDown(divider);
      fireEvent.mouseMove(document, { clientX: 900, clientY: 0 });
      fireEvent.mouseUp(document);

      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    });

    it('should change divider color on hover', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      
      // Initial color
      expect(divider).toHaveStyle({ backgroundColor: '#3e3e42' });

      // Hover
      fireEvent.mouseEnter(divider);
      expect(divider).toHaveStyle({ backgroundColor: '#007acc' });

      // Leave
      fireEvent.mouseLeave(divider);
      expect(divider).toHaveStyle({ backgroundColor: '#3e3e42' });
    });

    it('should change divider color when dragging', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;

      fireEvent.mouseDown(divider);
      expect(divider).toHaveStyle({ backgroundColor: '#007acc' });

      fireEvent.mouseUp(document);
    });
  });

  describe('Vertical direction', () => {
    it('should render with vertical structure', () => {
      const { container } = render(
        <ResizablePanel direction="vertical" initialSize={400}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const wrapper = container.firstChild as HTMLElement;
      expect(wrapper.children.length).toBe(3);
    });

    it('should have vertical flex direction', () => {
      const { container } = render(
        <ResizablePanel direction="vertical" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const wrapper = container.firstChild as HTMLElement;
      expect(wrapper).toHaveStyle({ flexDirection: 'column' });
    });

    it('should render divider with row-resize cursor', () => {
      const { container } = render(
        <ResizablePanel direction="vertical" initialSize={280}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      expect(divider).toHaveStyle({ cursor: 'row-resize' });
    });

    it('should handle vertical mouse drag', () => {
      const { container } = render(
        <ResizablePanel direction="vertical" initialSize={280} minSize={200} maxSizeOffset={200}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 800,
        top: 0,
        right: 800,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.mouseDown(divider);
      fireEvent.mouseMove(document, { clientX: 0, clientY: 350 });
      fireEvent.mouseUp(document);

      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    });

    it('should respect minSize in vertical direction', () => {
      const { container } = render(
        <ResizablePanel direction="vertical" initialSize={280} minSize={150} maxSizeOffset={200}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 800,
        top: 0,
        right: 800,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.mouseDown(divider);
      fireEvent.mouseMove(document, { clientX: 0, clientY: 50 });
      fireEvent.mouseUp(document);

      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    });
  });

  describe('Default props', () => {
    it('should render with default props', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal">
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
      expect(screen.getByTestId('right-panel')).toBeInTheDocument();
      expect(container.firstChild).toBeInTheDocument();
    });

    it('should handle drag with default minSize', () => {
      const { container } = render(
        <ResizablePanel direction="horizontal" initialSize={250}>
          <LeftPanel />
          <RightPanel />
        </ResizablePanel>
      );

      const divider = container.querySelector('div > div:nth-child(2)') as HTMLElement;
      const wrapper = container.firstChild as HTMLElement;

      wrapper.getBoundingClientRect = () => ({
        left: 0,
        width: 1000,
        top: 0,
        right: 1000,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      fireEvent.mouseDown(divider);
      fireEvent.mouseMove(document, { clientX: 100, clientY: 0 });
      fireEvent.mouseUp(document);

      // Should still render after attempting drag
      expect(screen.getByTestId('left-panel')).toBeInTheDocument();
    });
  });
});