// import { ripgrepSearch } from '../../utils/ripgrep.js';
// import { semanticSearch } from '../../utils/embeddings.js';
// import * as path from 'path';
// import * as fse from 'fs-extra';
// import type { AgentStateType, SearchResult, FileContext } from '../state.js';

// export async function contextBuilderNode(state: AgentStateType): Promise<Partial<AgentStateType>> {
// console.log('[ContextBuilder] Gathering relevant code context...');
// console.log('[ContextBuilder] Root path:', state.rootPath);
// console.log('[ContextBuilder] User message:', state.userMessage);

// const searchResults: SearchResult[] = [];
// const contextFiles: FileContext[] = [];

// try {
//     // 1. Extract key terms from user message
//     const keywords = extractKeywords(state.userMessage);
//     console.log('[ContextBuilder] Keywords:', keywords);

//     // 2. Check if user is asking about the project in general
//     const isGeneralInquiry = /explore|overview|about|what is|describe|summary/i.test(state.userMessage);
    
//     if (isGeneralInquiry || (keywords.length === 0 && searchResults.length === 0)) {
//     console.log('[ContextBuilder] General inquiry detected, loading key project files...');
    
//     // Load common important files
//     const importantFiles = [
//         'README.md',
//         'package.json',
//         'pyproject.toml',
//         'Cargo.toml',
//         'go.mod',
//         'pom.xml',
//         '.gitignore',
//     ];
    
//     for (const fileName of importantFiles) {
//         const fullPath = path.join(state.rootPath, fileName);
//         if (await fse.pathExists(fullPath)) {
//         try {
//             const content = await fse.readFile(fullPath, 'utf-8');
//             contextFiles.push({
//             path: fileName,
//             content: content.slice(0, 5000),
//             relevance: 'Project metadata file',
//             });
//             console.log(`[ContextBuilder] Loaded ${fileName}`);
//         } catch (err) {
//             console.warn(`[ContextBuilder] Failed to read ${fileName}:`, err);
//         }
//         }
//     }
    
//     // Also list directory structure
//     try {
//         const entries = await fse.readdir(state.rootPath, { withFileTypes: true });
//         const structure = entries
//         .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
//         .map(e => `${e.isDirectory() ? '📁' : '📄'} ${e.name}`)
//         .join('\n');
        
//         contextFiles.push({
//         path: '.',
//         content: `Project structure:\n${structure}`,
//         relevance: 'Root directory listing',
//         });
//     } catch (err) {
//         console.warn('[ContextBuilder] Failed to list directory:', err);
//     }
//     }

//     // 3. Ripgrep for exact matches (if keywords found)
//     if (keywords.length > 0) {
//     for (const keyword of keywords.slice(0, 3)) {
//         console.log('[ContextBuilder] Searching for keyword:', keyword);
//         const matches = await ripgrepSearch(state.rootPath, keyword, {
//         maxCount: 5,
//         });

//         console.log(`[ContextBuilder] Found ${matches.length} ripgrep matches for "${keyword}"`);
//         for (const match of matches) {
//         searchResults.push({
//             type: 'ripgrep',
//             filePath: match.filePath,
//             content: match.line,
//         });
//         }
//     }
//     }

//     // 4. Semantic search (wrapped in try-catch)
//     try {
//     console.log('[ContextBuilder] Attempting semantic search...');
//     const semanticResults = await semanticSearch(state.rootPath, state.userMessage, 5);
//     console.log(`[ContextBuilder] Found ${semanticResults.length} semantic matches`);
    
//     for (const result of semanticResults) {
//         searchResults.push({
//         type: 'semantic',
//         filePath: result.filePath,
//         content: result.chunkText,
//         score: result.similarity,
//         });
//     }
//     } catch (embError: any) {
//     console.warn('[ContextBuilder] Semantic search failed (this is okay):', embError.message);
//     }

//     // 5. Add open files
//     console.log('[ContextBuilder] Processing open files:', state.openFiles?.length || 0);
//     for (const openFile of state.openFiles || []) {
//     const fullPath = path.join(state.rootPath, openFile);
//     if (await fse.pathExists(fullPath)) {
//         try {
//         const content = await fse.readFile(fullPath, 'utf-8');
//         contextFiles.push({
//             path: openFile,
//             content: content.slice(0, 5000),
//             relevance: 'Currently open in editor',
//         });
//         } catch (err) {
//         console.warn(`[ContextBuilder] Failed to read open file ${openFile}:`, err);
//         }
//     }
//     }

//     // 6. Load full content of top search result files
//     const topFiles = getTopFiles(searchResults, 3);
//     console.log('[ContextBuilder] Top files from search:', topFiles);
    
//     for (const filePath of topFiles) {
//     if (contextFiles.some(f => f.path === filePath)) continue;
    
//     const fullPath = path.join(state.rootPath, filePath);
//     if (await fse.pathExists(fullPath)) {
//         try {
//         const stat = await fse.stat(fullPath);
//         if (stat.size > 100000) {
//             console.log(`[ContextBuilder] Skipping large file: ${filePath} (${stat.size} bytes)`);
//             continue;
//         }
        
//         const content = await fse.readFile(fullPath, 'utf-8');
//         contextFiles.push({
//             path: filePath,
//             content: content.slice(0, 5000),
//             relevance: 'Found via search',
//         });
//         } catch (err) {
//         console.warn(`[ContextBuilder] Failed to read file ${filePath}:`, err);
//         }
//     }
//     }

//     console.log(`[ContextBuilder] Final context: ${searchResults.length} search results, ${contextFiles.length} files`);

//     return {
//     searchResults,
//     contextFiles,
//     };
// } catch (error) {
//     console.error('[ContextBuilder] Error:', error);
//     return {
//     searchResults: [],
//     contextFiles: [],
//     error: 'Failed to gather context',
//     };
// }
// }

// function extractKeywords(message: string): string[] {
//   // Simple keyword extraction - can be enhanced with NLP
//   const words = message
//     .toLowerCase()
//     .split(/\s+/)
//     .filter(w => w.length > 3)
//     .filter(w => !['this', 'that', 'what', 'where', 'when', 'how'].includes(w));
  
//   return [...new Set(words)]; // Deduplicate
// }

// function getTopFiles(results: SearchResult[], limit: number): string[] {
//   const fileCounts = new Map<string, number>();
  
//   for (const result of results) {
//     const count = fileCounts.get(result.filePath) || 0;
//     fileCounts.set(result.filePath, count + 1);
//   }

//   return Array.from(fileCounts.entries())
//     .sort((a, b) => b[1] - a[1])
//     .slice(0, limit)
//     .map(([path]) => path);
// }