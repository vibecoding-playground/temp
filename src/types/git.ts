export interface GitCommit {
  hash: string;
  author: GitAuthor;
  date: Date;
  message: string;
  files: GitFileChange[];
  stats: {
    additions: number;
    deletions: number;
    total: number;
  };
}

export interface GitAuthor {
  name: string;
  email: string;
}

export interface GitFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied';
  additions: number;
  deletions: number;
  oldPath?: string;
}

export interface GitBlame {
  lines: GitBlameLine[];
}

export interface GitBlameLine {
  lineNumber: number;
  content: string;
  commit: GitCommit;
  author: GitAuthor;
}

export interface GitHistory {
  commits: GitCommit[];
  totalCommits: number;
  timeRange: {
    earliest: Date;
    latest: Date;
  };
  authors: GitAuthor[];
}

export interface GitHotspot {
  path: string;
  changeFrequency: number;
  lastChanged: Date;
  authors: GitAuthor[];
  riskScore: number;
}

export interface GitStats {
  totalCommits: number;
  totalFiles: number;
  activeAuthors: number;
  linesAdded: number;
  linesDeleted: number;
  hotspots: GitHotspot[];
}

export interface GitAnalysisOptions {
  filePath?: string;
  functionName?: string;
  timeRange?: {
    from: Date;
    to: Date;
  };
  author?: string;
  maxCommits?: number;
}

export interface GitChangePattern {
  pattern: string;
  frequency: number;
  description: string;
  examples: string[];
}

export interface GitInsights {
  changePatterns: GitChangePattern[];
  riskAssessment: {
    score: number;
    factors: string[];
  };
  recommendedActions: string[];
}