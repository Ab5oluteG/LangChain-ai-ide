import Database from 'better-sqlite3';
import { readFileSync, mkdirSync } from 'fs';
import { existsSync } from 'fs';
import * as path from 'path';
import * as os from 'os';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DB_DIR = path.join(os.homedir(), '.langchain-ai-ide');
const DB_PATH = path.join(DB_DIR, 'app.db');

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (db) return db;

  // Ensure directory exists
  if (!existsSync(DB_DIR)) {
    mkdirSync(DB_DIR, { recursive: true });
  }

  // Open database
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Run migrations
  migrate(db);

  return db;
}

function migrate(db: Database.Database) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf-8');
  
  // Split by semicolon and execute each statement
  const statements = schema
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const stmt of statements) {
    db.exec(stmt);
  }

  // Migration: Add graph_state column if it doesn't exist
  try {
    db.exec(`ALTER TABLE conversations ADD COLUMN graph_state TEXT`);
    console.log('Added graph_state column to conversations table');
  } catch (error: any) {
    // Column already exists, ignore
    if (!error.message.includes('duplicate column name')) {
      console.error('Migration error:', error);
    }
  }

  console.log('Database migrations completed');
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}