//import * as fse from 'fs-extra';
import { promises as fs } from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import type { ToolResult } from './types.js';

const MAX_FILE_SIZE = 50 * 1024; // 50KB limit

/**
 * List contents of a directory (non-recursive)
 */
export async function listDirectory(
  rootPath: string,
  targetPath: string = '.'
): Promise<ToolResult> {
  try {
    const fullPath = path.resolve(rootPath, targetPath);
    
    // Security: ensure we're within rootPath
    if (!fullPath.startsWith(path.resolve(rootPath))) {
      return {
        success: false,
        error: 'Path outside workspace boundary',
      };
    }

    let stat;
    try {
        stat = await fs.stat(fullPath);
    } catch (err){
        return {
            success: false,
            error: 'Directory does not exist',
        }
    }
    if (!stat.isDirectory()) {
      return {
        success: false,
        error: 'Path is not a directory',
      };
    }

    //const entries = await fse.readdir(fullPath, { withFileTypes: true });
    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    const items = entries
      .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
      .map(e => ({
        name: e.name,
        type: e.isDirectory() ? 'directory' : 'file',
        path: path.join(targetPath, e.name),
      }));

    return {
      success: true,
      data: {
        path: targetPath,
        items,
        count: items.length,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Read file content (with size limits)
 */
export async function readFile(
  rootPath: string,
  filePath: string,
  maxLines?: number
): Promise<ToolResult> {
  try {
    const fullPath = path.resolve(rootPath, filePath);
    
    // Security check
    if (!fullPath.startsWith(path.resolve(rootPath))) {
      return {
        success: false,
        error: 'Path outside workspace boundary',
      };
    }

    
    let stat;
    try{
        stat = await fs.stat(fullPath);
    } catch (err){
        return {
            success: false,
            error: 'File does not exist',
        }
    }
    if (!stat.isFile()) {
      return {
        success: false,
        error: 'Path is not a file',
      };
    }

    if (stat.size > MAX_FILE_SIZE) {
      return {
        success: false,
        error: `File too large (${stat.size} bytes). Maximum: ${MAX_FILE_SIZE} bytes`,
        data: {
          size: stat.size,
          maxSize: MAX_FILE_SIZE,
        },
      };
    }

    //let content = await fse.readFile(fullPath, 'utf-8');
    let content = await fs.readFile(fullPath, 'utf-8');
    
    // Optionally limit to first N lines
    if (maxLines) {
      const lines = content.split('\n');
      if (lines.length > maxLines) {
        content = lines.slice(0, maxLines).join('\n');
        content += `\n... (${lines.length - maxLines} more lines)`;
      }
    }

    return {
      success: true,
      data: {
        path: filePath,
        content,
        size: stat.size,
        lines: content.split('\n').length,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Find files matching a glob pattern
 */
export async function globFiles(
  rootPath: string,
  pattern: string,
  maxResults: number = 50
): Promise<ToolResult> {
  try {
    const files = await glob(pattern, {
      cwd: rootPath,
      ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
      nodir: true,
      absolute: false,
    });

    const limited = files.slice(0, maxResults);

    return {
      success: true,
      data: {
        pattern,
        files: limited,
        count: limited.length,
        hasMore: files.length > maxResults,
        totalFound: files.length,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

// Tool schemas for LLM
export const fileToolSchemas = [
  {
    type: 'function' as const,
    function: {
      name: 'list_directory',
      description: 'List files and directories in a given path. Non-recursive. Use this to explore the project structure.',
      parameters: {
        type: 'object',
        properties: {
          targetPath: {
            type: 'string',
            description: 'Relative path from project root (default: "." for root directory)',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_file',
      description: 'Read the contents of a file. Limited to 50KB files. Use this to examine specific files.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file from project root',
          },
          maxLines: {
            type: 'number',
            description: 'Optional: limit to first N lines (useful for large files)',
          },
        },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'glob_files',
      description: 'Find files matching a glob pattern (e.g., "**/*.ts" for all TypeScript files). Returns up to 50 results.',
      parameters: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'Glob pattern to match files (e.g., "**/*.tsx", "src/**/*.test.ts")',
          },
          maxResults: {
            type: 'number',
            description: 'Maximum number of results to return (default: 50)',
          },
        },
        required: ['pattern'],
      },
    },
  },
];