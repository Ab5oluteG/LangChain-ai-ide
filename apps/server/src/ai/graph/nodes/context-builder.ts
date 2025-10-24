import { ripgrepSearch } from '../../utils/ripgrep.js';
import { semanticSearch } from '../../utils/embeddings.js';
import * as path from 'path';
import * as fse from 'fs-extra';
import type { AgentStateType, SearchResult, FileContext } from '../state.js';

export async function contextBuilderNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
  console.log('[ContextBuilder] Gathering relevant code context...');

  const searchResults: SearchResult[] = [];
  const contextFiles: FileContext[] = [];

  try {
    // 1. Extract key terms from user message (simple extraction)
    const keywords = extractKeywords(state.userMessage);
    console.log('[ContextBuilder] Keywords:', keywords);

    // 2. Ripgrep for exact matches
    for (const keyword of keywords.slice(0, 3)) { // Top 3 keywords
      const matches = await ripgrepSearch(state.rootPath, keyword, {
        maxCount: 5,
        fileType: 'ts', // Can be made dynamic
      });

      for (const match of matches) {
        searchResults.push({
          type: 'ripgrep',
          filePath: match.filePath,
          content: match.line,
        });
      }
    }

    // 3. Semantic search for relevant code
    const semanticResults = await semanticSearch(state.rootPath, state.userMessage, 5);
    for (const result of semanticResults) {
      searchResults.push({
        type: 'semantic',
        filePath: result.filePath,
        content: result.chunkText,
        score: result.similarity,
      });
    }

    // 4. Add open files (user is probably working on them)
    for (const openFile of state.openFiles || []) {
      const fullPath = path.join(state.rootPath, openFile);
      if (await fse.pathExists(fullPath)) {
        const content = await fse.readFile(fullPath, 'utf-8');
        contextFiles.push({
          path: openFile,
          content,
          relevance: 'Currently open in editor',
        });
      }
    }

    // 5. Load full content of top search result files
    const topFiles = getTopFiles(searchResults, 3);
    for (const filePath of topFiles) {
      if (contextFiles.some(f => f.path === filePath)) continue; // Skip if already added
      
      const fullPath = path.join(state.rootPath, filePath);
      if (await fse.pathExists(fullPath)) {
        const content = await fse.readFile(fullPath, 'utf-8');
        contextFiles.push({
          path: filePath,
          content,
          relevance: 'Found via search',
        });
      }
    }

    console.log(`[ContextBuilder] Found ${searchResults.length} search results, ${contextFiles.length} files`);

    return {
      searchResults,
      contextFiles,
    };
  } catch (error) {
    console.error('[ContextBuilder] Error:', error);
    return {
      searchResults: [],
      contextFiles: [],
      error: 'Failed to gather context',
    };
  }
}

function extractKeywords(message: string): string[] {
  // Simple keyword extraction - can be enhanced with NLP
  const words = message
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w.length > 3)
    .filter(w => !['this', 'that', 'what', 'where', 'when', 'how'].includes(w));
  
  return [...new Set(words)]; // Deduplicate
}

function getTopFiles(results: SearchResult[], limit: number): string[] {
  const fileCounts = new Map<string, number>();
  
  for (const result of results) {
    const count = fileCounts.get(result.filePath) || 0;
    fileCounts.set(result.filePath, count + 1);
  }

  return Array.from(fileCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([path]) => path);
}