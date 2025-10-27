import { config } from 'dotenv';
import path from 'path';

// Load .env file from the server directory
// Use override: true to force .env values to take precedence over system environment variables
config({ 
  path: path.resolve(process.cwd(), '.env'),
  override: true  // This ensures .env file overrides existing env vars
});

console.log('✓ Loaded OPENAI_API_KEY from .env:', process.env.OPENAI_API_KEY ? 'sk-...' + process.env.OPENAI_API_KEY.slice(-4) : 'NOT FOUND');

// Verify that OPENAI_API_KEY is available
if (!process.env.OPENAI_API_KEY) {
  console.warn('⚠️  Warning: OPENAI_API_KEY not found in environment variables.');
  console.warn('   Some tests that require OpenAI API access may be skipped or fail.');
  console.warn('   Please ensure .env file exists with OPENAI_API_KEY set.');
}

