import type { 
  FunctionInfo, 
  ClassInfo, 
  ImportInfo, 
  ExportInfo, 
  VariableInfo,
  Parameter
} from '../../types/code.js';
import { logger } from '../../utils/logger.js';

export interface ParseResult {
  functions: FunctionInfo[];
  classes: ClassInfo[];
  imports: ImportInfo[];
  exports: ExportInfo[];
  variables: VariableInfo[];
}

export class SimpleCodeParser {
  parseCode(code: string, language: string): ParseResult {
    try {
      const timer = logger.startTimer();
      
      const lines = code.split('\n');
      const functions = this.extractFunctions(lines);
      const classes = this.extractClasses(lines);
      const imports = this.extractImports(lines);
      const exports = this.extractExports(lines);
      const variables = this.extractVariables(lines);

      timer.done({ message: 'Simple code parsing completed' });

      return {
        functions,
        classes,
        imports,
        exports,
        variables
      };
    } catch (error) {
      logger.error('Failed to parse code', { 
        language, 
        error: (error as Error).message 
      });
      throw new Error(`Failed to parse ${language} code: ${(error as Error).message}`);
    }
  }

  private extractFunctions(lines: string[]): FunctionInfo[] {
    const functions: FunctionInfo[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Match function declarations
      const functionMatch = line.match(/(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/);
      if (functionMatch) {
        const name = functionMatch[1];
        const paramString = functionMatch[2];
        const parameters = this.parseParameters(paramString);
        const isAsync = line.includes('async');
        const isExported = line.includes('export');
        
        // Find function end (simple heuristic)
        let endLine = i + 1;
        let braceCount = 0;
        let foundStart = false;
        
        for (let j = i; j < lines.length; j++) {
          const searchLine = lines[j];
          for (const char of searchLine) {
            if (char === '{') {
              braceCount++;
              foundStart = true;
            } else if (char === '}') {
              braceCount--;
              if (foundStart && braceCount === 0) {
                endLine = j + 1;
                break;
              }
            }
          }
          if (foundStart && braceCount === 0) break;
        }
        
        functions.push({
          name,
          startLine: i + 1,
          endLine,
          parameters,
          isAsync,
          isExported
        });
      }
      
      // Match arrow functions
      const arrowMatch = line.match(/(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\([^)]*\)\s*=>/);
      if (arrowMatch) {
        const name = arrowMatch[1];
        const isAsync = line.includes('async');
        const isExported = line.includes('export');
        
        functions.push({
          name,
          startLine: i + 1,
          endLine: i + 1, // Simple assumption
          parameters: [],
          isAsync,
          isExported
        });
      }
    }
    
    return functions;
  }

  private extractClasses(lines: string[]): ClassInfo[] {
    const classes: ClassInfo[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      const classMatch = line.match(/(?:export\s+)?class\s+(\w+)(?:\s+extends\s+(\w+))?/);
      if (classMatch) {
        const name = classMatch[1];
        const extendsClass = classMatch[2];
        const isExported = line.includes('export');
        
        // Find class end
        let endLine = i + 1;
        let braceCount = 0;
        let foundStart = false;
        
        for (let j = i; j < lines.length; j++) {
          const searchLine = lines[j];
          for (const char of searchLine) {
            if (char === '{') {
              braceCount++;
              foundStart = true;
            } else if (char === '}') {
              braceCount--;
              if (foundStart && braceCount === 0) {
                endLine = j + 1;
                break;
              }
            }
          }
          if (foundStart && braceCount === 0) break;
        }
        
        // Extract methods (simple)
        const methods: FunctionInfo[] = [];
        for (let j = i + 1; j < endLine - 1; j++) {
          const methodLine = lines[j].trim();
          const methodMatch = methodLine.match(/(?:async\s+)?(\w+)\s*\([^)]*\)/);
          if (methodMatch && !methodLine.includes('=') && !methodLine.includes('//')) {
            methods.push({
              name: methodMatch[1],
              startLine: j + 1,
              endLine: j + 1,
              parameters: [],
              isAsync: methodLine.includes('async'),
              isExported: false
            });
          }
        }
        
        classes.push({
          name,
          startLine: i + 1,
          endLine,
          methods,
          properties: [], // Simplified
          extends: extendsClass,
          isExported
        });
      }
    }
    
    return classes;
  }

  private extractImports(lines: string[]): ImportInfo[] {
    const imports: ImportInfo[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      const importMatch = line.match(/import\s+(.+?)\s+from\s+['"](.*?)['"]/);
      if (importMatch) {
        const importClause = importMatch[1];
        const module = importMatch[2];
        const isTypeOnly = line.includes('import type');
        
        // Parse import clause (simplified)
        const importItems: Array<{ name: string; alias?: string; isDefault?: boolean }> = [];
        
        if (importClause.includes('{')) {
          // Named imports
          const namedMatch = importClause.match(/\{([^}]+)\}/);
          if (namedMatch) {
            const namedImports = namedMatch[1].split(',').map(s => s.trim());
            for (const namedImport of namedImports) {
              const aliasMatch = namedImport.match(/(\w+)(?:\s+as\s+(\w+))?/);
              if (aliasMatch) {
                importItems.push({
                  name: aliasMatch[1],
                  alias: aliasMatch[2]
                });
              }
            }
          }
        } else {
          // Default import
          const defaultMatch = importClause.match(/(\w+)/);
          if (defaultMatch) {
            importItems.push({
              name: defaultMatch[1],
              isDefault: true
            });
          }
        }
        
        imports.push({
          module,
          imports: importItems,
          isTypeOnly,
          line: i + 1
        });
      }
    }
    
    return imports;
  }

  private extractExports(lines: string[]): ExportInfo[] {
    const exports: ExportInfo[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Export function
      if (line.match(/export\s+(?:async\s+)?function\s+(\w+)/)) {
        const match = line.match(/export\s+(?:async\s+)?function\s+(\w+)/);
        if (match) {
          exports.push({
            name: match[1],
            type: 'function',
            isDefault: false,
            line: i + 1
          });
        }
      }
      
      // Export class
      if (line.match(/export\s+class\s+(\w+)/)) {
        const match = line.match(/export\s+class\s+(\w+)/);
        if (match) {
          exports.push({
            name: match[1],
            type: 'class',
            isDefault: false,
            line: i + 1
          });
        }
      }
      
      // Export default
      if (line.match(/export\s+default/)) {
        const functionMatch = line.match(/export\s+default\s+(?:async\s+)?function\s+(\w+)/);
        const classMatch = line.match(/export\s+default\s+class\s+(\w+)/);
        
        if (functionMatch) {
          exports.push({
            name: functionMatch[1],
            type: 'function',
            isDefault: true,
            line: i + 1
          });
        } else if (classMatch) {
          exports.push({
            name: classMatch[1],
            type: 'class',
            isDefault: true,
            line: i + 1
          });
        }
      }
    }
    
    return exports;
  }

  private extractVariables(lines: string[]): VariableInfo[] {
    const variables: VariableInfo[] = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      const varMatch = line.match(/(?:export\s+)?(const|let|var)\s+(\w+)/);
      if (varMatch && !line.includes('=') && !line.includes('function')) {
        const isConst = varMatch[1] === 'const';
        const name = varMatch[2];
        const isExported = line.includes('export');
        
        variables.push({
          name,
          isConst,
          isExported,
          line: i + 1,
          scope: 'global' // Simplified
        });
      }
    }
    
    return variables;
  }

  private parseParameters(paramString: string): Parameter[] {
    if (!paramString.trim()) return [];
    
    const params = paramString.split(',').map(p => p.trim());
    return params.map(param => {
      const match = param.match(/(\w+)(?:\s*=\s*(.+))?/);
      if (match) {
        return {
          name: match[1],
          optional: !!match[2],
          defaultValue: match[2]
        };
      }
      return { name: param };
    });
  }
}