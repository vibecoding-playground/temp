export interface MatchResult {
  isMatch: boolean;
  confidence: number;
  details?: string;
}

export function matchFunctionName(target: string, query: string): MatchResult {
  if (target === query) {
    return { isMatch: true, confidence: 1.0 };
  }

  const targetLower = target.toLowerCase();
  const queryLower = query.toLowerCase();

  if (targetLower === queryLower) {
    return { isMatch: true, confidence: 0.9 };
  }

  if (targetLower.includes(queryLower)) {
    return { 
      isMatch: true, 
      confidence: 0.7,
      details: 'Partial match'
    };
  }

  // Camel case matching
  if (matchCamelCase(target, query)) {
    return {
      isMatch: true,
      confidence: 0.8,
      details: 'CamelCase pattern match'
    };
  }

  return { isMatch: false, confidence: 0 };
}

export function matchCamelCase(target: string, query: string): boolean {
  const targetParts = splitCamelCase(target);
  const queryParts = splitCamelCase(query);

  if (queryParts.length > targetParts.length) {
    return false;
  }

  for (let i = 0; i < queryParts.length; i++) {
    if (!targetParts[i]?.toLowerCase().startsWith(queryParts[i]?.toLowerCase())) {
      return false;
    }
  }

  return true;
}

export function splitCamelCase(str: string): string[] {
  return str.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_-]+/);
}

export function matchFilePath(filePath: string, patterns: string[]): MatchResult {
  for (const pattern of patterns) {
    if (matchGlobPattern(filePath, pattern)) {
      return {
        isMatch: true,
        confidence: 1.0,
        details: `Matched pattern: ${pattern}`
      };
    }
  }

  return { isMatch: false, confidence: 0 };
}

export function matchGlobPattern(str: string, pattern: string): boolean {
  const regexPattern = pattern
    .replace(/\./g, '\\.')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '.');
  
  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(str);
}

export function calculateSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 1.0;
  
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;
  
  if (longer.length === 0) return 1.0;
  
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

export function levenshteinDistance(str1: string, str2: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[str2.length][str1.length];
}

export function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2)
    .filter(word => !isStopWord(word));

  return [...new Set(words)];
}

function isStopWord(word: string): boolean {
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 
    'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have',
    'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
    'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we',
    'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'her',
    'its', 'our', 'their'
  ]);

  return stopWords.has(word);
}

export function findBestMatches<T>(
  items: T[],
  query: string,
  extractText: (item: T) => string,
  maxResults: number = 10
): Array<{ item: T; score: number }> {
  const scored = items.map(item => {
    const text = extractText(item);
    const score = calculateSimilarity(query.toLowerCase(), text.toLowerCase());
    return { item, score };
  });

  return scored
    .filter(result => result.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults);
}

export function matchCodePattern(code: string, patterns: RegExp[]): {
  pattern: RegExp;
  matches: RegExpMatchArray[];
}[] {
  const results: { pattern: RegExp; matches: RegExpMatchArray[] }[] = [];

  for (const pattern of patterns) {
    const matches = [...code.matchAll(pattern)];
    if (matches.length > 0) {
      results.push({ pattern, matches });
    }
  }

  return results;
}

export const COMMON_PATTERNS = {
  FUNCTION: /function\s+(\w+)\s*\(/g,
  ARROW_FUNCTION: /(?:const|let|var)\s+(\w+)\s*=\s*\([^)]*\)\s*=>/g,
  CLASS: /class\s+(\w+)/g,
  INTERFACE: /interface\s+(\w+)/g,
  IMPORT: /import\s+.*?from\s+['"]([^'"]+)['"]/g,
  EXPORT: /export\s+(?:default\s+)?(?:class|function|const|let|var|interface|type)\s+(\w+)/g,
  TODO: /(?:TODO|FIXME|HACK|XXX):\s*(.+)/gi,
  BUG: /(?:BUG|ERROR|ISSUE):\s*(.+)/gi
} as const;