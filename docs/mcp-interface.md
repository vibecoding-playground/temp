# CodeSense MCP - Interface Design

## 🛠 MCP Tools

### 1. analyze_context
**목적**: 현재 파일의 컨텍스트를 종합 분석

**입력**:
```json
{
  "file_path": "string",
  "cursor_position": "optional<{line: number, column: number}>",
  "analysis_depth": "optional<'shallow' | 'deep'>"
}
```

**출력**:
```json
{
  "current_file": {
    "path": "string",
    "language": "string",
    "functions": ["array of function info"],
    "classes": ["array of class info"],
    "imports": ["array of import info"]
  },
  "related_files": ["array of related file paths"],
  "context_summary": "string"
}
```

### 2. get_related_files
**목적**: 현재 파일과 관련된 파일들 탐색

**입력**:
```json
{
  "file_path": "string",
  "relation_types": ["imports", "exports", "tests", "docs"],
  "max_depth": "optional<number>"
}
```

**출력**:
```json
{
  "imports": ["files imported by current file"],
  "exports": ["files that import current file"], 
  "tests": ["test files for current file"],
  "docs": ["documentation files"],
  "similar": ["files with similar functionality"]
}
```

### 3. get_git_history
**목적**: Git 히스토리 및 변경사항 분석

**입력**:
```json
{
  "file_path": "optional<string>",
  "function_name": "optional<string>",
  "time_range": "optional<{from: string, to: string}>",
  "author": "optional<string>"
}
```

**출력**:
```json
{
  "commits": ["array of commit info"],
  "frequent_changes": ["hotspot analysis"],
  "authors": ["contributor information"],
  "change_patterns": ["change frequency analysis"]
}
```

### 4. get_dependencies
**목적**: 코드 의존성 그래프 생성

**입력**:
```json
{
  "root_path": "string",
  "include_external": "optional<boolean>",
  "max_depth": "optional<number>"
}
```

**출력**:
```json
{
  "dependency_graph": "graph structure",
  "circular_dependencies": ["array of cycles"],
  "external_dependencies": ["third-party packages"],
  "dependency_tree": "hierarchical structure"
}
```

### 5. get_ai_insights
**목적**: AI 기반 코드 인사이트 생성

**입력**:
```json
{
  "code_content": "string",
  "analysis_type": ["quality", "security", "performance", "refactoring"],
  "context": "optional<object>"
}
```

**출력**:
```json
{
  "insights": {
    "quality_score": "number",
    "suggestions": ["array of improvement suggestions"],
    "issues": ["array of detected issues"],
    "refactoring_opportunities": ["array of refactoring suggestions"]
  },
  "security_analysis": ["security issue analysis"],
  "performance_analysis": ["performance bottleneck analysis"]
}
```

## 📚 MCP Resources

### 1. code_context://
**목적**: 코드 컨텍스트 정보 제공

**URI 형식**: `code_context://{workspace}/{file_path}?depth={analysis_depth}`

**예시**:
- `code_context://my-project/src/main.ts`
- `code_context://my-project/src/utils/helper.ts?depth=deep`

### 2. git_history://
**목적**: Git 히스토리 정보 제공

**URI 형식**: `git_history://{workspace}/{file_path}?{query_params}`

**예시**:
- `git_history://my-project/src/main.ts`
- `git_history://my-project/src/main.ts?author=john&from=2024-01-01`

### 3. dependencies://
**목적**: 의존성 그래프 정보 제공

**URI 형식**: `dependencies://{workspace}?{query_params}`

**예시**:
- `dependencies://my-project`
- `dependencies://my-project?include_external=true&max_depth=3`

### 4. ai_insights://
**목적**: AI 분석 인사이트 제공

**URI 형식**: `ai_insights://{workspace}/{file_path}?type={analysis_type}`

**예시**:
- `ai_insights://my-project/src/main.ts?type=quality`
- `ai_insights://my-project/src/main.ts?type=security,performance`

## 🔄 데이터 플로우

```
1. AI Tool → MCP Tool Call → CodeSense MCP
2. CodeSense MCP → Analyzers → File System/Git/API
3. Analyzers → Context Provider → Unified Response
4. Unified Response → AI Tool
```

## 📊 캐싱 전략

- **파일 컨텍스트**: 파일 수정 시까지 캐시
- **Git 히스토리**: 10분간 캐시
- **의존성 그래프**: package.json 변경 시까지 캐시
- **AI 인사이트**: 1시간 캐시

## 🔧 설정 옵션

```json
{
  "workspace_path": "string",
  "gemini_api_key": "string",
  "cache_ttl": {
    "git_history": 600,
    "ai_insights": 3600,
    "dependencies": 1800
  },
  "analysis_settings": {
    "max_file_size": "1MB",
    "supported_languages": ["typescript", "javascript", "python", "go"],
    "ignore_patterns": ["node_modules", ".git", "dist"]
  }
}
```