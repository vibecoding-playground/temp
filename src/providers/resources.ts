import type { McpResource, ResourceContent } from '../types/mcp.js';
import { ContextProvider } from './context.js';
import { logger } from '../utils/logger.js';
import { readFileContent } from '../utils/file.js';

export class ResourcesProvider {
  private contextProvider: ContextProvider;

  constructor(workspaceRoot: string, geminiApiKey?: string) {
    this.contextProvider = new ContextProvider(workspaceRoot, geminiApiKey);
  }

  getResources(): McpResource[] {
    return [
      {
        uri: 'code_context://',
        name: 'Code Context',
        description: 'Access to code analysis and context information',
        mimeType: 'application/json'
      },
      {
        uri: 'git_history://',
        name: 'Git History',
        description: 'Access to git commit history and analysis',
        mimeType: 'application/json'
      },
      {
        uri: 'ai_insights://',
        name: 'AI Insights',
        description: 'AI-powered code analysis and suggestions',
        mimeType: 'application/json'
      },
      {
        uri: 'project_summary://',
        name: 'Project Summary',
        description: 'High-level project overview and statistics',
        mimeType: 'application/json'
      }
    ];
  }

  async readResource(uri: string): Promise<ResourceContent> {
    const timer = logger.startTimer();
    
    try {
      logger.info('Reading resource', { uri });

      const url = new URL(uri);
      const protocol = url.protocol;
      const path = url.pathname;
      const params = Object.fromEntries(url.searchParams.entries());

      let content: any;

      switch (protocol) {
        case 'code_context:':
          content = await this.getCodeContextResource(path, params);
          break;
          
        case 'git_history:':
          content = await this.getGitHistoryResource(path, params);
          break;
          
        case 'ai_insights:':
          content = await this.getAiInsightsResource(path, params);
          break;
          
        case 'project_summary:':
          content = await this.getProjectSummaryResource(params);
          break;
          
        default:
          throw new Error(`Unsupported resource protocol: ${protocol}`);
      }

      timer.done({ message: `Resource ${protocol} read successfully` });

      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(content, null, 2)
      };

    } catch (error) {
      logger.error('Failed to read resource', { 
        uri,
        error: (error as Error).message 
      });
      
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify({
          error: (error as Error).message,
          uri
        }, null, 2)
      };
    }
  }

  private async getCodeContextResource(path: string, params: any): Promise<any> {
    // Remove leading slash and decode
    const filePath = decodeURIComponent(path.substring(1));
    
    if (!filePath) {
      throw new Error('File path is required for code_context resource');
    }

    const depth = params.depth === 'deep' ? 'deep' : 'shallow';
    const includeTypes = params.include_types !== 'false';
    const includeComments = params.include_comments !== 'false';

    const context = await this.contextProvider.getCodeContext(filePath, depth);

    return {
      file: {
        path: context.file.path,
        language: context.file.language,
        size: context.file.size,
        last_modified: context.file.lastModified
      },
      analysis: {
        functions: context.functions.map(f => ({
          name: f.name,
          line_range: [f.startLine, f.endLine],
          parameters: f.parameters,
          is_async: f.isAsync,
          is_exported: f.isExported,
          documentation: f.documentation
        })),
        classes: context.classes.map(c => ({
          name: c.name,
          line_range: [c.startLine, c.endLine],
          methods: c.methods.map(m => ({
            name: m.name,
            line_range: [m.startLine, m.endLine],
            is_async: m.isAsync
          })),
          properties: c.properties,
          extends: c.extends,
          implements: c.implements
        })),
        imports: context.imports.map(imp => ({
          module: imp.module,
          items: imp.imports,
          is_type_only: imp.isTypeOnly,
          line: imp.line
        })),
        exports: context.exports,
        variables: context.variables.filter(v => v.scope === 'global')
      },
      statistics: {
        total_functions: context.functions.length,
        total_classes: context.classes.length,
        total_imports: context.imports.length,
        total_exports: context.exports.length,
        exported_functions: context.functions.filter(f => f.isExported).length,
        exported_classes: context.classes.filter(c => c.isExported).length
      }
    };
  }

  private async getGitHistoryResource(path: string, params: any): Promise<any> {
    const filePath = path.substring(1) ? decodeURIComponent(path.substring(1)) : undefined;
    const maxCommits = parseInt(params.max_commits) || 50;
    const author = params.author;
    
    let timeRange;
    if (params.from && params.to) {
      timeRange = {
        from: new Date(params.from),
        to: new Date(params.to)
      };
    }

    const { history, insights } = await this.contextProvider.getGitContext(filePath);

    // Filter commits based on parameters
    let filteredCommits = history.commits.slice(0, maxCommits);
    
    if (author) {
      filteredCommits = filteredCommits.filter(c => 
        c.author.name.toLowerCase().includes(author.toLowerCase()) ||
        c.author.email.toLowerCase().includes(author.toLowerCase())
      );
    }

    if (timeRange) {
      filteredCommits = filteredCommits.filter(c => 
        c.date >= timeRange.from && c.date <= timeRange.to
      );
    }

    return {
      summary: {
        total_commits: history.totalCommits,
        filtered_commits: filteredCommits.length,
        time_range: history.timeRange,
        unique_authors: history.authors.length,
        file_path: filePath
      },
      commits: filteredCommits.map(c => ({
        hash: c.hash,
        short_hash: c.hash.substring(0, 8),
        author: c.author,
        date: c.date,
        message: c.message,
        files_changed: c.files.length,
        stats: c.stats
      })),
      insights: {
        change_patterns: insights.changePatterns.map(p => ({
          pattern: p.pattern,
          frequency: p.frequency,
          description: p.description,
          examples: p.examples.slice(0, 3)
        })),
        risk_assessment: insights.riskAssessment,
        recommendations: insights.recommendedActions
      },
      authors: history.authors.map(author => ({
        name: author.name,
        email: author.email,
        commit_count: filteredCommits.filter(c => c.author.email === author.email).length
      }))
    };
  }

  private async getAiInsightsResource(path: string, params: any): Promise<any> {
    const filePath = decodeURIComponent(path.substring(1));
    
    if (!filePath) {
      throw new Error('File path is required for ai_insights resource');
    }

    const analysisTypes = params.type ? 
      params.type.split(',').map((t: string) => t.trim()) :
      ['quality'];

    const insights = await this.contextProvider.getAiInsights(filePath, analysisTypes);

    return {
      file_path: filePath,
      analysis_types: analysisTypes,
      timestamp: new Date().toISOString(),
      
      overview: {
        quality_score: insights.qualityScore,
        total_suggestions: insights.suggestions.length,
        total_issues: insights.issues.length,
        refactoring_opportunities: insights.refactoringOpportunities.length
      },
      
      quality_analysis: {
        score: insights.qualityScore,
        grade: this.getQualityGrade(insights.qualityScore),
        suggestions: insights.suggestions.map(s => ({
          type: s.type,
          priority: s.priority,
          title: s.title,
          description: s.description,
          line: s.line
        }))
      },
      
      issues: insights.issues.map(i => ({
        type: i.type,
        severity: i.severity,
        title: i.title,
        description: i.description,
        line: i.line,
        column: i.column,
        suggestion: i.suggestion
      })),
      
      refactoring: {
        opportunities: insights.refactoringOpportunities.map(r => ({
          type: r.type,
          impact: r.impact,
          title: r.title,
          description: r.description,
          estimated_effort: r.estimatedEffort,
          affected_lines: r.affectedLines
        })),
        priority_recommendations: insights.refactoringOpportunities
          .filter(r => r.impact === 'high')
          .slice(0, 3)
      },
      
      security: {
        risk_level: insights.securityAnalysis.riskLevel,
        vulnerabilities: insights.securityAnalysis.vulnerabilities.map(v => ({
          type: v.type,
          severity: v.severity,
          description: v.description,
          line: v.line,
          mitigation: v.mitigation
        })),
        recommendations: insights.securityAnalysis.recommendations
      },
      
      performance: {
        score: insights.performanceAnalysis.score,
        grade: this.getPerformanceGrade(insights.performanceAnalysis.score),
        bottlenecks: insights.performanceAnalysis.bottlenecks.map(b => ({
          type: b.type,
          description: b.description,
          line: b.line,
          impact: b.impact
        })),
        optimizations: insights.performanceAnalysis.optimizations.map(o => ({
          type: o.type,
          description: o.description,
          estimated_improvement: o.estimatedImprovement,
          effort: o.effort
        }))
      }
    };
  }

  private async getProjectSummaryResource(params: any): Promise<any> {
    const summary = await this.contextProvider.getProjectSummary();

    return {
      generated_at: new Date().toISOString(),
      workspace: {
        path: this.contextProvider['workspaceRoot'],
        name: this.contextProvider['workspaceRoot'].split('/').pop()
      },
      statistics: {
        total_files: summary.totalFiles,
        languages: summary.languages,
        top_files: summary.topFiles
      },
      activity: {
        recent_activity: summary.recentActivity
      }
    };
  }

  private getQualityGrade(score: number): string {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }

  private getPerformanceGrade(score: number): string {
    if (score >= 85) return 'Excellent';
    if (score >= 70) return 'Good';
    if (score >= 55) return 'Fair';
    if (score >= 40) return 'Poor';
    return 'Critical';
  }
}