import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FileTree from '../../components/FileTree';
import * as api from '../../api';

vi.mock('../../api');

describe('FileTree Component', () => {
  const mockOnOpenFile = vi.fn();
  const mockOnSelectDir = vi.fn();
  const mockOnRefresh = vi.fn();
  const testRoot = '/test/root';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Initial rendering', () => {
    it('should render empty tree when no items', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => {
        expect(api.fsApi.list).toHaveBeenCalledWith(testRoot, '');
      });
    });

    it('should render files and directories', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'file1.txt', isDir: false },
        { name: 'folder1', isDir: true },
      ]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/file1.txt/)).toBeInTheDocument();
        expect(screen.getByText(/folder1/)).toBeInTheDocument();
      });
    });

    it('should display error message on load failure', async () => {
      vi.mocked(api.fsApi.list).mockRejectedValue(new Error('Access denied'));

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Access denied/)).toBeInTheDocument();
      });
    });
  });

  describe('File interactions', () => {
    it('should call onOpenFile when file is clicked', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'test.txt', isDir: false },
      ]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/test.txt/));

      const fileButton = screen.getByText(/test.txt/);
      await userEvent.click(fileButton);

      expect(mockOnOpenFile).toHaveBeenCalledWith('test.txt');
    });

    it('should highlight selected file', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'selected.txt', isDir: false },
        { name: 'other.txt', isDir: false },
      ]);

      render(
        <FileTree
          root={testRoot}
          selectedPath="selected.txt"
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/selected.txt/));

      const selectedButton = screen.getByText(/selected.txt/).closest('button');
      const otherButton = screen.getByText(/other.txt/).closest('button');

      expect(selectedButton).toHaveStyle({ background: '#094771' });
      expect(otherButton).not.toHaveStyle({ background: '#094771' });
    });
  });

  describe('Directory interactions', () => {
    it('should expand directory on click', async () => {
      vi.mocked(api.fsApi.list)
        .mockResolvedValueOnce([{ name: 'folder', isDir: true }])
        .mockResolvedValueOnce([{ name: 'nested.txt', isDir: false }]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/folder/));

      const folderButton = screen.getByText(/folder/);
      await userEvent.click(folderButton);

      await waitFor(() => {
        expect(screen.getByText(/nested.txt/)).toBeInTheDocument();
      });

      expect(mockOnSelectDir).toHaveBeenCalledWith('folder');
      expect(api.fsApi.list).toHaveBeenCalledWith(testRoot, 'folder');
    });

    it('should collapse directory on second click', async () => {
      vi.mocked(api.fsApi.list)
        .mockResolvedValueOnce([{ name: 'folder', isDir: true }])
        .mockResolvedValueOnce([{ name: 'nested.txt', isDir: false }]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/folder/));

      const folderButton = screen.getByText(/folder/);
      
      // Expand
      await userEvent.click(folderButton);
      await waitFor(() => screen.getByText(/nested.txt/));

      // Collapse
      await userEvent.click(folderButton);
      await waitFor(() => {
        expect(screen.queryByText(/nested.txt/)).not.toBeInTheDocument();
      });
    });

    it('should highlight current directory', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'currentDir', isDir: true },
        { name: 'otherDir', isDir: true },
      ]);

      render(
        <FileTree
          root={testRoot}
          currentDir="currentDir"
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/currentDir/));

      const currentButton = screen.getByText(/currentDir/).closest('button');
      const otherButton = screen.getByText(/otherDir/).closest('button');

      expect(currentButton).toHaveStyle({ background: '#3a3d41' });
      expect(otherButton).not.toHaveStyle({ background: '#3a3d41' });
    });
  });

  describe('Delete functionality', () => {
    it('should show confirmation before deleting file', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'test.txt', isDir: false },
      ]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/test.txt/));

      const deleteButton = screen.getByTitle('Delete');
      await userEvent.click(deleteButton);

      expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('Delete file'));
      expect(api.fsApi.del).not.toHaveBeenCalled();

      confirmSpy.mockRestore();
    });

    it('should delete file when confirmed', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'test.txt', isDir: false },
      ]);
      vi.mocked(api.fsApi.del).mockResolvedValue({ ok: true });

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/test.txt/));

      const deleteButton = screen.getByTitle('Delete');
      await userEvent.click(deleteButton);

      await waitFor(() => {
        expect(api.fsApi.del).toHaveBeenCalledWith(testRoot, 'test.txt');
        expect(mockOnRefresh).toHaveBeenCalled();
      });

      confirmSpy.mockRestore();
    });

    it('should show different confirmation for directory', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'folder', isDir: true },
      ]);

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/folder/));

      const deleteButton = screen.getByTitle('Delete');
      await userEvent.click(deleteButton);

      expect(confirmSpy).toHaveBeenCalledWith(
        expect.stringContaining('Delete folder')
      );

      confirmSpy.mockRestore();
    });

    it('should show alert on delete error', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
      
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'test.txt', isDir: false },
      ]);
      vi.mocked(api.fsApi.del).mockRejectedValue(new Error('Permission denied'));

      render(
        <FileTree
          root={testRoot}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/test.txt/));

      const deleteButton = screen.getByTitle('Delete');
      await userEvent.click(deleteButton);

      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledWith(
          expect.stringContaining('Permission denied')
        );
      });

      confirmSpy.mockRestore();
      alertSpy.mockRestore();
    });
  });

  describe('Tree refresh', () => {
    it('should reload tree when version changes', async () => {
      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'file1.txt', isDir: false },
      ]);

      const { rerender } = render(
        <FileTree
          root={testRoot}
          version={0}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/file1.txt/));
      expect(api.fsApi.list).toHaveBeenCalledTimes(1);

      vi.mocked(api.fsApi.list).mockResolvedValue([
        { name: 'file2.txt', isDir: false },
      ]);

      rerender(
        <FileTree
          root={testRoot}
          version={1}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => {
        expect(api.fsApi.list).toHaveBeenCalledTimes(2);
      });
    });

    it('should maintain expanded directories on refresh', async () => {
      vi.mocked(api.fsApi.list)
        .mockResolvedValueOnce([{ name: 'folder', isDir: true }])
        .mockResolvedValueOnce([{ name: 'nested.txt', isDir: false }])
        .mockResolvedValueOnce([{ name: 'folder', isDir: true }])
        .mockResolvedValueOnce([{ name: 'nested.txt', isDir: false }]);

      const { rerender } = render(
        <FileTree
          root={testRoot}
          version={0}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      await waitFor(() => screen.getByText(/folder/));

      // Expand folder
      const folderButton = screen.getByText(/folder/);
      await userEvent.click(folderButton);
      await waitFor(() => screen.getByText(/nested.txt/));

      // Trigger refresh
      rerender(
        <FileTree
          root={testRoot}
          version={1}
          onOpenFile={mockOnOpenFile}
          onSelectDir={mockOnSelectDir}
          onRefresh={mockOnRefresh}
        />
      );

      // Should still be expanded
      await waitFor(() => {
        expect(screen.getByText(/nested.txt/)).toBeInTheDocument();
      });
    });
  });
});