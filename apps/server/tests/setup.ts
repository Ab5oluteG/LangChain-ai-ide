import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// Get the directory of this file (tests/)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

config({ 
  path: resolve(__dirname, '..', '.env'),
  override: true 
});

console.log('Test setup: Environment variables loaded');
console.log('OpenAI API Key available:', !!process.env.OPENAI_API_KEY);
console.log('Loaded from:', resolve(__dirname, '..', '.env'));

