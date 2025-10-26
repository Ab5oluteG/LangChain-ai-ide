import { 
  listDirectory, 
  readFile, 
  writeFile,
  editFile,
  globFiles, 
  fileToolSchemas 
} from './file-tools.js';
  import { 
    ripgrepSearchTool, 
    semanticSearchTool, 
    searchToolSchemas 
  } from './search-tools.js';
  import {
    deleteFile,
    installDependencies,
    executeCommand,
    systemToolSchemas,
  } from './system-tools.js';
  import type { ToolResult, ToolCall } from './types.js';

  // Export all tools
  export const tools = {
    list_directory: listDirectory,
    read_file: readFile,
    write_file: writeFile,
    edit_file: editFile,
    glob_files: globFiles,
    ripgrep_search: ripgrepSearchTool,
    semantic_search: semanticSearchTool,
    delete_file: deleteFile,
    install_dependencies: installDependencies,
    execute_command: executeCommand,
  };

  // Export all tool schemas
  export const allToolSchemas = [
    ...fileToolSchemas,
    ...searchToolSchemas,
    ...systemToolSchemas,
  ];

  // Tool executor
  export async function executeTool(
    toolName: string,
    args: Record<string, any>,
    rootPath: string
  ): Promise<ToolResult> {
    console.log(`[Tool] Executing ${toolName} with args:`, args);

    try {
      switch (toolName) {
        case 'list_directory':
          return await listDirectory(rootPath, args.targetPath || '.');
        
        case 'read_file':
          return await readFile(rootPath, args.filePath, args.maxLines);
        
        case 'write_file': 
          return await writeFile(rootPath, args.filePath, args.content);
        
        case 'edit_file': 
          return await editFile(
            rootPath, 
            args.filePath, 
            args.oldString, 
            args.newString, 
            args.replaceAll || false
          );
        
        case 'glob_files':
          return await globFiles(rootPath, args.pattern, args.maxResults);
        
        case 'ripgrep_search':
          return await ripgrepSearchTool(rootPath, args.pattern, {
            ignoreCase: args.ignoreCase,
            fileType: args.fileType,
            maxCount: args.maxCount,
          });
        
        case 'semantic_search':
          return await semanticSearchTool(rootPath, args.query, args.topK);
        
        case 'delete_file':
          return await deleteFile(rootPath, args.filePath);
        
        case 'install_dependencies':
          return await installDependencies(
            rootPath, 
            args.packageManager, 
            args.packages,
            args.isDev
          );
        
        case 'execute_command':
          return await executeCommand(
            rootPath, 
            args.command, 
            args.timeout
          );
        
        default:
          return {
            success: false,
            error: `Unknown tool: ${toolName}`,
          };
      }
    } catch (error: any) {
      console.error(`[Tool] Error executing ${toolName}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  export type { ToolResult, ToolCall };
  export { fileToolSchemas, searchToolSchemas, systemToolSchemas };