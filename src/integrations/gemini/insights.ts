import type { 
  AiInsights, 
  AiSuggestion, 
  AiIssue, 
  RefactoringOpportunity,
  SecurityAnalysis,
  PerformanceAnalysis
} from '../../types/context.js';
import type { CodeContext } from '../../types/code.js';
import type { GitHistory } from '../../types/git.js';
import { GeminiClient } from './client.js';
import { logger } from '../../utils/logger.js';
import { aiInsightsCache, createCacheKey } from '../../utils/cache.js';

export class AiInsightsGenerator {
  private gemini: GeminiClient;

  constructor(apiKey?: string) {
    this.gemini = new GeminiClient(apiKey);
  }

  async generateInsights(
    codeContext: CodeContext,
    gitHistory?: GitHistory,
    analysisTypes: string[] = ['quality', 'security', 'performance']
  ): Promise<AiInsights> {
    const timer = logger.startTimer();

    try {
      const cacheKey = createCacheKey(
        'ai-insights',
        codeContext.file.path,
        JSON.stringify(analysisTypes),
        gitHistory?.commits[0]?.hash ?? 'no-git'
      );

      const cached = aiInsightsCache.get(cacheKey);
      if (cached) {
        logger.debug('Using cached AI insights', { filePath: codeContext.file.path });
        return cached as AiInsights;
      }

      logger.info('Generating AI insights', { 
        filePath: codeContext.file.path,
        analysisTypes
      });

      const codeContent = await this.extractCodeContent(codeContext);
      
      // Generate different types of analysis in parallel
      const [codeAnalysis, securityAnalysis, performanceAnalysis] = await Promise.all([
        this.analyzeCodeQuality(codeContent, codeContext),
        analysisTypes.includes('security') ? this.analyzeSecurityVulnerabilities(codeContent) : Promise.resolve(null),
        analysisTypes.includes('performance') ? this.analyzePerformance(codeContent, codeContext) : Promise.resolve(null)
      ]);

      const suggestions = this.generateSuggestions(codeAnalysis, codeContext, gitHistory);
      const refactoringOpportunities = this.identifyRefactoringOpportunities(codeContext, codeAnalysis);

      const insights: AiInsights = {
        qualityScore: codeAnalysis.quality,
        suggestions,
        issues: codeAnalysis.issues.map(this.convertToAiIssue),
        refactoringOpportunities,
        securityAnalysis: securityAnalysis ?? this.getDefaultSecurityAnalysis(),
        performanceAnalysis: performanceAnalysis ?? this.getDefaultPerformanceAnalysis()
      };

      aiInsightsCache.set(cacheKey, insights);

      timer.done({ 
        message: 'AI insights generation completed',
        result: `${insights.suggestions.length} suggestions, ${insights.issues.length} issues`
      });

      return insights;

    } catch (error) {
      logger.error('Failed to generate AI insights', { 
        filePath: codeContext.file.path,
        error: (error as Error).message 
      });
      
      // Return fallback insights
      return this.getFallbackInsights();
    }
  }

  async explainCode(
    codeSnippet: string,
    context?: { 
      functionName?: string;
      className?: string;
      filePath?: string;
    }
  ): Promise<string> {
    try {
      const systemPrompt = `You are a senior software engineer explaining code to a colleague.
      Provide a clear, concise explanation that covers:
      - What the code does
      - How it works
      - Important design decisions
      - Potential improvements or concerns
      
      Keep the explanation practical and actionable.`;

      const contextInfo = context ? `
      Context:
      - File: ${context.filePath ?? 'unknown'}
      - Function: ${context.functionName ?? 'unknown'}
      - Class: ${context.className ?? 'unknown'}
      ` : '';

      const prompt = `${contextInfo}
      
      Please explain this code:
      
      \`\`\`
      ${codeSnippet}
      \`\`\``;

      return await this.gemini.generateContent(prompt, {
        systemPrompt,
        temperature: 0.5,
        maxTokens: 1024
      });

    } catch (error) {
      logger.error('Failed to explain code', { 
        error: (error as Error).message,
        codeLength: codeSnippet.length
      });
      return 'Unable to generate code explanation at this time.';
    }
  }

  async suggestImprovements(
    codeContext: CodeContext,
    specificConcerns?: string[]
  ): Promise<AiSuggestion[]> {
    try {
      const concerns = specificConcerns?.join(', ') ?? 'general code quality';
      const codeContent = await this.extractCodeContent(codeContext);

      const systemPrompt = `You are a code reviewer providing constructive feedback.
      Focus on: ${concerns}
      
      Return a JSON array of suggestions with this format:
      [
        {
          "type": "improvement|optimization|style|best-practice",
          "priority": "low|medium|high|critical",
          "title": "Brief title",
          "description": "Detailed explanation",
          "line": <line number if applicable>
        }
      ]`;

      const prompt = `Review this code and suggest improvements:
      
      \`\`\`
      ${codeContent}
      \`\`\`
      
      File info:
      - Language: ${codeContext.file.language}
      - Functions: ${codeContext.functions.length}
      - Classes: ${codeContext.classes.length}`;

      const response = await this.gemini.generateContent(prompt, {
        systemPrompt,
        temperature: 0.4,
        maxTokens: 2048
      });

      const jsonMatch = response.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      return [];

    } catch (error) {
      logger.error('Failed to suggest improvements', { 
        error: (error as Error).message 
      });
      return [];
    }
  }

  private async extractCodeContent(codeContext: CodeContext): Promise<string> {
    // In a real implementation, we'd read the actual file content
    // For now, we'll create a synthetic representation
    const content = [
      `// File: ${codeContext.file.path}`,
      `// Language: ${codeContext.file.language}`,
      '',
      ...codeContext.imports.map(imp => `import { ${imp.imports.map(i => i.name).join(', ')} } from '${imp.module}';`),
      '',
      ...codeContext.functions.map(func => 
        `function ${func.name}(${func.parameters.map(p => p.name).join(', ')}) {
  // Function implementation
}`
      ),
      '',
      ...codeContext.classes.map(cls =>
        `class ${cls.name} {
  ${cls.methods.map(method => `${method.name}() { /* method body */ }`).join('\n  ')}
}`
      )
    ].join('\n');

    return content;
  }

  private async analyzeCodeQuality(code: string, context: CodeContext): Promise<{
    quality: number;
    issues: Array<{ type: string; severity: string; description: string; line?: number }>;
  }> {
    try {
      return await this.gemini.analyzeCode(code, ['quality', 'maintainability', 'readability']);
    } catch (error) {
      logger.warn('Failed to analyze code quality via AI', { error: (error as Error).message });
      
      // Fallback heuristic analysis
      return this.performHeuristicAnalysis(context);
    }
  }

  private async analyzeSecurityVulnerabilities(code: string): Promise<SecurityAnalysis> {
    try {
      const analysis = await this.gemini.analyzeCode(code, ['security', 'vulnerabilities']);
      
      return {
        riskLevel: this.mapSeverityToRiskLevel(analysis.issues),
        vulnerabilities: analysis.issues.map(issue => ({
          type: issue.type,
          severity: issue.severity as any,
          description: issue.description,
          line: issue.line,
          mitigation: 'Review and apply security best practices'
        })),
        recommendations: analysis.suggestions.map(s => s.description)
      };

    } catch (error) {
      logger.warn('Failed to analyze security via AI', { error: (error as Error).message });
      return this.getDefaultSecurityAnalysis();
    }
  }

  private async analyzePerformance(code: string, context: CodeContext): Promise<PerformanceAnalysis> {
    try {
      const analysis = await this.gemini.analyzeCode(code, ['performance', 'optimization']);
      
      return {
        score: analysis.quality,
        bottlenecks: analysis.issues
          .filter(issue => issue.type === 'performance')
          .map(issue => ({
            type: 'cpu' as const,
            description: issue.description,
            line: issue.line,
            impact: issue.severity as any
          })),
        optimizations: analysis.suggestions
          .filter(s => s.type === 'optimization')
          .map(s => ({
            type: 'algorithmic' as const,
            description: s.description,
            estimatedImprovement: 'Variable',
            effort: s.priority as any
          }))
      };

    } catch (error) {
      logger.warn('Failed to analyze performance via AI', { error: (error as Error).message });
      return this.getDefaultPerformanceAnalysis();
    }
  }

  private generateSuggestions(
    codeAnalysis: any,
    context: CodeContext,
    gitHistory?: GitHistory
  ): AiSuggestion[] {
    const suggestions: AiSuggestion[] = [];

    // Add suggestions from code analysis
    suggestions.push(...codeAnalysis.suggestions.map((s: any) => ({
      type: s.type as any,
      priority: s.priority as any,
      title: s.description.split('.')[0],
      description: s.description
    })));

    // Add context-based suggestions
    if (context.functions.length > 10) {
      suggestions.push({
        type: 'improvement',
        priority: 'medium',
        title: 'Consider splitting large file',
        description: 'This file contains many functions. Consider splitting into smaller, focused modules.'
      });
    }

    if (gitHistory && gitHistory.commits.length > 20) {
      suggestions.push({
        type: 'improvement',
        priority: 'low',
        title: 'Frequent changes detected',
        description: 'This file changes frequently. Consider adding more comprehensive tests.'
      });
    }

    return suggestions;
  }

  private identifyRefactoringOpportunities(context: CodeContext, analysis: any): RefactoringOpportunity[] {
    const opportunities: RefactoringOpportunity[] = [];

    // Large functions
    const largeFunctions = context.functions.filter(f => 
      (f.endLine - f.startLine) > 50
    );

    for (const func of largeFunctions) {
      opportunities.push({
        type: 'extract-function',
        impact: 'medium',
        title: `Refactor large function: ${func.name}`,
        description: `Function ${func.name} is ${func.endLine - func.startLine} lines long. Consider breaking it into smaller functions.`,
        affectedLines: [func.startLine, func.endLine],
        estimatedEffort: '2-4 hours'
      });
    }

    // Classes with many methods
    const largeClasses = context.classes.filter(c => c.methods.length > 15);
    
    for (const cls of largeClasses) {
      opportunities.push({
        type: 'extract-class',
        impact: 'high',
        title: `Refactor large class: ${cls.name}`,
        description: `Class ${cls.name} has ${cls.methods.length} methods. Consider extracting some responsibilities.`,
        affectedLines: [cls.startLine, cls.endLine],
        estimatedEffort: '1-2 days'
      });
    }

    return opportunities;
  }

  private performHeuristicAnalysis(context: CodeContext): {
    quality: number;
    issues: Array<{ type: string; severity: string; description: string; line?: number }>;
  } {
    let quality = 80; // Start with reasonable score
    const issues: Array<{ type: string; severity: string; description: string; line?: number }> = [];

    // Analyze function complexity
    const largeFunctions = context.functions.filter(f => (f.endLine - f.startLine) > 50);
    if (largeFunctions.length > 0) {
      quality -= 10;
      issues.push({
        type: 'complexity',
        severity: 'medium',
        description: `${largeFunctions.length} functions are very long and may be hard to maintain`
      });
    }

    // Analyze imports
    if (context.imports.length > 20) {
      quality -= 5;
      issues.push({
        type: 'dependency',
        severity: 'low',
        description: 'File has many imports, consider reducing dependencies'
      });
    }

    // Analyze exports
    if (context.exports.length === 0 && context.functions.length > 0) {
      quality -= 15;
      issues.push({
        type: 'architecture',
        severity: 'medium',
        description: 'File has functions but no exports - may indicate organizational issues'
      });
    }

    return { quality: Math.max(quality, 0), issues };
  }

  private convertToAiIssue(issue: any): AiIssue {
    return {
      type: issue.type as any,
      severity: issue.severity as any,
      title: issue.description.split('.')[0],
      description: issue.description,
      line: issue.line
    };
  }

  private mapSeverityToRiskLevel(issues: any[]): 'low' | 'medium' | 'high' | 'critical' {
    const hasCritical = issues.some(i => i.severity === 'critical');
    const hasHigh = issues.some(i => i.severity === 'high');
    const hasMedium = issues.some(i => i.severity === 'medium');

    if (hasCritical) return 'critical';
    if (hasHigh) return 'high';
    if (hasMedium) return 'medium';
    return 'low';
  }

  private getDefaultSecurityAnalysis(): SecurityAnalysis {
    return {
      riskLevel: 'low',
      vulnerabilities: [],
      recommendations: ['Run dedicated security analysis tools', 'Follow security best practices']
    };
  }

  private getDefaultPerformanceAnalysis(): PerformanceAnalysis {
    return {
      score: 70,
      bottlenecks: [],
      optimizations: [{
        type: 'algorithmic',
        description: 'Consider performance profiling for optimization opportunities',
        estimatedImprovement: 'Variable',
        effort: 'medium'
      }]
    };
  }

  private getFallbackInsights(): AiInsights {
    return {
      qualityScore: 50,
      suggestions: [{
        type: 'improvement',
        priority: 'medium',
        title: 'Manual review recommended',
        description: 'AI analysis unavailable. Consider manual code review.'
      }],
      issues: [],
      refactoringOpportunities: [],
      securityAnalysis: this.getDefaultSecurityAnalysis(),
      performanceAnalysis: this.getDefaultPerformanceAnalysis()
    };
  }
}