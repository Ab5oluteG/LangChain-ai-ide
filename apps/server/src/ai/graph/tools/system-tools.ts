import { promises as fs } from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import type { ToolResult } from './types.js';

const execAsync = promisify(exec);

/**
 * Delete a file from the filesystem
 */
export async function deleteFile(
  rootPath: string,
  filePath: string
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
        error: 'File or directory does not exist',
      };
    }

    // Delete file or directory
    if (stat.isDirectory()) {
      await fs.rm(fullPath, { recursive: true, force: true });
      return {
        success: true,
        data: {
          path: filePath,
          type: 'directory',
          message: 'Directory deleted successfully',
        },
      };
    } else {
      await fs.unlink(fullPath);
      return {
        success: true,
        data: {
          path: filePath,
          type: 'file',
          message: 'File deleted successfully',
        },
      };
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Install dependencies using the appropriate package manager
 */
export async function installDependencies(
  rootPath: string,
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'pip',
  packages?: string[],
  isDev: boolean = false
): Promise<ToolResult> {
  try {
    let command: string;
    
    switch (packageManager) {
      case 'npm':
        if (packages && packages.length > 0) {
          command = `npm install ${isDev ? '--save-dev' : '--save'} ${packages.join(' ')}`;
        } else {
          command = 'npm install';
        }
        break;
      
      case 'pnpm':
        if (packages && packages.length > 0) {
          command = `pnpm add ${isDev ? '--save-dev' : ''} ${packages.join(' ')}`;
        } else {
          command = 'pnpm install';
        }
        break;
      
      case 'yarn':
        if (packages && packages.length > 0) {
          command = `yarn add ${isDev ? '--dev' : ''} ${packages.join(' ')}`;
        } else {
          command = 'yarn install';
        }
        break;
      
      case 'pip':
        if (packages && packages.length > 0) {
          command = `pip install ${packages.join(' ')}`;
        } else {
          return {
            success: false,
            error: 'pip requires specific packages to be specified',
          };
        }
        break;
      
      default:
        return {
          success: false,
          error: `Unknown package manager: ${packageManager}`,
        };
    }

    console.log(`[Install] Running: ${command}`);
    const { stdout, stderr } = await execAsync(command, { 
      cwd: rootPath,
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    });

    return {
      success: true,
      data: {
        packageManager,
        packages: packages || 'all dependencies',
        command,
        output: stdout,
        warnings: stderr || undefined,
        message: packages 
          ? `Successfully installed: ${packages.join(', ')}`
          : 'Successfully installed all dependencies',
      },
    };
  } catch (error: any) {
    return {
      success: false,
      error: `Installation failed: ${error.message}`,
      data: {
        stdout: error.stdout,
        stderr: error.stderr,
      },
    };
  }
}

/**
 * Execute a shell command in the project directory
 */
export async function executeCommand(
  rootPath: string,
  command: string,
  timeout: number = 30000 // 30 second default timeout
): Promise<ToolResult> {
  try {
    const absoluteRootPath = path.resolve(rootPath);
    // Security: Block potentially dangerous commands
    const dangerousPatterns = [
      /rm\s+-rf\s+\/(?!\s*[a-zA-Z])/i, // rm -rf / (but allow rm -rf /some/path)
      /:\(\)\{.*\}/i,                   // Fork bombs
      /dd\s+if=.*of=\/dev\//i,          // dd to system devices
      /mkfs/i,                           // Formatting commands
      />\s*\/dev\/sd/i,                 // Writing to disk devices
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(command)) {
        return {
          success: false,
          error: 'Command blocked: potentially dangerous operation detected',
        };
      }
    }

    console.log(`[Execute] Running: ${command}`);
    console.log(`[Execute] Working directory: ${absoluteRootPath}`);
    const { stdout, stderr } = await execAsync(command, { 
      cwd: absoluteRootPath,
      timeout,
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      env: { 
        ...process.env,
        PWD: absoluteRootPath,  // Explicitly set PWD
      },
    });

    return {
      success: true,
      data: {
        command,
        workingDirectory: absoluteRootPath,
        stdout: stdout || '(no output)',
        stderr: stderr || undefined,
        message: 'Command executed successfully',
      },
    };
  } catch (error: any) {
    // Check if it was a timeout
    if (error.killed && error.signal === 'SIGTERM') {
      return {
        success: false,
        error: `Command timed out after ${timeout}ms`,
        data: {
          stdout: error.stdout,
          stderr: error.stderr,
        },
      };
    }

    return {
      success: false,
      error: `Command failed with exit code ${error.code}: ${error.message}`,
      data: {
        command,
        exitCode: error.code,
        stdout: error.stdout,
        stderr: error.stderr,
      },
    };
  }
}

// Tool schemas for LLM
export const systemToolSchemas = [
  {
    type: 'function' as const,
    function: {
      name: 'delete_file',
      description: 'Delete a file or directory from the filesystem. For directories, recursively deletes all contents. Use with caution as this operation cannot be undone.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file or directory to delete from project root',
          },
        },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'install_dependencies',
      description: 'Install project dependencies using npm, pnpm, yarn, or pip. Can install specific packages or all dependencies from package.json/requirements.txt.',
      parameters: {
        type: 'object',
        properties: {
          packageManager: {
            type: 'string',
            enum: ['npm', 'pnpm', 'yarn', 'pip'],
            description: 'Package manager to use',
          },
          packages: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional: specific package names to install. If omitted, installs all dependencies from package.json/requirements.txt',
          },
          isDev: {
            type: 'boolean',
            description: 'Install as dev dependency (default: false). Not applicable for pip',
          },
        },
        required: ['packageManager'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'execute_command',
      description: 'Execute a shell command in the project directory. Useful for running builds, tests, scripts, or any other command-line operations. Output is captured and returned. Dangerous commands are blocked for safety.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: 'Shell command to execute (e.g., "npm run build", "git status", "ls -la")',
          },
          timeout: {
            type: 'number',
            description: 'Maximum execution time in milliseconds (default: 30000ms = 30s)',
          },
        },
        required: ['command'],
      },
    },
  },
];