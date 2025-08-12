// Global test setup
export default async function globalSetup() {
  console.log('Setting up tests...');
  
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'error';
  
  console.log('Test setup complete');
}