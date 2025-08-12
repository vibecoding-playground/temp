import { simpleGit, SimpleGit, LogResult, DiffResult } from 'simple-git';
import type { GitCommit, GitHistory, GitAnalysisOptions, GitHotspot, GitStats, GitInsights, GitChangePattern } from '../../types/git.js';
import { logger } from '../../utils/logger.js';
import { gitHistoryCache, createCacheKey } from '../../utils/cache.js';

export class GitHistoryAnalyzer {
  private git: SimpleGit;

  constructor(private workspaceRoot: string) {
    this.git = simpleGit(workspaceRoot);
  }

  async analyzeHistory(options: GitAnalysisOptions = {}): Promise<GitHistory> {
    const timer = logger.startTimer();
    
    try {
      const cacheKey = createCacheKey('git-history', this.workspaceRoot, JSON.stringify(options));
      const cached = gitHistoryCache.get(cacheKey);
      if (cached) {
        logger.debug('Using cached git history', { workspaceRoot: this.workspaceRoot });
        return cached as GitHistory;
      }

      logger.info('Analyzing git history', { workspaceRoot: this.workspaceRoot, options });

      const isRepo = await this.git.checkIsRepo();
      if (!isRepo) {
        throw new Error('Not a git repository');
      }

      const logOptions: any = {
        maxCount: options.maxCommits ?? 100,
        file: options.filePath
      };

      if (options.timeRange) {
        logOptions.since = options.timeRange.from.toISOString();
        logOptions.until = options.timeRange.to.toISOString();
      }

      if (options.author) {
        logOptions.author = options.author;
      }

      const logResult = await this.git.log(logOptions);
      const commits = await this.processCommits(logResult);

      const history: GitHistory = {
        commits,
        totalCommits: logResult.total,
        timeRange: this.calculateTimeRange(commits),
        authors: this.extractAuthors(commits)
      };

      gitHistoryCache.set(cacheKey, history);

      timer.done({ 
        message: 'Git history analysis completed',
        result: `${commits.length} commits analyzed`
      });

      return history;

    } catch (error) {
      logger.error('Failed to analyze git history', { 
        workspaceRoot: this.workspaceRoot,
        error: (error as Error).message 
      });
      throw new Error(`Failed to analyze git history: ${(error as Error).message}`);
    }
  }

  async analyzeFileHistory(filePath: string, maxCommits: number = 50): Promise<GitCommit[]> {
    try {
      logger.info('Analyzing file history', { filePath, maxCommits });

      const logResult = await this.git.log({
        file: filePath,
        maxCount: maxCommits
      });

      return await this.processCommits(logResult);

    } catch (error) {
      logger.error('Failed to analyze file history', { 
        filePath, 
        error: (error as Error).message 
      });
      throw new Error(`Failed to analyze file history for ${filePath}: ${(error as Error).message}`);
    }
  }

  async getHotspots(maxFiles: number = 20): Promise<GitHotspot[]> {
    try {
      logger.info('Analyzing git hotspots', { maxFiles });

      // Get commit statistics for files
      const logResult = await this.git.log({ maxCount: 500 });
      const fileStats = new Map<string, { count: number; lastChanged: Date; authors: Set<string> }>();

      for (const commit of logResult.all) {
        const files = await this.getCommitFiles(commit.hash);
        
        for (const file of files) {
          if (!fileStats.has(file)) {
            fileStats.set(file, { 
              count: 0, 
              lastChanged: new Date(commit.date),
              authors: new Set()
            });
          }
          
          const stats = fileStats.get(file)!;
          stats.count++;
          stats.authors.add(commit.author_name);
          
          const commitDate = new Date(commit.date);
          if (commitDate > stats.lastChanged) {
            stats.lastChanged = commitDate;
          }
        }
      }

      // Convert to hotspots and calculate risk scores
      const hotspots: GitHotspot[] = [];
      for (const [path, stats] of fileStats.entries()) {
        const riskScore = this.calculateRiskScore(stats.count, stats.authors.size, stats.lastChanged);
        
        hotspots.push({
          path,
          changeFrequency: stats.count,
          lastChanged: stats.lastChanged,
          authors: Array.from(stats.authors).map(name => ({ name, email: '' })),
          riskScore
        });
      }

      return hotspots
        .sort((a, b) => b.riskScore - a.riskScore)
        .slice(0, maxFiles);

    } catch (error) {
      logger.error('Failed to analyze hotspots', { error: (error as Error).message });
      throw new Error(`Failed to analyze hotspots: ${(error as Error).message}`);
    }
  }

  async getStats(): Promise<GitStats> {
    try {
      logger.info('Getting git statistics');

      const logResult = await this.git.log({ maxCount: 1000 });
      const hotspots = await this.getHotspots(10);
      
      const authors = new Set(logResult.all.map(commit => commit.author_name));
      const files = new Set<string>();
      let totalAdditions = 0;
      let totalDeletions = 0;

      for (const commit of logResult.all) {
        const commitFiles = await this.getCommitFiles(commit.hash);
        commitFiles.forEach(file => files.add(file));
        
        // Get diff stats for this commit
        try {
          const diffStat = await this.git.diffSummary([`${commit.hash}~1`, commit.hash]);
          totalAdditions += diffStat.insertions;
          totalDeletions += diffStat.deletions;
        } catch {
          // Ignore errors for root commits
        }
      }

      return {
        totalCommits: logResult.total,
        totalFiles: files.size,
        activeAuthors: authors.size,
        linesAdded: totalAdditions,
        linesDeleted: totalDeletions,
        hotspots
      };

    } catch (error) {
      logger.error('Failed to get git stats', { error: (error as Error).message });
      throw new Error(`Failed to get git stats: ${(error as Error).message}`);
    }
  }

  async generateInsights(filePath?: string): Promise<GitInsights> {
    try {
      logger.info('Generating git insights', { filePath });

      const history = await this.analyzeHistory({ filePath, maxCommits: 200 });
      const hotspots = await this.getHotspots();

      const changePatterns = this.analyzeChangePatterns(history.commits);
      const riskAssessment = this.assessRisk(history, hotspots, filePath);
      const recommendedActions = this.generateRecommendations(history, hotspots, filePath);

      return {
        changePatterns,
        riskAssessment,
        recommendedActions
      };

    } catch (error) {
      logger.error('Failed to generate insights', { error: (error as Error).message });
      throw new Error(`Failed to generate insights: ${(error as Error).message}`);
    }
  }

  private async processCommits(logResult: LogResult): Promise<GitCommit[]> {
    const commits: GitCommit[] = [];

    for (const commit of logResult.all) {
      try {
        const files = await this.getCommitFiles(commit.hash);
        const stats = await this.getCommitStats(commit.hash);

        commits.push({
          hash: commit.hash,
          author: {
            name: commit.author_name,
            email: commit.author_email
          },
          date: new Date(commit.date),
          message: commit.message,
          files: files.map(file => ({
            path: file,
            status: 'modified', // Simplified - could be enhanced
            additions: 0, // Would need detailed diff analysis
            deletions: 0
          })),
          stats
        });
      } catch (error) {
        logger.warn('Failed to process commit', { 
          hash: commit.hash, 
          error: (error as Error).message 
        });
      }
    }

    return commits;
  }

  private async getCommitFiles(hash: string): Promise<string[]> {
    try {
      const diff = await this.git.diff([`${hash}~1`, hash, '--name-only']);
      return diff.split('\n').filter(line => line.trim() !== '');
    } catch (error) {
      // Handle root commit
      const diff = await this.git.diff([hash, '--name-only']);
      return diff.split('\n').filter(line => line.trim() !== '');
    }
  }

  private async getCommitStats(hash: string): Promise<{ additions: number; deletions: number; total: number }> {
    try {
      const diffStat = await this.git.diffSummary([`${hash}~1`, hash]);
      return {
        additions: diffStat.insertions,
        deletions: diffStat.deletions,
        total: diffStat.insertions + diffStat.deletions
      };
    } catch (error) {
      return { additions: 0, deletions: 0, total: 0 };
    }
  }

  private calculateTimeRange(commits: GitCommit[]): { earliest: Date; latest: Date } {
    if (commits.length === 0) {
      const now = new Date();
      return { earliest: now, latest: now };
    }

    const dates = commits.map(c => c.date);
    return {
      earliest: new Date(Math.min(...dates.map(d => d.getTime()))),
      latest: new Date(Math.max(...dates.map(d => d.getTime())))
    };
  }

  private extractAuthors(commits: GitCommit[]): any[] {
    const authorMap = new Map();
    
    for (const commit of commits) {
      const key = commit.author.email;
      if (!authorMap.has(key)) {
        authorMap.set(key, commit.author);
      }
    }

    return Array.from(authorMap.values());
  }

  private calculateRiskScore(changeCount: number, authorCount: number, lastChanged: Date): number {
    const daysSinceChange = (Date.now() - lastChanged.getTime()) / (1000 * 60 * 60 * 24);
    
    // Risk factors: high change frequency, many authors, recent changes
    const changeRisk = Math.min(changeCount / 10, 1) * 0.4;
    const authorRisk = Math.min(authorCount / 5, 1) * 0.3;
    const recencyRisk = Math.max(0, 1 - daysSinceChange / 365) * 0.3;
    
    return changeRisk + authorRisk + recencyRisk;
  }

  private analyzeChangePatterns(commits: GitCommit[]): GitChangePattern[] {
    const patterns: GitChangePattern[] = [];

    // Analyze commit message patterns
    const messagePatterns = new Map<string, number>();
    for (const commit of commits) {
      const messageWords = commit.message.toLowerCase().split(/\s+/);
      for (const word of messageWords) {
        if (word.length > 3 && !this.isStopWord(word)) {
          messagePatterns.set(word, (messagePatterns.get(word) ?? 0) + 1);
        }
      }
    }

    // Convert to patterns
    for (const [pattern, frequency] of messagePatterns.entries()) {
      if (frequency >= 3) {
        patterns.push({
          pattern,
          frequency,
          description: `Frequent commit message keyword: ${pattern}`,
          examples: commits
            .filter(c => c.message.toLowerCase().includes(pattern))
            .slice(0, 3)
            .map(c => c.message)
        });
      }
    }

    return patterns.sort((a, b) => b.frequency - a.frequency).slice(0, 10);
  }

  private assessRisk(history: GitHistory, hotspots: GitHotspot[], filePath?: string): {
    score: number;
    factors: string[];
  } {
    const factors: string[] = [];
    let score = 0;

    // Analyze commit frequency
    if (history.commits.length > 50) {
      score += 0.3;
      factors.push('High commit frequency indicates active development');
    }

    // Analyze author diversity
    if (history.authors.length > 5) {
      score += 0.2;
      factors.push('Many contributors increase coordination complexity');
    }

    // Analyze hotspots
    const highRiskHotspots = hotspots.filter(h => h.riskScore > 0.7);
    if (highRiskHotspots.length > 0) {
      score += 0.3;
      factors.push(`${highRiskHotspots.length} high-risk files detected`);
    }

    // File-specific analysis
    if (filePath) {
      const fileHotspot = hotspots.find(h => h.path === filePath);
      if (fileHotspot && fileHotspot.riskScore > 0.5) {
        score += 0.2;
        factors.push('Current file is a hotspot');
      }
    }

    return { score: Math.min(score, 1), factors };
  }

  private generateRecommendations(history: GitHistory, hotspots: GitHotspot[], filePath?: string): string[] {
    const recommendations: string[] = [];

    // General recommendations
    if (hotspots.length > 0) {
      recommendations.push('Consider refactoring hotspot files to reduce complexity');
    }

    if (history.authors.length > 3) {
      recommendations.push('Establish code review processes for better collaboration');
    }

    // File-specific recommendations
    if (filePath) {
      const fileHotspot = hotspots.find(h => h.path === filePath);
      if (fileHotspot) {
        recommendations.push('This file changes frequently - consider adding more tests');
        
        if (fileHotspot.authors.length > 3) {
          recommendations.push('Multiple authors modify this file - ensure good documentation');
        }
      }
    }

    return recommendations;
  }

  private isStopWord(word: string): boolean {
    const stopWords = new Set(['fix', 'add', 'update', 'remove', 'change', 'merge', 'feat', 'docs', 'test']);
    return stopWords.has(word);
  }
}