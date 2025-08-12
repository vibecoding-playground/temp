import { logger } from '../../utils/logger.js';

export interface GeminiRequest {
  contents: Array<{
    parts: Array<{
      text: string;
    }>;
  }>;
  generationConfig?: {
    temperature?: number;
    topK?: number;
    topP?: number;
    maxOutputTokens?: number;
  };
}

export interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
    finishReason: string;
    safetyRatings: Array<{
      category: string;
      probability: string;
    }>;
  }>;
  usageMetadata: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

export class GeminiClient {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models';
  private readonly model = 'gemini-2.5-flash';

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? process.env.GEMINI_API_KEY ?? '';
    
    if (!this.apiKey) {
      throw new Error('Gemini API key is required. Set GEMINI_API_KEY environment variable.');
    }
  }

  async generateContent(prompt: string, options: {
    temperature?: number;
    maxTokens?: number;
    systemPrompt?: string;
  } = {}): Promise<string> {
    const timer = logger.startTimer();

    try {
      logger.info('Generating content with Gemini', { 
        promptLength: prompt.length,
        model: this.model
      });

      const fullPrompt = options.systemPrompt 
        ? `${options.systemPrompt}\n\n${prompt}`
        : prompt;

      const request: GeminiRequest = {
        contents: [{
          parts: [{
            text: fullPrompt
          }]
        }],
        generationConfig: {
          temperature: options.temperature ?? 0.7,
          maxOutputTokens: options.maxTokens ?? 1024,
          topK: 40,
          topP: 0.95
        }
      };

      const response = await this.makeRequest(request);
      
      if (!response.candidates || response.candidates.length === 0) {
        throw new Error('No response candidates received from Gemini');
      }

      const content = response.candidates[0]?.content?.parts?.[0]?.text;
      if (!content) {
        throw new Error('No content in Gemini response');
      }

      timer.done({ 
        message: 'Gemini content generation completed',
        result: `${response.usageMetadata.totalTokenCount} tokens used`
      });

      return content;

    } catch (error) {
      logger.error('Failed to generate content', { 
        error: (error as Error).message,
        promptLength: prompt.length
      });
      throw new Error(`Failed to generate content: ${(error as Error).message}`);
    }
  }

  async analyzeCode(code: string, analysisType: string[]): Promise<{
    quality: number;
    issues: Array<{ type: string; severity: string; description: string; line?: number }>;
    suggestions: Array<{ type: string; description: string; priority: string }>;
  }> {
    const systemPrompt = `You are a senior software engineer conducting a code review. 
    Analyze the provided code and return a JSON response with the following structure:
    {
      "quality": <score from 0-100>,
      "issues": [
        {
          "type": "bug|warning|style|performance|security",
          "severity": "low|medium|high|critical", 
          "description": "detailed description",
          "line": <line number if applicable>
        }
      ],
      "suggestions": [
        {
          "type": "improvement|optimization|refactoring",
          "description": "detailed suggestion",
          "priority": "low|medium|high"
        }
      ]
    }
    
    Focus on: ${analysisType.join(', ')}`;

    const prompt = `Please analyze this code:\n\n\`\`\`\n${code}\n\`\`\``;

    try {
      const response = await this.generateContent(prompt, { 
        systemPrompt,
        temperature: 0.3,
        maxTokens: 2048
      });

      // Parse JSON response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      return JSON.parse(jsonMatch[0]);

    } catch (error) {
      logger.error('Failed to analyze code', { 
        error: (error as Error).message,
        codeLength: code.length
      });
      
      // Fallback response
      return {
        quality: 50,
        issues: [{
          type: 'warning',
          severity: 'low',
          description: 'Unable to perform detailed analysis'
        }],
        suggestions: [{
          type: 'improvement',
          description: 'Consider running local static analysis tools',
          priority: 'medium'
        }]
      };
    }
  }

  async summarizeChanges(gitCommits: any[], filePath?: string): Promise<{
    summary: string;
    patterns: string[];
    risks: string[];
  }> {
    const systemPrompt = `You are analyzing git commit history to identify patterns and risks.
    Return a JSON response with:
    {
      "summary": "brief summary of recent changes",
      "patterns": ["pattern1", "pattern2"],
      "risks": ["risk1", "risk2"]
    }`;

    const commitSummary = gitCommits.slice(0, 20).map(commit => ({
      message: commit.message,
      files: commit.files.length,
      date: commit.date
    }));

    const prompt = `Analyze these recent commits${filePath ? ` for file ${filePath}` : ''}:
    
    ${JSON.stringify(commitSummary, null, 2)}`;

    try {
      const response = await this.generateContent(prompt, {
        systemPrompt,
        temperature: 0.5,
        maxTokens: 1024
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      return JSON.parse(jsonMatch[0]);

    } catch (error) {
      logger.error('Failed to summarize changes', { 
        error: (error as Error).message,
        commitCount: gitCommits.length
      });

      return {
        summary: 'Unable to analyze commit history',
        patterns: [],
        risks: []
      };
    }
  }

  async generateDocumentation(code: string, existingDocs?: string): Promise<string> {
    const systemPrompt = `Generate clear, concise documentation for the provided code.
    Include:
    - Purpose and functionality
    - Parameters and return values
    - Usage examples
    - Important notes or warnings
    
    Use JSDoc format for functions and classes.`;

    const prompt = `Generate documentation for this code:
    
    \`\`\`
    ${code}
    \`\`\`
    
    ${existingDocs ? `\nExisting documentation:\n${existingDocs}` : ''}`;

    try {
      return await this.generateContent(prompt, {
        systemPrompt,
        temperature: 0.4,
        maxTokens: 2048
      });

    } catch (error) {
      logger.error('Failed to generate documentation', { 
        error: (error as Error).message,
        codeLength: code.length
      });
      throw error;
    }
  }

  private async makeRequest(request: GeminiRequest): Promise<GeminiResponse> {
    const url = `${this.baseUrl}/${this.model}:generateContent`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': this.apiKey
      },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API request failed: ${response.status} ${errorText}`);
    }

    const data = await response.json() as GeminiResponse;
    
    logger.debug('Gemini API response received', {
      candidatesCount: data.candidates?.length ?? 0,
      tokensUsed: data.usageMetadata?.totalTokenCount ?? 0
    });

    return data;
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.generateContent('Hello, test connection.', { maxTokens: 10 });
      return true;
    } catch (error) {
      logger.error('Gemini connection test failed', { error: (error as Error).message });
      return false;
    }
  }
}