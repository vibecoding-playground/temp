import { CodeSenseServer } from '../../src/server/server.js';
import { tmpdir } from 'os';
import { mkdtemp, writeFile, rm } from 'fs/promises';
import { join } from 'path';

describe('CodeSenseServer Integration', () => {
  let tempWorkspace: string;
  let server: CodeSenseServer;

  beforeEach(async () => {
    // Create temporary workspace
    tempWorkspace = await mkdtemp(join(tmpdir(), 'codesense-test-'));
    
    // Create test file
    const testCode = `
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

export class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }
}
`;
    await writeFile(join(tempWorkspace, 'test.ts'), testCode);

    server = new CodeSenseServer({
      workspaceRoot: tempWorkspace,
      geminiApiKey: 'test-api-key-for-testing',
      logLevel: 'error'
    });
  });

  afterEach(async () => {
    // Cleanup
    if (tempWorkspace) {
      await rm(tempWorkspace, { recursive: true, force: true });
    }
  });

  describe('server info', () => {
    it('should provide correct server information', () => {
      const info = server.getServerInfo();

      expect(info.name).toBe('CodeSense MCP');
      expect(info.version).toBe('1.0.0');
      expect(info.protocolVersion).toBe('2024-11-05');
      expect(info.capabilities.tools).toBeDefined();
      expect(info.capabilities.resources).toBeDefined();
    });
  });

  describe('tools', () => {
    it('should list available tools', () => {
      const tools = server.listTools();

      expect(tools.length).toBeGreaterThan(0);
      
      const toolNames = tools.map(t => t.name);
      expect(toolNames).toContain('analyze_context');
      expect(toolNames).toContain('get_related_files');
      expect(toolNames).toContain('get_git_history');
      expect(toolNames).toContain('get_ai_insights');
      expect(toolNames).toContain('explain_code');
    });

    it('should analyze context for test file', async () => {
      const testFilePath = join(tempWorkspace, 'test.ts');
      
      const result = await server.callTool({
        name: 'analyze_context',
        arguments: {
          file_path: testFilePath,
          analysis_depth: 'shallow',
          include_git: false,
          include_ai_insights: false
        }
      });

      expect(result.isError).toBeFalsy();
      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('text');
      
      const data = JSON.parse(result.content[0].text!);
      expect(data.current_file.functions).toBeDefined();
      expect(data.current_file.classes).toBeDefined();
    });

    it('should explain code snippet', async () => {
      const result = await server.callTool({
        name: 'explain_code',
        arguments: {
          code_content: 'function add(a, b) { return a + b; }'
        }
      });

      expect(result.isError).toBeFalsy();
      expect(result.content).toHaveLength(1);
      
      const data = JSON.parse(result.content[0].text!);
      expect(data.explanation).toBeDefined();
      expect(typeof data.explanation).toBe('string');
    });

    it('should handle invalid tool calls', async () => {
      const result = await server.callTool({
        name: 'nonexistent_tool',
        arguments: {}
      });

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain('Unknown tool');
    });
  });

  describe('resources', () => {
    it('should list available resources', () => {
      const resources = server.listResources();

      expect(resources.length).toBeGreaterThan(0);
      
      const resourceUris = resources.map(r => r.uri);
      expect(resourceUris).toContain('code_context://');
      expect(resourceUris).toContain('git_history://');
      expect(resourceUris).toContain('ai_insights://');
    });

    it('should read code context resource', async () => {
      const testFilePath = join(tempWorkspace, 'test.ts');
      const uri = `code_context://${testFilePath}`;
      
      const result = await server.readResource(uri);

      expect(result.uri).toBe(uri);
      expect(result.mimeType).toBe('application/json');
      expect(result.text).toBeDefined();
      
      const data = JSON.parse(result.text!);
      expect(data.file).toBeDefined();
      expect(data.analysis.functions).toBeDefined();
    });

    it('should handle invalid resource URIs', async () => {
      const result = await server.readResource('invalid://resource');

      expect(result.uri).toBe('invalid://resource');
      expect(result.text).toContain('error');
    });
  });

  describe('health check', () => {
    it('should perform health check successfully', async () => {
      const health = await server.healthCheck();

      expect(health.status).toMatch(/healthy|degraded/);
      expect(health.checks.workspace.status).toBe('pass');
    });
  });
});