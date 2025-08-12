#!/usr/bin/env node

import { CodeSenseServer } from './server.js';
import { logger } from '../utils/logger.js';
import { config } from './config.js';

async function main(): Promise<void> {
  try {
    // Set up error handlers
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception', { error: error.message, stack: error.stack });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled rejection', { reason, promise });
      process.exit(1);
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      logger.info('Received SIGINT, shutting down gracefully...');
      await server.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      logger.info('Received SIGTERM, shutting down gracefully...');
      await server.stop();
      process.exit(0);
    });

    // Initialize and start server
    const server = new CodeSenseServer(config);
    await server.start();

    // For MCP, we typically implement stdio transport
    // This is a simplified version - real MCP servers use the @modelcontextprotocol/sdk
    setupStdioTransport(server);

  } catch (error) {
    logger.error('Failed to start server', { error: (error as Error).message });
    process.exit(1);
  }
}

function setupStdioTransport(server: CodeSenseServer): void {
  logger.info('Setting up stdio transport for MCP communication');

  // In a real MCP implementation, we'd use the SDK's stdio transport
  // This is a simplified version for demonstration
  process.stdin.setEncoding('utf8');
  
  process.stdin.on('data', async (data: string) => {
    try {
      const request = JSON.parse(data.trim());
      let response: any;

      switch (request.method) {
        case 'initialize':
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: server.getServerInfo().capabilities,
              serverInfo: {
                name: server.getServerInfo().name,
                version: server.getServerInfo().version
              }
            }
          };
          break;

        case 'tools/list':
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {
              tools: server.listTools()
            }
          };
          break;

        case 'tools/call':
          const toolResult = await server.callTool(request.params);
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: toolResult
          };
          break;

        case 'resources/list':
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {
              resources: server.listResources()
            }
          };
          break;

        case 'resources/read':
          const resourceContent = await server.readResource(request.params.uri);
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {
              contents: [resourceContent]
            }
          };
          break;

        case 'ping':
          response = {
            jsonrpc: '2.0',
            id: request.id,
            result: {}
          };
          break;

        default:
          response = {
            jsonrpc: '2.0',
            id: request.id,
            error: {
              code: -32601,
              message: `Method not found: ${request.method}`
            }
          };
      }

      process.stdout.write(JSON.stringify(response) + '\n');

    } catch (error) {
      const errorResponse = {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: 'Parse error',
          data: (error as Error).message
        }
      };
      process.stdout.write(JSON.stringify(errorResponse) + '\n');
    }
  });

  process.stdin.on('end', () => {
    logger.info('stdin ended, shutting down');
    process.exit(0);
  });
}

// Start the server
main().catch((error) => {
  logger.error('Fatal error', { error: error.message });
  process.exit(1);
});