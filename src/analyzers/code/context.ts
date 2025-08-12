import type { CodeContext, CodeAnalysisOptions, CursorPosition } from '../../types/code.js';
import { SimpleCodeParser } from './simple-parser.js';
import { readFileContent, getFileInfo, findRelatedFiles } from '../../utils/file.js';
import { logger } from '../../utils/logger.js';
import { codeContextCache, createCacheKey } from '../../utils/cache.js';

export class CodeContextAnalyzer {
  private parser = new SimpleCodeParser();

  async analyzeFile(
    filePath: string, 
    workspaceRoot: string,
    options: CodeAnalysisOptions = { depth: 'shallow', includeComments: true, includeTypes: true }
  ): Promise<CodeContext> {
    const timer = logger.startTimer();
    
    try {
      const cacheKey = createCacheKey('context', filePath, JSON.stringify(options));
      const cached = codeContextCache.get(cacheKey);
      if (cached) {
        logger.debug('Using cached code context', { filePath });
        return cached as CodeContext;
      }

      logger.info('Analyzing code context', { filePath, options });

      const fileInfo = await getFileInfo(filePath);
      const content = await readFileContent(filePath);

      if (!this.isSupportedLanguage(fileInfo.language)) {
        throw new Error(`Unsupported language: ${fileInfo.language}`);
      }

      const parseResult = this.parser.parseCode(content, fileInfo.language);

      // Filter based on cursor position if provided
      if (options.cursorPosition) {
        this.filterByCursorPosition(parseResult, options.cursorPosition);
      }

      const context: CodeContext = {
        file: fileInfo,
        functions: parseResult.functions,
        classes: parseResult.classes,
        imports: parseResult.imports,
        exports: parseResult.exports,
        variables: parseResult.variables
      };

      // Enhanced analysis for deep mode
      if (options.depth === 'deep') {
        await this.enhanceContext(context, content, workspaceRoot);
      }

      codeContextCache.set(cacheKey, context);
      
      timer.done({ 
        message: 'Code context analysis completed',
        result: `${context.functions.length} functions, ${context.classes.length} classes`
      });

      return context;

    } catch (error) {
      logger.error('Failed to analyze code context', { 
        filePath, 
        error: (error as Error).message 
      });
      throw new Error(`Failed to analyze code context for ${filePath}: ${(error as Error).message}`);
    }
  }

  async getRelatedContext(
    filePath: string,
    workspaceRoot: string,
    maxDepth: number = 2
  ): Promise<{
    main: CodeContext;
    related: Array<{
      path: string;
      context: CodeContext;
      relationship: 'import' | 'export' | 'test' | 'similar';
    }>;
  }> {
    const timer = logger.startTimer();

    try {
      const mainContext = await this.analyzeFile(filePath, workspaceRoot, { depth: 'shallow', includeComments: false, includeTypes: false });
      const relatedFiles = await findRelatedFiles(filePath, workspaceRoot);

      const related: Array<{
        path: string;
        context: CodeContext;
        relationship: 'import' | 'export' | 'test' | 'similar';
      }> = [];

      // Analyze imported files
      for (const importInfo of mainContext.imports.slice(0, maxDepth)) {
        try {
          const importPath = this.resolveImportPath(importInfo.module, filePath, workspaceRoot);
          if (importPath) {
            const context = await this.analyzeFile(importPath, workspaceRoot, { depth: 'shallow', includeComments: false, includeTypes: false });
            related.push({
              path: importPath,
              context,
              relationship: 'import'
            });
          }
        } catch (error) {
          logger.warn('Failed to analyze imported file', { 
            import: importInfo.module, 
            error: (error as Error).message 
          });
        }
      }

      // Analyze test files
      for (const testPath of relatedFiles.tests.slice(0, maxDepth)) {
        try {
          const context = await this.analyzeFile(testPath, workspaceRoot, { depth: 'shallow', includeComments: false, includeTypes: false });
          related.push({
            path: testPath,
            context,
            relationship: 'test'
          });
        } catch (error) {
          logger.warn('Failed to analyze test file', { 
            testPath, 
            error: (error as Error).message 
          });
        }
      }

      // Analyze similar files
      for (const similarPath of relatedFiles.similar.slice(0, maxDepth)) {
        try {
          const context = await this.analyzeFile(similarPath, workspaceRoot, { depth: 'shallow', includeComments: false, includeTypes: false });
          related.push({
            path: similarPath,
            context,
            relationship: 'similar'
          });
        } catch (error) {
          logger.warn('Failed to analyze similar file', { 
            similarPath, 
            error: (error as Error).message 
          });
        }
      }

      timer.done({ 
        message: 'Related context analysis completed',
        result: `${related.length} related files analyzed`
      });

      return { main: mainContext, related };

    } catch (error) {
      logger.error('Failed to get related context', { 
        filePath, 
        error: (error as Error).message 
      });
      throw new Error(`Failed to get related context for ${filePath}: ${(error as Error).message}`);
    }
  }

  private isSupportedLanguage(language: string): boolean {
    return ['typescript', 'javascript'].includes(language);
  }

  private filterByCursorPosition(parseResult: any, cursor: CursorPosition): void {
    // Filter functions and classes that contain the cursor position
    parseResult.functions = parseResult.functions.filter((func: any) => 
      cursor.line >= func.startLine && cursor.line <= func.endLine
    );

    parseResult.classes = parseResult.classes.filter((cls: any) => 
      cursor.line >= cls.startLine && cursor.line <= cls.endLine
    );

    logger.debug('Filtered by cursor position', { 
      cursor, 
      functionsFound: parseResult.functions.length,
      classesFound: parseResult.classes.length
    });
  }

  private async enhanceContext(context: CodeContext, content: string, workspaceRoot: string): Promise<void> {
    // Add documentation extraction
    this.extractDocumentation(context, content);
    
    // Add complexity analysis
    this.analyzeComplexity(context, content);
    
    // Add usage patterns
    await this.analyzeUsagePatterns(context, workspaceRoot);
  }

  private extractDocumentation(context: CodeContext, content: string): void {
    const lines = content.split('\n');

    // Extract JSDoc comments for functions
    for (const func of context.functions) {
      const docComment = this.findDocComment(lines, func.startLine - 1);
      if (docComment) {
        func.documentation = docComment;
      }
    }

    // Extract JSDoc comments for classes
    for (const cls of context.classes) {
      const docComment = this.findDocComment(lines, cls.startLine - 1);
      if (docComment) {
        cls.documentation = docComment;
      }
    }

    logger.debug('Documentation extracted', { 
      functionsWithDocs: context.functions.filter(f => f.documentation).length,
      classesWithDocs: context.classes.filter(c => c.documentation).length
    });
  }

  private findDocComment(lines: string[], lineIndex: number): string | undefined {
    let docLines: string[] = [];
    let currentLine = lineIndex - 1;

    // Look backwards for JSDoc comment
    while (currentLine >= 0) {
      const line = lines[currentLine]?.trim();
      if (!line) {
        currentLine--;
        continue;
      }

      if (line.endsWith('*/')) {
        docLines.unshift(line);
        // Find the start of the comment
        while (currentLine >= 0) {
          const commentLine = lines[currentLine]?.trim();
          docLines.unshift(commentLine);
          if (commentLine?.startsWith('/**')) {
            break;
          }
          currentLine--;
        }
        break;
      } else if (line.startsWith('//')) {
        docLines.unshift(line);
        currentLine--;
      } else {
        break;
      }
    }

    if (docLines.length > 0) {
      return docLines.join('\n').replace(/^\s*\/\*\*|\*\/\s*$/g, '').replace(/^\s*\*\s?/gm, '');
    }

    return undefined;
  }

  private analyzeComplexity(context: CodeContext, content: string): void {
    // Simple cyclomatic complexity analysis
    for (const func of context.functions) {
      const funcContent = this.extractFunctionContent(content, func);
      func.documentation = (func.documentation || '') + this.calculateComplexity(funcContent);
    }
  }

  private extractFunctionContent(content: string, func: any): string {
    const lines = content.split('\n');
    return lines.slice(func.startLine - 1, func.endLine).join('\n');
  }

  private calculateComplexity(content: string): string {
    const complexityKeywords = ['if', 'else', 'while', 'for', 'switch', 'case', 'catch', '&&', '||', '?'];
    let complexity = 1; // Base complexity

    for (const keyword of complexityKeywords) {
      const matches = content.match(new RegExp(`\\b${keyword}\\b`, 'g'));
      if (matches) {
        complexity += matches.length;
      }
    }

    return `\nComplexity: ${complexity}`;
  }

  private async analyzeUsagePatterns(context: CodeContext, workspaceRoot: string): Promise<void> {
    // This could be enhanced to analyze how functions/classes are used across the codebase
    logger.debug('Usage patterns analysis placeholder', { workspaceRoot });
  }

  private resolveImportPath(importModule: string, currentFile: string, workspaceRoot: string): string | null {
    // Simple import resolution - could be enhanced with proper module resolution
    if (importModule.startsWith('.')) {
      // Relative import
      const { dirname, resolve } = require('path');
      const resolved = resolve(dirname(currentFile), importModule);
      
      // Try different extensions
      const extensions = ['.ts', '.tsx', '.js', '.jsx'];
      for (const ext of extensions) {
        try {
          const withExt = resolved + ext;
          return withExt;
        } catch {
          continue;
        }
      }
    }

    // Could add node_modules resolution logic here
    return null;
  }
}