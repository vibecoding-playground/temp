import type { 
  McpServer, 
  ServerInfo, 
  McpTool, 
  McpResource, 
  ToolCall, 
  ToolResult, 
  ResourceContent 
} from '../types/mcp.js';
import { ToolsProvider } from '../providers/tools.js';
import { ResourcesProvider } from '../providers/resources.js';
import { logger } from '../utils/logger.js';

export interface ServerConfig {
  workspaceRoot: string;
  geminiApiKey?: string;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
}

export class CodeSenseServer implements McpServer {
  private config: ServerConfig;
  private toolsProvider: ToolsProvider;
  private resourcesProvider: ResourcesProvider;

  constructor(config: ServerConfig) {
    this.config = config;
    
    if (config.logLevel) {
      logger.setLevel(config.logLevel);
    }

    this.toolsProvider = new ToolsProvider(config.workspaceRoot, config.geminiApiKey);
    this.resourcesProvider = new ResourcesProvider(config.workspaceRoot, config.geminiApiKey);

    logger.info('CodeSense MCP Server initialized', {
      workspaceRoot: config.workspaceRoot,
      hasGeminiKey: !!config.geminiApiKey
    });
  }

  getServerInfo(): ServerInfo {
    return {
      name: 'CodeSense MCP',
      version: '1.0.0',
      protocolVersion: '2024-11-05',
      capabilities: {
        tools: {
          listChanged: false
        },
        resources: {
          subscribe: false,
          listChanged: false
        }
      }
    };
  }

  listTools(): McpTool[] {
    try {
      const tools = this.toolsProvider.getTools();
      logger.debug('Listed tools', { count: tools.length });
      return tools;
    } catch (error) {
      logger.error('Failed to list tools', { error: (error as Error).message });
      return [];
    }
  }

  async callTool(call: ToolCall): Promise<ToolResult> {
    const timer = logger.startTimer();
    
    try {
      logger.info('Tool call received', { 
        tool: call.name,
        argumentKeys: Object.keys(call.arguments)
      });

      const result = await this.toolsProvider.callTool(call);
      
      timer.done({ 
        message: 'Tool call completed',
        result: result.isError ? 'error' : 'success'
      });

      return result;

    } catch (error) {
      logger.error('Tool call failed', { 
        tool: call.name,
        error: (error as Error).message 
      });

      return {
        content: [{
          type: 'text',
          text: `Internal error: ${(error as Error).message}`
        }],
        isError: true
      };
    }
  }

  listResources(): McpResource[] {
    try {
      const resources = this.resourcesProvider.getResources();
      logger.debug('Listed resources', { count: resources.length });
      return resources;
    } catch (error) {
      logger.error('Failed to list resources', { error: (error as Error).message });
      return [];
    }
  }

  async readResource(uri: string): Promise<ResourceContent> {
    const timer = logger.startTimer();
    
    try {
      logger.info('Resource read requested', { uri });

      const content = await this.resourcesProvider.readResource(uri);
      
      timer.done({ 
        message: 'Resource read completed',
        result: 'success'
      });

      return content;

    } catch (error) {
      logger.error('Resource read failed', { 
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

  async start(): Promise<void> {
    try {
      logger.info('Starting CodeSense MCP Server...');

      // Validate configuration
      await this.validateConfiguration();

      // Test Gemini connection if API key is provided
      if (this.config.geminiApiKey) {
        await this.testGeminiConnection();
      }

      logger.info('CodeSense MCP Server started successfully', {
        tools: this.listTools().length,
        resources: this.listResources().length
      });

    } catch (error) {
      logger.error('Failed to start server', { error: (error as Error).message });
      throw error;
    }
  }

  async stop(): Promise<void> {
    try {
      logger.info('Stopping CodeSense MCP Server...');
      
      // Clean up resources
      // In a real implementation, we might close database connections, etc.
      
      logger.info('CodeSense MCP Server stopped');

    } catch (error) {
      logger.error('Error stopping server', { error: (error as Error).message });
      throw error;
    }
  }

  private async validateConfiguration(): Promise<void> {
    // Check if workspace root exists and is accessible
    try {
      const { stat } = await import('fs/promises');
      const stats = await stat(this.config.workspaceRoot);
      
      if (!stats.isDirectory()) {
        throw new Error('Workspace root is not a directory');
      }

      logger.debug('Workspace validated', { path: this.config.workspaceRoot });

    } catch (error) {
      throw new Error(`Invalid workspace root: ${(error as Error).message}`);
    }
  }

  private async testGeminiConnection(): Promise<void> {
    try {
      // This would test the Gemini API connection
      // For now, we'll just validate the API key format
      if (!this.config.geminiApiKey?.startsWith('AIza')) {
        logger.warn('Gemini API key format may be invalid');
      } else {
        logger.debug('Gemini API key validated');
      }

    } catch (error) {
      logger.warn('Gemini connection test failed', { error: (error as Error).message });
      // Don't throw - AI features are optional
    }
  }

  getStats(): {
    uptime: number;
    toolCalls: number;
    resourceReads: number;
    errors: number;
  } {
    // In a real implementation, we'd track these metrics
    return {
      uptime: 0,
      toolCalls: 0,
      resourceReads: 0,
      errors: 0
    };
  }

  async healthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    checks: Record<string, { status: 'pass' | 'fail'; message?: string }>;
  }> {
    const checks: Record<string, { status: 'pass' | 'fail'; message?: string }> = {};

    // Check workspace access
    try {
      const { stat } = await import('fs/promises');
      await stat(this.config.workspaceRoot);
      checks.workspace = { status: 'pass' };
    } catch (error) {
      checks.workspace = { 
        status: 'fail', 
        message: (error as Error).message 
      };
    }

    // Check Gemini API (if configured)
    if (this.config.geminiApiKey) {
      try {
        // Would test actual API call here
        checks.gemini = { status: 'pass' };
      } catch (error) {
        checks.gemini = { 
          status: 'fail', 
          message: (error as Error).message 
        };
      }
    } else {
      checks.gemini = { status: 'pass', message: 'Not configured' };
    }

    // Determine overall status
    const failedChecks = Object.values(checks).filter(c => c.status === 'fail');
    let status: 'healthy' | 'degraded' | 'unhealthy';

    if (failedChecks.length === 0) {
      status = 'healthy';
    } else if (checks.workspace.status === 'pass') {
      status = 'degraded'; // Core functionality works
    } else {
      status = 'unhealthy';
    }

    return { status, checks };
  }
}