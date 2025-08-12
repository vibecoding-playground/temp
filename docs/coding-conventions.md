# CodeSense MCP - Coding Conventions

## 🎯 Core Principles

### 1. Simplicity First (POC Sprint Mode)
- **Start with the dumbest thing that could possibly work**
- **Prefer single files over complex module hierarchies**
- **Hardcode reasonable defaults initially**
- **Focus on immediate functionality over future-proofing**

### 2. Code Quality Standards
- **Type Safety**: Strict TypeScript configuration
- **Readability**: Self-documenting code with clear naming
- **Consistency**: Uniform patterns across the codebase
- **Performance**: Efficient algorithms and memory usage

## 📝 TypeScript Style Guide

### File Naming
```
snake_case for directories: analyzers/code_parser/
kebab-case for files: git-history.ts, code-context.ts
PascalCase for classes: CodeAnalyzer, GitHistoryProvider
camelCase for functions/variables: analyzeContext, getRelatedFiles
UPPER_CASE for constants: MAX_FILE_SIZE, DEFAULT_CACHE_TTL
```

### Code Structure
```typescript
// 1. External imports
import { readFile } from 'fs/promises';
import { parse } from '@babel/parser';

// 2. Internal imports (absolute paths)
import { CodeContext } from '../types/code.js';
import { logger } from '../utils/logger.js';

// 3. Type definitions
interface LocalInterface {
  // properties
}

// 4. Constants
const DEFAULT_OPTIONS = {
  depth: 'shallow' as const,
  includeComments: true
};

// 5. Main implementation
export class CodeAnalyzer {
  // implementation
}

// 6. Helper functions (if needed)
function helperFunction() {
  // implementation
}
```

### Naming Conventions

#### Functions
```typescript
// Verbs for actions
analyzeCode()
parseFile()
extractContext()
generateInsights()

// get* for data retrieval
getFileInfo()
getGitHistory()
getRelatedFiles()

// is*/has*/can* for boolean returns
isValidFile()
hasGitHistory()
canAnalyzeFile()
```

#### Classes
```typescript
// Noun + descriptive suffix
CodeAnalyzer
GitHistoryProvider
DependencyMapper
ContextProvider

// Service pattern for stateful services
CacheService
LoggingService
```

#### Interfaces & Types
```typescript
// Interface with descriptive name
interface CodeContext
interface GitCommit
interface AnalysisOptions

// Type aliases for complex types
type AnalysisDepth = 'shallow' | 'deep';
type FileLanguage = 'typescript' | 'javascript' | 'python';
```

## 🏗 Module Organization

### Barrel Exports
```typescript
// src/analyzers/index.ts
export { CodeAnalyzer } from './code/analyzer.js';
export { GitHistoryProvider } from './git/history.js';
export { DependencyMapper } from './dependency/mapper.js';

// src/types/index.ts
export type * from './code.js';
export type * from './git.js';
export type * from './context.js';
```

### Dependency Management
```typescript
// ✅ Good: Clear dependency hierarchy
src/server/ → src/providers/ → src/analyzers/ → src/utils/

// ❌ Bad: Circular dependencies
src/analyzers/ ↔ src/providers/
```

## 🔧 Error Handling

### Error Types
```typescript
// Custom error classes for different scenarios
export class CodeAnalysisError extends Error {
  constructor(
    message: string,
    public readonly filePath: string,
    public readonly line?: number
  ) {
    super(message);
    this.name = 'CodeAnalysisError';
  }
}

export class GitError extends Error {
  constructor(message: string, public readonly command: string) {
    super(message);
    this.name = 'GitError';
  }
}
```

### Error Handling Pattern
```typescript
// Result pattern for expected failures
type Result<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

async function analyzeFile(path: string): Promise<Result<CodeContext>> {
  try {
    const context = await performAnalysis(path);
    return { success: true, data: context };
  } catch (error) {
    return { 
      success: false, 
      error: new CodeAnalysisError(`Failed to analyze ${path}`, path)
    };
  }
}
```

## 📊 Logging Strategy

### Log Levels
```typescript
// Use structured logging with context
logger.debug('Starting code analysis', { filePath, options });
logger.info('Analysis completed', { filePath, duration, functionsFound });
logger.warn('Large file detected', { filePath, size });
logger.error('Analysis failed', { filePath, error: error.message });
```

### Performance Logging
```typescript
// Performance monitoring for bottlenecks
const timer = logger.startTimer();
const result = await expensiveOperation();
timer.done({ message: 'Operation completed', result: 'success' });
```

## 🧪 Testing Conventions

### Test File Naming
```
src/analyzers/code/parser.ts
tests/unit/analyzers/code/parser.test.ts

src/providers/context.ts  
tests/integration/providers/context.test.ts
```

### Test Structure
```typescript
describe('CodeAnalyzer', () => {
  let analyzer: CodeAnalyzer;
  
  beforeEach(() => {
    analyzer = new CodeAnalyzer();
  });

  describe('analyzeFile', () => {
    it('should extract functions from TypeScript file', async () => {
      // Arrange
      const filePath = 'fixtures/sample.ts';
      
      // Act
      const result = await analyzer.analyzeFile(filePath);
      
      // Assert
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.functions).toHaveLength(3);
        expect(result.data.functions[0].name).toBe('sampleFunction');
      }
    });
  });
});
```

## 🚀 Performance Guidelines

### Caching Strategy
```typescript
// Memory cache for frequently accessed data
const cache = new Map<string, { data: any; timestamp: number }>();

// File system cache for expensive computations  
const cacheDir = path.join(os.tmpdir(), 'codesense-cache');
```

### Async Patterns
```typescript
// ✅ Concurrent processing when possible
const [codeContext, gitHistory, dependencies] = await Promise.all([
  analyzeCode(filePath),
  getGitHistory(filePath),
  analyzeDependencies(filePath)
]);

// ✅ Streaming for large datasets
async function* processLargeRepository(repoPath: string) {
  for await (const file of walkDirectory(repoPath)) {
    yield await analyzeFile(file);
  }
}
```

## 🔒 Security Guidelines

### Input Validation
```typescript
// Validate file paths to prevent path traversal
function validateFilePath(filePath: string): boolean {
  const normalized = path.normalize(filePath);
  return !normalized.includes('..');
}

// Sanitize user inputs
function sanitizeQuery(query: string): string {
  return query.replace(/[<>\"']/g, '');
}
```

### API Key Management
```typescript
// Environment variable validation
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY environment variable is required');
}

// Never log sensitive data
logger.info('API request sent', { 
  endpoint: '/generate', 
  apiKey: '[REDACTED]' 
});
```

## 📦 Package.json Configuration

### Scripts
```json
{
  "scripts": {
    "dev": "tsx watch src/server/index.ts",
    "build": "tsc",
    "test": "jest",
    "test:watch": "jest --watch",
    "lint": "eslint src/**/*.ts",
    "lint:fix": "eslint src/**/*.ts --fix",
    "type-check": "tsc --noEmit"
  }
}
```

### Dependencies Strategy
- **Minimal dependencies**: Only add what's absolutely necessary
- **Prefer mature, well-maintained packages**
- **Regular security audits**: `npm audit`

## 🔄 Git Workflow

### Commit Message Format
```
type(scope): description

feat(analyzer): add TypeScript AST parsing
fix(git): handle repositories without commits
docs(readme): update installation instructions
test(context): add integration tests for context provider
refactor(cache): extract cache interface
```

### Branch Strategy
```
main: Production-ready code
develop: Integration branch for features
feature/*: Individual features
hotfix/*: Critical bug fixes
```

## 📋 Code Review Checklist

### Before Submitting PR
- [ ] All tests pass
- [ ] TypeScript compilation successful
- [ ] Linting issues resolved
- [ ] Performance impact considered
- [ ] Security implications reviewed
- [ ] Documentation updated if needed

### Review Criteria
- [ ] Code follows established patterns
- [ ] Error handling is appropriate
- [ ] Performance is acceptable
- [ ] Security best practices followed
- [ ] Tests provide adequate coverage