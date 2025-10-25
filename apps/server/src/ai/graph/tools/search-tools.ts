import { ripgrepSearch } from '../../utils/ripgrep.js';
import { semanticSearch } from '../../utils/embeddings.js';
import type { ToolResult } from './types.js';

/**
 * Search code using ripgrep (text/regex search)
 */
export async function ripgrepSearchTool(
  rootPath: string,
  pattern: string,
  options: {
    ignoreCase?: boolean;
    fileType?: string;
    maxCount?: number;
  } = {}
): Promise<ToolResult> {
  try {
    const matches = await ripgrepSearch(rootPath, pattern, {
      ignoreCase: options.ignoreCase ?? true,
      fileType: options.fileType,
      maxCount: options.maxCount ?? 10,
    });

    return {
      success: true,
      data: {
        pattern,
        matches: matches.map(m => ({
          file: m.filePath,
          line: m.lineNumber,
          content: m.line,
          match: m.matchText,
        })),
        count: matches.length,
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
 * Search code using semantic similarity (embeddings)
 */
export async function semanticSearchTool(
  rootPath: string,
  query: string,
  topK: number = 5
): Promise<ToolResult> {
  try {
    const results = await semanticSearch(rootPath, query, topK);

    return {
      success: true,
      data: {
        query,
        results: results.map(r => ({
          file: r.filePath,
          content: r.chunkText.substring(0, 500), // Limit chunk size
          similarity: r.similarity,
        })),
        count: results.length,
      },
    };
  } catch (error: any) {
    // Semantic search might fail if no embeddings exist - that's okay
    return {
      success: false,
      error: `Semantic search unavailable: ${error.message}`,
      data: {
        hint: 'Try using ripgrep_search instead for text-based searching',
      },
    };
  }
}

// Tool schemas for LLM
export const searchToolSchemas = [
  {
    type: 'function' as const,
    function: {
      name: 'ripgrep_search',
      description: 'Search for text/regex patterns in code files using ripgrep. Fast and supports regex. Use this for finding specific code, functions, or patterns.',
      parameters: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'Text or regex pattern to search for (e.g., "function login", "class.*Component")',
          },
          ignoreCase: {
            type: 'boolean',
            description: 'Case-insensitive search (default: true)',
          },
          fileType: {
            type: 'string',
            description: 'Filter by file type (e.g., "ts", "tsx", "py", "js")',
          },
          maxCount: {
            type: 'number',
            description: 'Maximum results per file (default: 10)',
          },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'semantic_search',
      description: 'Search code by semantic meaning using embeddings. Use this for conceptual searches when you need to understand what code does something. May not be available for all projects.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Natural language description of what you are looking for (e.g., "authentication logic", "database connection")',
          },
          topK: {
            type: 'number',
            description: 'Number of results to return (default: 5)',
          },
        },
        required: ['query'],
      },
    },
  },
];