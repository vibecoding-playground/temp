import { SimpleCodeParser } from '../../../src/analyzers/code/simple-parser.js';

describe('SimpleCodeParser', () => {
  let parser: SimpleCodeParser;

  beforeEach(() => {
    parser = new SimpleCodeParser();
  });

  describe('parseCode', () => {
    it('should parse basic function declarations', () => {
      const code = `
function hello(name) {
  return "Hello, " + name;
}

export function goodbye(name) {
  return "Goodbye, " + name;
}
`;

      const result = parser.parseCode(code, 'javascript');

      expect(result.functions).toHaveLength(2);
      expect(result.functions[0].name).toBe('hello');
      expect(result.functions[0].isExported).toBe(false);
      expect(result.functions[1].name).toBe('goodbye');
      expect(result.functions[1].isExported).toBe(true);
    });

    it('should parse arrow functions', () => {
      const code = `
const add = (a, b) => a + b;
export const multiply = async (a, b) => a * b;
`;

      const result = parser.parseCode(code, 'javascript');

      expect(result.functions).toHaveLength(2);
      expect(result.functions[0].name).toBe('add');
      expect(result.functions[0].isAsync).toBe(false);
      expect(result.functions[1].name).toBe('multiply');
      expect(result.functions[1].isAsync).toBe(true);
    });

    it('should parse class declarations', () => {
      const code = `
class User {
  constructor(name) {
    this.name = name;
  }
  
  getName() {
    return this.name;
  }
  
  async save() {
    // Save user
  }
}

export class Admin extends User {
  getRole() {
    return 'admin';
  }
}
`;

      const result = parser.parseCode(code, 'javascript');

      expect(result.classes).toHaveLength(2);
      expect(result.classes[0].name).toBe('User');
      expect(result.classes[0].isExported).toBe(false);
      expect(result.classes[0].methods).toHaveLength(3);
      
      expect(result.classes[1].name).toBe('Admin');
      expect(result.classes[1].isExported).toBe(true);
      expect(result.classes[1].extends).toBe('User');
    });

    it('should parse import statements', () => {
      const code = `
import React from 'react';
import { useState, useEffect } from 'react';
import type { User } from './types';
import * as utils from './utils';
`;

      const result = parser.parseCode(code, 'javascript');

      expect(result.imports).toHaveLength(4);
      expect(result.imports[0].module).toBe('react');
      expect(result.imports[0].imports[0].isDefault).toBe(true);
      expect(result.imports[1].imports).toHaveLength(2);
      expect(result.imports[2].isTypeOnly).toBe(true);
    });

    it('should parse export statements', () => {
      const code = `
export function helper() {}
export class MyClass {}
export default function main() {}
`;

      const result = parser.parseCode(code, 'javascript');

      expect(result.exports).toHaveLength(3);
      expect(result.exports[0].name).toBe('helper');
      expect(result.exports[0].type).toBe('function');
      expect(result.exports[0].isDefault).toBe(false);
      expect(result.exports[2].isDefault).toBe(true);
    });

    it('should handle empty code', () => {
      const result = parser.parseCode('', 'javascript');

      expect(result.functions).toHaveLength(0);
      expect(result.classes).toHaveLength(0);
      expect(result.imports).toHaveLength(0);
      expect(result.exports).toHaveLength(0);
      expect(result.variables).toHaveLength(0);
    });

    it('should handle malformed code gracefully', () => {
      const code = `
function broken(
  // This is malformed
  return "broken";
}
`;

      expect(() => {
        parser.parseCode(code, 'javascript');
      }).not.toThrow();
    });
  });
});