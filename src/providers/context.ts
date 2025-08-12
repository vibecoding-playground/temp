import type { 
  CodeSenseContext, 
  ContextQuery, 
  WorkspaceInfo,
  ContextMetadata
} from '../types/context.js';
import type { RelatedFiles } from '../types/code.js';
import { CodeContextAnalyzer } from '../analyzers/code/context.js';
import { GitHistoryAnalyzer } from '../analyzers/git/history.js';
import { AiInsightsGenerator } from '../integrations/gemini/insights.js';
import { findRelatedFiles, getFileInfo } from '../utils/file.js';
import { logger } from '../utils/logger.js';
import { readdir, stat } from 'fs/promises';
import { join, basename } from 'path';

export class ContextProvider {
  private codeAnalyzer: CodeContextAnalyzer;
  private gitAnalyzer: GitHistoryAnalyzer;
  private aiInsights: AiInsightsGenerator;

  constructor(private workspaceRoot: string, geminiApiKey?: string) {
    this.codeAnalyzer = new CodeContextAnalyzer();
    this.gitAnalyzer = new GitHistoryAnalyzer(workspaceRoot);
    this.aiInsights = new AiInsightsGenerator(geminiApiKey);
  }

  async getFullContext(query: ContextQuery): Promise<CodeSenseContext> {
    const overallTimer = logger.startTimer();
    const processingTimes = {
      code: 0,
      git: 0,
      dependencies: 0,
      ai: 0,
      total: 0
    };

    try {
      logger.info('Building comprehensive context', { 
        filePath: query.filePath,
        analysisDepth: query.analysisDepth
      });

      // Get workspace info
      const workspace = await this.getWorkspaceInfo();

      // Analyze code context
      const codeTimer = logger.startTimer();
      const currentFile = await this.codeAnalyzer.analyzeFile(
        query.filePath,
        this.workspaceRoot,
        {
          depth: query.analysisDepth ?? 'shallow',
          includeComments: true,
          includeTypes: true,
          cursorPosition: query.cursorPosition
        }
      );
      codeTimer.done();
      processingTimes.code = Date.now() - codeTimer['startTime'];

      // Get related files
      const relatedFiles = await this.getRelatedFiles(query.filePath);

      // Analyze git history (if enabled)
      let gitHistory;
      let gitInsights;
      if (query.includeGit !== false) {
        const gitTimer = logger.startTimer();
        try {
          gitHistory = await this.gitAnalyzer.analyzeHistory({
            filePath: query.filePath,
            maxCommits: 50
          });
          gitInsights = await this.gitAnalyzer.generateInsights(query.filePath);
        } catch (error) {
          logger.warn('Git analysis failed', { error: (error as Error).message });
          gitHistory = { commits: [], totalCommits: 0, timeRange: { earliest: new Date(), latest: new Date() }, authors: [] };
          gitInsights = { changePatterns: [], riskAssessment: { score: 0, factors: [] }, recommendedActions: [] };
        }
        gitTimer.done();
        processingTimes.git = Date.now() - gitTimer['startTime'];
      } else {
        gitHistory = { commits: [], totalCommits: 0, timeRange: { earliest: new Date(), latest: new Date() }, authors: [] };
        gitInsights = { changePatterns: [], riskAssessment: { score: 0, factors: [] }, recommendedActions: [] };
      }

      // Generate dependency graph (simplified for now)
      const depsTimer = logger.startTimer();
      const dependencies = {
        nodes: [],
        edges: [],
        cycles: []
      };
      depsTimer.done();
      processingTimes.dependencies = Date.now() - depsTimer['startTime'];

      // Generate AI insights (if enabled)
      let aiInsightsResult;
      if (query.includeAiInsights !== false) {
        const aiTimer = logger.startTimer();
        try {
          aiInsightsResult = await this.aiInsights.generateInsights(
            currentFile,
            gitHistory,
            ['quality', 'security', 'performance']
          );
        } catch (error) {
          logger.warn('AI insights generation failed', { error: (error as Error).message });
          aiInsightsResult = {
            qualityScore: 50,
            suggestions: [],
            issues: [],
            refactoringOpportunities: [],
            securityAnalysis: { riskLevel: 'low' as const, vulnerabilities: [], recommendations: [] },
            performanceAnalysis: { score: 50, bottlenecks: [], optimizations: [] }
          };
        }
        aiTimer.done();
        processingTimes.ai = Date.now() - aiTimer['startTime'];
      } else {
        aiInsightsResult = {
          qualityScore: 50,
          suggestions: [],
          issues: [],
          refactoringOpportunities: [],
          securityAnalysis: { riskLevel: 'low' as const, vulnerabilities: [], recommendations: [] },
          performanceAnalysis: { score: 50, bottlenecks: [], optimizations: [] }
        };
      }

      // Build metadata
      const metadata: ContextMetadata = {
        generatedAt: new Date(),
        analysisDepth: query.analysisDepth ?? 'shallow',
        cacheStatus: {
          code: false, // Would check cache here
          git: false,
          dependencies: false,
          ai: false
        },
        processingTime: processingTimes
      };

      const context: CodeSenseContext = {
        workspace,
        currentFile,
        relatedFiles,
        dependencies,
        gitHistory,
        gitInsights,
        aiInsights: aiInsightsResult,
        metadata
      };

      processingTimes.total = Date.now() - overallTimer['startTime'];
      
      overallTimer.done({ 
        message: 'Full context analysis completed',
        result: `${currentFile.functions.length} functions, ${gitHistory.commits.length} commits`
      });

      return context;

    } catch (error) {
      logger.error('Failed to build context', { 
        filePath: query.filePath,
        error: (error as Error).message 
      });
      throw new Error(`Failed to build context for ${query.filePath}: ${(error as Error).message}`);
    }
  }

  async getCodeContext(filePath: string, analysisDepth: 'shallow' | 'deep' = 'shallow'): Promise<CodeSenseContext['currentFile']> {
    return await this.codeAnalyzer.analyzeFile(filePath, this.workspaceRoot, {
      depth: analysisDepth,
      includeComments: true,
      includeTypes: true
    });
  }

  async getGitContext(filePath?: string): Promise<{
    history: CodeSenseContext['gitHistory'];
    insights: CodeSenseContext['gitInsights'];
  }> {
    try {
      const history = await this.gitAnalyzer.analyzeHistory({
        filePath,
        maxCommits: 100
      });

      const insights = await this.gitAnalyzer.generateInsights(filePath);

      return { history, insights };

    } catch (error) {
      logger.warn('Git context unavailable', { error: (error as Error).message });
      return {
        history: { commits: [], totalCommits: 0, timeRange: { earliest: new Date(), latest: new Date() }, authors: [] },
        insights: { changePatterns: [], riskAssessment: { score: 0, factors: [] }, recommendedActions: [] }
      };
    }
  }

  async getAiInsights(filePath: string, analysisTypes: string[] = ['quality']): Promise<CodeSenseContext['aiInsights']> {
    try {
      const codeContext = await this.getCodeContext(filePath, 'shallow');
      return await this.aiInsights.generateInsights(codeContext, undefined, analysisTypes);

    } catch (error) {
      logger.error('Failed to get AI insights', { 
        filePath,
        error: (error as Error).message 
      });
      throw error;
    }
  }

  async explainCode(codeSnippet: string, context?: { filePath?: string; functionName?: string }): Promise<string> {
    return await this.aiInsights.explainCode(codeSnippet, context);
  }

  private async getWorkspaceInfo(): Promise<WorkspaceInfo> {
    try {
      const workspaceName = basename(this.workspaceRoot);
      const configFiles = await this.findConfigFiles();
      const packageManagers = this.detectPackageManagers(configFiles);
      const workspaceType = this.detectWorkspaceType(configFiles);

      return {
        path: this.workspaceRoot,
        name: workspaceName,
        type: workspaceType,
        configFiles,
        packageManagers
      };

    } catch (error) {
      logger.warn('Failed to analyze workspace', { error: (error as Error).message });
      return {
        path: this.workspaceRoot,
        name: basename(this.workspaceRoot),
        type: 'other',
        configFiles: [],
        packageManagers: []
      };
    }
  }

  private async findConfigFiles(): Promise<string[]> {
    const configFileNames = [
      'package.json',
      'tsconfig.json',
      'pyproject.toml',
      'requirements.txt',
      'Cargo.toml',
      'go.mod',
      'pom.xml',
      'build.gradle',
      '.gitignore',
      'README.md',
      'yarn.lock',
      'package-lock.json'
    ];

    const foundFiles: string[] = [];

    for (const fileName of configFileNames) {
      try {
        const filePath = join(this.workspaceRoot, fileName);
        await stat(filePath);
        foundFiles.push(fileName);
      } catch {
        // File doesn't exist, continue
      }
    }

    return foundFiles;
  }

  private detectPackageManagers(configFiles: string[]): string[] {
    const managers: string[] = [];

    if (configFiles.includes('package.json')) {
      if (configFiles.includes('yarn.lock')) {
        managers.push('yarn');
      } else if (configFiles.includes('package-lock.json')) {
        managers.push('npm');
      } else {
        managers.push('npm'); // Default assumption
      }
    }

    if (configFiles.includes('requirements.txt') || configFiles.includes('pyproject.toml')) {
      managers.push('pip');
    }

    if (configFiles.includes('Cargo.toml')) {
      managers.push('cargo');
    }

    if (configFiles.includes('go.mod')) {
      managers.push('go');
    }

    return managers;
  }

  private detectWorkspaceType(configFiles: string[]): WorkspaceInfo['type'] {
    if (configFiles.includes('package.json')) {
      return 'npm';
    } else if (configFiles.includes('pyproject.toml') || configFiles.includes('requirements.txt')) {
      return 'python';
    } else if (configFiles.includes('go.mod')) {
      return 'go';
    } else if (configFiles.includes('Cargo.toml')) {
      return 'rust';
    } else {
      return 'other';
    }
  }

  private async getRelatedFiles(filePath: string): Promise<RelatedFiles> {
    try {
      const found = await findRelatedFiles(filePath, this.workspaceRoot);
      return {
        imports: [], // TODO: Extract from code analysis
        exports: [], // TODO: Extract from code analysis
        docs: [], // TODO: Find documentation files
        ...found
      };
    } catch (error) {
      logger.warn('Failed to find related files', { 
        filePath,
        error: (error as Error).message 
      });
      return {
        imports: [],
        exports: [],
        tests: [],
        docs: [],
        similar: []
      };
    }
  }

  async getProjectSummary(): Promise<{
    totalFiles: number;
    languages: Record<string, number>;
    topFiles: Array<{ path: string; score: number }>;
    recentActivity: string[];
  }> {
    try {
      // This would be a comprehensive project analysis
      // For now, returning a simple structure
      return {
        totalFiles: 0,
        languages: {},
        topFiles: [],
        recentActivity: []
      };
    } catch (error) {
      logger.error('Failed to get project summary', { error: (error as Error).message });
      throw error;
    }
  }
}