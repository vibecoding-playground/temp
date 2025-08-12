import { CodeContext, RelatedFiles, DependencyGraph } from './code.js';
import { GitHistory, GitInsights } from './git.js';

export interface CodeSenseContext {
  workspace: WorkspaceInfo;
  currentFile: CodeContext;
  relatedFiles: RelatedFiles;
  dependencies: DependencyGraph;
  gitHistory: GitHistory;
  gitInsights: GitInsights;
  aiInsights: AiInsights;
  metadata: ContextMetadata;
}

export interface WorkspaceInfo {
  path: string;
  name: string;
  type: 'npm' | 'python' | 'go' | 'rust' | 'other';
  configFiles: string[];
  packageManagers: string[];
}

export interface AiInsights {
  qualityScore: number;
  suggestions: AiSuggestion[];
  issues: AiIssue[];
  refactoringOpportunities: RefactoringOpportunity[];
  securityAnalysis: SecurityAnalysis;
  performanceAnalysis: PerformanceAnalysis;
}

export interface AiSuggestion {
  type: 'improvement' | 'optimization' | 'style' | 'best-practice';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  codeExample?: string;
  line?: number;
}

export interface AiIssue {
  type: 'bug' | 'warning' | 'error' | 'security' | 'performance';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  line?: number;
  column?: number;
  suggestion?: string;
}

export interface RefactoringOpportunity {
  type: 'extract-function' | 'extract-class' | 'remove-duplication' | 'simplify' | 'optimize';
  impact: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  affectedLines: number[];
  estimatedEffort: string;
}

export interface SecurityAnalysis {
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  vulnerabilities: SecurityVulnerability[];
  recommendations: string[];
}

export interface SecurityVulnerability {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  line?: number;
  mitigation: string;
}

export interface PerformanceAnalysis {
  score: number;
  bottlenecks: PerformanceBottleneck[];
  optimizations: PerformanceOptimization[];
}

export interface PerformanceBottleneck {
  type: 'memory' | 'cpu' | 'io' | 'network';
  description: string;
  line?: number;
  impact: 'low' | 'medium' | 'high';
}

export interface PerformanceOptimization {
  type: 'algorithmic' | 'caching' | 'lazy-loading' | 'bundling';
  description: string;
  estimatedImprovement: string;
  effort: 'low' | 'medium' | 'high';
}

export interface ContextMetadata {
  generatedAt: Date;
  analysisDepth: 'shallow' | 'deep';
  cacheStatus: {
    code: boolean;
    git: boolean;
    dependencies: boolean;
    ai: boolean;
  };
  processingTime: {
    code: number;
    git: number;
    dependencies: number;
    ai: number;
    total: number;
  };
}

export interface ContextQuery {
  filePath: string;
  analysisDepth?: 'shallow' | 'deep';
  includeGit?: boolean;
  includeDependencies?: boolean;
  includeAiInsights?: boolean;
  cursorPosition?: {
    line: number;
    column: number;
  };
}

export interface ContextCache {
  key: string;
  data: Partial<CodeSenseContext>;
  timestamp: Date;
  ttl: number;
}