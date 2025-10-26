//apps/server/src/ai/graph/tools/file-tools.ts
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
 * Write file content (create or overwrite)
 */
export async function writeFile(
  rootPath: string,
  filePath: string,
  content: string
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

    // Ensure parent directory exists
    const dir = path.dirname(fullPath);
    await fs.mkdir(dir, { recursive: true });

    // Write the file
    await fs.writeFile(fullPath, content, 'utf-8');

    return {
      success: true,
      data: {
        path: filePath,
        size: content.length,
        message: 'File written successfully',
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
 * Edit file by replacing old string with new string
 */
export async function editFile(
  rootPath: string,
  filePath: string,
  oldString: string,
  newString: string,
  replaceAll: boolean = false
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

    // Check if file exists
    let stat;
    try {
      stat = await fs.stat(fullPath);
    } catch (err) {
      return {
        success: false,
        error: 'File does not exist. Use write_file to create a new file.',
      };
    }

    if (!stat.isFile()) {
      return {
        success: false,
        error: 'Path is not a file',
      };
    }

    // Read current content
    const content = await fs.readFile(fullPath, 'utf-8');

    // Check if old string exists
    if (!content.includes(oldString)) {
      return {
        success: false,
        error: `String not found in file: "${oldString.substring(0, 100)}${oldString.length > 100 ? '...' : ''}"`,
      };
    }

    // Count occurrences
    const occurrences = (content.match(new RegExp(oldString.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;

    if (occurrences > 1 && !replaceAll) {
      return {
        success: false,
        error: `String appears ${occurrences} times in file. Set replaceAll=true to replace all instances, or provide a more specific string with surrounding context.`,
      };
    }

    // Perform replacement
    const newContent = replaceAll 
      ? content.replaceAll(oldString, newString)
      : content.replace(oldString, newString);

    // Write back
    await fs.writeFile(fullPath, newContent, 'utf-8');

    return {
      success: true,
      data: {
        path: filePath,
        replacements: replaceAll ? occurrences : 1,
        message: `Successfully replaced ${replaceAll ? occurrences : 1} instance(s)`,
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
      description: 'List files and directories in a given path. Non-recursive. Use this to explore the project structure. Good for understanding the codebase layout.',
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
      description: 'Read the contents of a file. Limited to 50KB files. ALWAYS read a file before editing it to understand its current contents and context.',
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
      name: 'write_file',
      description: 'Write content to a file (create new or overwrite existing). Creates parent directories if needed. Prefer editing existing files over overwriting when possible.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file from project root',
          },
          content: {
            type: 'string',
            description: 'Full content to write to the file',
          },
        },
        required: ['filePath', 'content'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'edit_file',
      description: 'Edit an existing file by replacing exact text matches. The oldString must match exactly (including whitespace). CRITICAL: Always read the file first to get the exact text to replace.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file from project root',
          },
          oldString: {
            type: 'string',
            description: 'Exact string to find and replace (must match exactly including all whitespace)',
          },
          newString: {
            type: 'string',
            description: 'New string to replace the old string with',
          },
          replaceAll: {
            type: 'boolean',
            description: 'If true, replace all occurrences. If false (default), only replace if string appears once',
          },
        },
        required: ['filePath', 'oldString', 'newString'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'glob_files',
      description: 'Find files matching a glob pattern (e.g., "**/*.ts" for all TypeScript files). Returns up to 50 results. Useful for finding files when you don\'t know exact paths.',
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