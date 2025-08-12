// Test setup file
import { logger } from '../src/utils/logger.js';

// Set log level to error during tests to reduce noise
logger.setLevel('error');

// Global test setup
beforeEach(() => {
  // Reset any global state if needed
});

afterEach(() => {
  // Cleanup after each test
});