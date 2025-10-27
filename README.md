# AI-Assisted IDE

## Features

- **AI Coding Assistant** - Powered by OpenAI GPT-4 with function calling
- **Code Editor** - Monaco editor with syntax highlighting
- **File Explorer** - Navigate and manage your project files
- **Integrated Terminal** - Run commands directly in the IDE


## How the AI Agent Works

The AI agent is built using **LangGraph**, implementing a simplified agentic loop with human-in-the-loop approval for file modifications.

### Agent Architecture

```
    A[User Message] --> B[Agent Node]
    B --> C{Should Continue?}
    C -->|Pending Approvals| D[End - Wait for User]
    C -->|Final Response| D
    C -->|Continue| B
```

### Agent Node Flow

1. **Initialization**
   - Loads chat history (last 10 messages)
   - Adds system prompt with coding instructions
   - Includes context about open files in IDE

2. **LLM Call**
   - Calls OpenAI GPT-4 with available tools
   - Temperature: 0.7 for balanced creativity/accuracy

3. **Tool Execution**
   - **Read-only tools** (execute immediately):
     - `list_directory` - Browse project structure
     - `read_file` - Read file contents
     - `glob_files` - Find files by pattern
     - `ripgrep_search` - Fast text/regex search
     - `semantic_search` - Search by meaning using embeddings
   
   - **Approval-required tools** (wait for user):
     - `write_file` - Create or overwrite files
     - `edit_file` - Modify existing files
     - `delete_file` - Delete files/directories
     - `install_dependencies` - Install npm/pnpm/yarn/pip packages
     - `execute_command` - Run shell commands

4. **Approval System**
   - When approval-required tools are called, execution pauses
   - Action details sent to frontend via SSE
   - User can approve or reject
   - On approval: tool executes and conversation continues

5. **Iteration Control**
   - Max 25 iterations to prevent infinite loops
   - Stops when no more tool calls or final response generated

## Setup Instructions

### Prerequisites

- **Node.js** >= 18
- **pnpm** version 9
- **OpenAI API Key** 

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd langchain-ai-ide
   ```

2. **Install dependencies**
   ```bash
   pnpm install
   ```

3. **Configure environment (optional)**
   
   
   Set environment variable for OPENAI_API_KEY if you want to run unit tests
   
   
    Enter in setup screen 
   - The web app has a setup screen where you enter your API key
   - It's stored in localStorage and sent with each request

### Running the Application

**Development mode** (runs both server and web):
```bash
pnpm dev
```

This starts:
- **Server**: http://localhost:5174 (API + WebSocket)
- **Web**: http://localhost:5173 (React app)


### Individual Package Commands

## Usage Guide

### First Time Setup

1. Open http://localhost:5173 in your browser
2. Enter your OpenAI API key 
3. Select or enter your project directory path and press enter (or the Browse button)
4. Click "Continue to IDE"

### Using the IDE

**File Explorer (Left Panel):**
- Browse your project files
- Click files to open them
- Use "New File" and "New Folder" buttons to create

**Code Editor (Center-Top):**
- Edit files with full syntax highlighting
- Press `Cmd/Ctrl + S` to save
- Multiple tabs for open files
- Unsaved changes marked with dot (•)

**Terminal (Center-Bottom):**
- Run commands in your project directory
- Separate instance per session

**AI Chat (Right Panel):**
- Ask questions about your code
- Request code changes: "Add error handling to auth.ts"
- The AI can read files, search code, edit files, write files, delete files, execute shell commands, install dependencies
- Approve or reject file modifications before they're applied


**Example Prompt:**

You: "this is an empty project, I'd like to build a calculator in python with basic funtionality and a ui."



## Testing

Run tests for all packages:
```bash
pnpm -C apps/server test
pnpm -C apps/web test
```

## Known Limitations
- Agent can only really handle 1 task at a time. (Attempts were made to improve the graph to handle more complex tasks but I was unable to do so in the time permitted. Incomplete code is visible in the improve_graph branch)
- Mainly support for python and js/ts
- File size limit of 50KB per file for reading
- Semantic search requires building embeddings (first search is slow)
- Max 25 agent iterations per conversation turn (can be modified)
- Terminal output buffered (not true streaming)



