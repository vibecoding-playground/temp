export interface FileInfo {
  path: string;
  language: string;
  size: number;
  lastModified: Date;
  encoding: string;
}

export interface FunctionInfo {
  name: string;
  startLine: number;
  endLine: number;
  parameters: Parameter[];
  returnType?: string;
  isAsync: boolean;
  isExported: boolean;
  documentation?: string;
}

export interface Parameter {
  name: string;
  type?: string;
  optional?: boolean;
  defaultValue?: string;
}

export interface ClassInfo {
  name: string;
  startLine: number;
  endLine: number;
  methods: FunctionInfo[];
  properties: PropertyInfo[];
  extends?: string;
  implements?: string[];
  isExported: boolean;
  documentation?: string;
}

export interface PropertyInfo {
  name: string;
  type?: string;
  isStatic: boolean;
  isPrivate: boolean;
  defaultValue?: string;
}

export interface ImportInfo {
  module: string;
  imports: Array<{
    name: string;
    alias?: string;
    isDefault?: boolean;
  }>;
  isTypeOnly: boolean;
  line: number;
}

export interface ExportInfo {
  name: string;
  type: 'function' | 'class' | 'variable' | 'type';
  isDefault: boolean;
  line: number;
}

export interface CodeContext {
  file: FileInfo;
  functions: FunctionInfo[];
  classes: ClassInfo[];
  imports: ImportInfo[];
  exports: ExportInfo[];
  variables: VariableInfo[];
}

export interface VariableInfo {
  name: string;
  type?: string;
  isConst: boolean;
  isExported: boolean;
  line: number;
  scope: 'global' | 'function' | 'block';
}

export interface CursorPosition {
  line: number;
  column: number;
}

export interface CodeAnalysisOptions {
  depth: 'shallow' | 'deep';
  includeComments: boolean;
  includeTypes: boolean;
  cursorPosition?: CursorPosition;
}

export interface RelatedFiles {
  imports: string[];
  exports: string[];
  tests: string[];
  docs: string[];
  similar: string[];
}

export interface DependencyNode {
  id: string;
  path: string;
  type: 'internal' | 'external';
  dependencies: string[];
  dependents: string[];
}

export interface DependencyGraph {
  nodes: DependencyNode[];
  edges: Array<{
    from: string;
    to: string;
    type: 'import' | 'require' | 'dynamic';
  }>;
  cycles: string[][];
}