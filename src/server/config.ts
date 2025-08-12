import { config as dotenvConfig } from 'dotenv';
import { resolve } from 'path';
import type { ServerConfig } from './server.js';

// Load environment variables
dotenvConfig();

function getWorkspaceRoot(): string {
  // Priority order:
  // 1. Command line argument
  // 2. Environment variable
  // 3. Current working directory
  
  const args = process.argv.slice(2);
  const workspaceArg = args.find(arg => arg.startsWith('--workspace='));
  
  if (workspaceArg) {
    return resolve(workspaceArg.split('=')[1]);
  }
  
  if (process.env.CODESENSE_WORKSPACE) {
    return resolve(process.env.CODESENSE_WORKSPACE);
  }
  
  return process.cwd();
}

function getGeminiApiKey(): string | undefined {
  // Priority order:
  // 1. Command line argument
  // 2. Environment variable GEMINI_API_KEY
  // 3. Environment variable GOOGLE_API_KEY
  
  const args = process.argv.slice(2);
  const keyArg = args.find(arg => arg.startsWith('--gemini-key='));
  
  if (keyArg) {
    return keyArg.split('=')[1];
  }
  
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
}

function getLogLevel(): 'debug' | 'info' | 'warn' | 'error' {
  const level = process.env.LOG_LEVEL?.toLowerCase() || 'info';
  
  if (['debug', 'info', 'warn', 'error'].includes(level)) {
    return level as 'debug' | 'info' | 'warn' | 'error';
  }
  
  return 'info';
}

export const config: ServerConfig = {
  workspaceRoot: getWorkspaceRoot(),
  geminiApiKey: getGeminiApiKey(),
  logLevel: getLogLevel()
};

// Validate required configuration
if (!config.workspaceRoot) {
  console.error('ERROR: Workspace root is required. Set CODESENSE_WORKSPACE or use --workspace=<path>');
  process.exit(1);
}

// Log configuration (without sensitive data)
console.log('CodeSense MCP Server Configuration:');
console.log(`  Workspace: ${config.workspaceRoot}`);
console.log(`  Gemini API: ${config.geminiApiKey ? 'Configured' : 'Not configured'}`);
console.log(`  Log Level: ${config.logLevel}`);

export default config;