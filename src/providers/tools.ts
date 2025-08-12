import type { McpTool, ToolCall, ToolResult } from '../types/mcp.js';
import { ContextProvider } from './context.js';
import { logger } from '../utils/logger.js';

export class ToolsProvider {
  private contextProvider: ContextProvider;

  constructor(workspaceRoot: string, geminiApiKey?: string) {
    this.contextProvider = new ContextProvider(workspaceRoot, geminiApiKey);
  }

  getTools(): McpTool[] {
    return [
      {
        name: 'analyze_context',
        description: 'Analyze the context of a file including code structure, related files, and metadata',
        inputSchema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description: 'Path to the file to analyze'
            },
            cursor_position: {
              type: 'object',
              properties: {
                line: { type: 'number' },
                column: { type: 'number' }
              },
              description: 'Optional cursor position for focused analysis'
            },
            analysis_depth: {
              type: 'string',
              enum: ['shallow', 'deep'],
              description: 'Depth of analysis to perform'
            },
            include_git: {
              type: 'boolean',
              description: 'Include git history analysis'
            },
            include_ai_insights: {
              type: 'boolean',
              description: 'Include AI-powered insights'
            }
          },
          required: ['file_path']
        }
      },
      {
        name: 'get_related_files',
        description: 'Find files related to the given file through imports, tests, and similarity',
        inputSchema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description: 'Path to the file to find relations for'
            },
            relation_types: {
              type: 'array',
              items: {
                type: 'string',
                enum: ['imports', 'exports', 'tests', 'docs', 'similar']
              },
              description: 'Types of relationships to find'
            },
            max_depth: {
              type: 'number',
              description: 'Maximum depth for relationship traversal'
            }
          },
          required: ['file_path']
        }
      },
      {
        name: 'get_git_history',
        description: 'Analyze git history and changes for a file or project',
        inputSchema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description: 'Optional file path to focus analysis on'
            },
            time_range: {
              type: 'object',
              properties: {
                from: { type: 'string', format: 'date-time' },
                to: { type: 'string', format: 'date-time' }
              },
              description: 'Time range for history analysis'
            },
            author: {
              type: 'string',
              description: 'Filter by specific author'
            },
            max_commits: {
              type: 'number',
              description: 'Maximum number of commits to analyze'
            }
          }
        }
      },
      {
        name: 'get_ai_insights',
        description: 'Generate AI-powered insights about code quality, security, and performance',
        inputSchema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description: 'Path to the file to analyze'
            },
            analysis_types: {
              type: 'array',
              items: {
                type: 'string',
                enum: ['quality', 'security', 'performance', 'refactoring']
              },
              description: 'Types of analysis to perform'
            }
          },
          required: ['file_path']
        }
      },
      {
        name: 'explain_code',
        description: 'Get an AI explanation of a code snippet',
        inputSchema: {
          type: 'object',
          properties: {
            code_content: {
              type: 'string',
              description: 'The code to explain'
            },
            context: {
              type: 'object',
              properties: {
                file_path: { type: 'string' },
                function_name: { type: 'string' },
                class_name: { type: 'string' }
              },
              description: 'Optional context for better explanation'
            }
          },
          required: ['code_content']
        }
      }
    ];
  }

  async callTool(call: ToolCall): Promise<ToolResult> {
    const timer = logger.startTimer();
    
    try {
      logger.info('Executing tool', { toolName: call.name, arguments: Object.keys(call.arguments) });

      let result: any;

      switch (call.name) {
        case 'analyze_context':
          result = await this.analyzeContext(call.arguments);
          break;
        
        case 'get_related_files':
          result = await this.getRelatedFiles(call.arguments);
          break;
        
        case 'get_git_history':
          result = await this.getGitHistory(call.arguments);
          break;
        
        case 'get_ai_insights':
          result = await this.getAiInsights(call.arguments);
          break;
        
        case 'explain_code':
          result = await this.explainCode(call.arguments);
          break;
        
        default:
          throw new Error(`Unknown tool: ${call.name}`);
      }

      timer.done({ message: `Tool ${call.name} completed successfully` });

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }]
      };

    } catch (error) {
      logger.error('Tool execution failed', { 
        toolName: call.name,
        error: (error as Error).message 
      });

      return {
        content: [{
          type: 'text',
          text: `Error: ${(error as Error).message}`
        }],
        isError: true
      };
    }
  }

  private async analyzeContext(args: any): Promise<any> {
    const {
      file_path,
      cursor_position,
      analysis_depth = 'shallow',
      include_git = true,
      include_ai_insights = true
    } = args;

    if (!file_path) {
      throw new Error('file_path is required');
    }

    const context = await this.contextProvider.getFullContext({
      filePath: file_path,
      cursorPosition: cursor_position,
      analysisDepth: analysis_depth,
      includeGit: include_git,
      includeAiInsights: include_ai_insights
    });

    return {
      workspace: context.workspace,
      current_file: {
        info: context.currentFile.file,
        functions: context.currentFile.functions.map(f => ({
          name: f.name,
          line_range: [f.startLine, f.endLine],
          parameters: f.parameters,
          is_async: f.isAsync,
          is_exported: f.isExported,
          documentation: f.documentation
        })),
        classes: context.currentFile.classes.map(c => ({
          name: c.name,
          line_range: [c.startLine, c.endLine],
          methods: c.methods.length,
          extends: c.extends,
          is_exported: c.isExported
        })),
        imports: context.currentFile.imports,
        exports: context.currentFile.exports
      },
      related_files: context.relatedFiles,
      git_summary: {
        total_commits: context.gitHistory.commits.length,
        recent_commits: context.gitHistory.commits.slice(0, 5).map(c => ({
          hash: c.hash.substring(0, 8),
          message: c.message,
          author: c.author.name,
          date: c.date
        })),
        change_patterns: context.gitInsights.changePatterns.slice(0, 3),
        risk_score: context.gitInsights.riskAssessment.score
      },
      ai_insights: {
        quality_score: context.aiInsights.qualityScore,
        top_suggestions: context.aiInsights.suggestions.slice(0, 5),
        critical_issues: context.aiInsights.issues.filter(i => i.severity === 'high' || i.severity === 'critical'),
        refactoring_opportunities: context.aiInsights.refactoringOpportunities.slice(0, 3)
      },
      metadata: context.metadata
    };
  }

  private async getRelatedFiles(args: any): Promise<any> {
    const { file_path, relation_types = ['imports', 'tests', 'similar'], max_depth = 2 } = args;

    if (!file_path) {
      throw new Error('file_path is required');
    }

    const context = await this.contextProvider.getCodeContext(file_path, 'shallow');
    
    const result: any = {};

    if (relation_types.includes('imports')) {
      result.imports = context.imports.map(imp => ({
        module: imp.module,
        imports: imp.imports,
        is_local: imp.module.startsWith('.'),
        line: imp.line
      }));
    }

    if (relation_types.includes('exports')) {
      result.exports = context.exports;
    }

    // Get file-based relationships
    const relatedFiles = await this.contextProvider['getRelatedFiles'](file_path);
    
    if (relation_types.includes('tests')) {
      result.tests = relatedFiles.tests.slice(0, max_depth);
    }

    if (relation_types.includes('similar')) {
      result.similar = relatedFiles.similar.slice(0, max_depth);
    }

    if (relation_types.includes('docs')) {
      result.docs = relatedFiles.docs.slice(0, max_depth);
    }

    return result;
  }

  private async getGitHistory(args: any): Promise<any> {
    const { file_path, time_range, author, max_commits = 50 } = args;

    const options: any = { maxCommits: max_commits };

    if (file_path) {
      options.filePath = file_path;
    }

    if (time_range) {
      options.timeRange = {
        from: new Date(time_range.from),
        to: new Date(time_range.to)
      };
    }

    if (author) {
      options.author = author;
    }

    const { history, insights } = await this.contextProvider.getGitContext(file_path);

    return {
      commits: history.commits.map(c => ({
        hash: c.hash.substring(0, 8),
        author: c.author,
        date: c.date,
        message: c.message,
        files_changed: c.files.length,
        additions: c.stats.additions,
        deletions: c.stats.deletions
      })),
      total_commits: history.totalCommits,
      time_range: history.timeRange,
      authors: history.authors,
      insights: {
        change_patterns: insights.changePatterns,
        risk_assessment: insights.riskAssessment,
        recommendations: insights.recommendedActions
      }
    };
  }

  private async getAiInsights(args: any): Promise<any> {
    const { file_path, analysis_types = ['quality'] } = args;

    if (!file_path) {
      throw new Error('file_path is required');
    }

    const insights = await this.contextProvider.getAiInsights(file_path, analysis_types);

    return {
      quality_score: insights.qualityScore,
      suggestions: insights.suggestions.map(s => ({
        type: s.type,
        priority: s.priority,
        title: s.title,
        description: s.description,
        line: s.line
      })),
      issues: insights.issues.map(i => ({
        type: i.type,
        severity: i.severity,
        title: i.title,
        description: i.description,
        line: i.line,
        suggestion: i.suggestion
      })),
      refactoring_opportunities: insights.refactoringOpportunities.map(r => ({
        type: r.type,
        impact: r.impact,
        title: r.title,
        description: r.description,
        estimated_effort: r.estimatedEffort,
        affected_lines: r.affectedLines
      })),
      security_analysis: {
        risk_level: insights.securityAnalysis.riskLevel,
        vulnerabilities: insights.securityAnalysis.vulnerabilities,
        recommendations: insights.securityAnalysis.recommendations
      },
      performance_analysis: {
        score: insights.performanceAnalysis.score,
        bottlenecks: insights.performanceAnalysis.bottlenecks,
        optimizations: insights.performanceAnalysis.optimizations
      }
    };
  }

  private async explainCode(args: any): Promise<any> {
    const { code_content, context } = args;

    if (!code_content) {
      throw new Error('code_content is required');
    }

    const explanation = await this.contextProvider.explainCode(code_content, context);

    return {
      explanation,
      context_used: context ?? null,
      code_length: code_content.length
    };
  }
}