import { readFile, stat, readdir } from 'fs/promises';
import { join, extname, normalize, relative, dirname } from 'path';
import { glob } from 'glob';
import type { FileInfo } from '../types/code.js';
import { logger } from './logger.js';

export const MAX_FILE_SIZE = 1024 * 1024; // 1MB
export const SUPPORTED_EXTENSIONS = ['.ts', '.js', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.cpp', '.c', '.h'];

export function isValidFilePath(filePath: string): boolean {
  const normalized = normalize(filePath);
  return !normalized.includes('..');
}

export function getLanguageFromExtension(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  
  const languageMap: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript', 
    '.jsx': 'javascript',
    '.py': 'python',
    '.go': 'go',
    '.rs': 'rust',
    '.java': 'java',
    '.cpp': 'cpp',
    '.c': 'c',
    '.h': 'c'
  };

  return languageMap[ext] ?? 'unknown';
}

export function isSupportedFile(filePath: string): boolean {
  const ext = extname(filePath).toLowerCase();
  return SUPPORTED_EXTENSIONS.includes(ext);
}

export async function getFileInfo(filePath: string): Promise<FileInfo> {
  try {
    const stats = await stat(filePath);
    
    return {
      path: filePath,
      language: getLanguageFromExtension(filePath),
      size: stats.size,
      lastModified: stats.mtime,
      encoding: 'utf-8'
    };
  } catch (error) {
    logger.error('Failed to get file info', { filePath, error: (error as Error).message });
    throw new Error(`Failed to get file info for ${filePath}: ${(error as Error).message}`);
  }
}

export async function readFileContent(filePath: string): Promise<string> {
  try {
    if (!isValidFilePath(filePath)) {
      throw new Error('Invalid file path');
    }

    const stats = await stat(filePath);
    if (stats.size > MAX_FILE_SIZE) {
      throw new Error(`File too large: ${stats.size} bytes (max: ${MAX_FILE_SIZE})`);
    }

    const content = await readFile(filePath, 'utf-8');
    return content;
  } catch (error) {
    logger.error('Failed to read file', { filePath, error: (error as Error).message });
    throw new Error(`Failed to read file ${filePath}: ${(error as Error).message}`);
  }
}

export async function findFiles(
  pattern: string, 
  workspaceRoot: string,
  options?: { ignore?: string[] }
): Promise<string[]> {
  try {
    const files = await glob(pattern, {
      cwd: workspaceRoot,
      ignore: [
        'node_modules/**',
        '.git/**',
        'dist/**',
        'build/**',
        'coverage/**',
        '.next/**',
        '.cache/**',
        ...(options?.ignore ?? [])
      ],
      absolute: true
    });

    return files.filter(isSupportedFile);
  } catch (error) {
    logger.error('Failed to find files', { pattern, workspaceRoot, error: (error as Error).message });
    throw new Error(`Failed to find files with pattern ${pattern}: ${(error as Error).message}`);
  }
}

export async function findRelatedFiles(filePath: string, workspaceRoot: string): Promise<{
  tests: string[];
  similar: string[];
}> {
  const relativePath = relative(workspaceRoot, filePath);
  const dir = dirname(relativePath);
  const baseName = relative(workspaceRoot, filePath).replace(extname(filePath), '');
  
  // Find test files
  const testPatterns = [
    `**/${baseName}.test.*`,
    `**/${baseName}.spec.*`,
    `**/test/**/*${baseName}*.*`,
    `**/tests/**/*${baseName}*.*`,
    `**/__tests__/**/*${baseName}*.*`
  ];

  const tests: string[] = [];
  for (const pattern of testPatterns) {
    const found = await findFiles(pattern, workspaceRoot);
    tests.push(...found);
  }

  // Find similar files (same directory, similar naming)
  const similarPattern = `${dir}/**/*`;
  const allFiles = await findFiles(similarPattern, workspaceRoot);
  const similar = allFiles.filter(file => 
    file !== filePath && 
    !tests.includes(file) &&
    file.includes(baseName.split('/').pop() ?? '')
  );

  return {
    tests: [...new Set(tests)],
    similar: [...new Set(similar)]
  };
}

export async function getDirectoryFiles(dirPath: string): Promise<string[]> {
  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);
      
      if (entry.isFile() && isSupportedFile(fullPath)) {
        files.push(fullPath);
      } else if (entry.isDirectory() && !entry.name.startsWith('.')) {
        const subFiles = await getDirectoryFiles(fullPath);
        files.push(...subFiles);
      }
    }

    return files;
  } catch (error) {
    logger.error('Failed to read directory', { dirPath, error: (error as Error).message });
    return [];
  }
}

export function isTestFile(filePath: string): boolean {
  const testIndicators = [
    '.test.',
    '.spec.',
    '__tests__',
    '/test/',
    '/tests/'
  ];

  return testIndicators.some(indicator => filePath.includes(indicator));
}

export function isDocumentationFile(filePath: string): boolean {
  const docIndicators = [
    'README',
    'CHANGELOG',
    'CONTRIBUTING',
    'LICENSE',
    'DOCS',
    '/docs/',
    '.md',
    '.rst',
    '.txt'
  ];

  const upperPath = filePath.toUpperCase();
  return docIndicators.some(indicator => upperPath.includes(indicator.toUpperCase()));
}