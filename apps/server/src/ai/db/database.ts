import Database from 'better-sqlite3';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as os from 'os';

const DB_DIR = path.join(os.homedir(), '.langchain-ai-ide');
const DB_PATH = path.join(DB_DIR, 'app.db');

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (db) return db;

  // Ensure directory exists
  fs.ensureDirSync(DB_DIR);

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
  const schema = fs.readFileSync(schemaPath, 'utf-8');
  
  // Split by semicolon and execute each statement
  const statements = schema
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const stmt of statements) {
    db.exec(stmt);
  }

  console.log('Database migrations completed');
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}