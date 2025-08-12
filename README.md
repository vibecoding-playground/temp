# CodeSense MCP

**Intelligent Code Context Provider for AI Coding Tools**

CodeSense MCP is a Model Context Protocol (MCP) server that provides rich, AI-enhanced code analysis and context to AI coding assistants like Cursor, Claude Code, and others.

## 🚀 Features

### 🧠 Smart Code Analysis
- **AST-based parsing** for TypeScript/JavaScript files
- **Function and class extraction** with detailed metadata
- **Import/export dependency mapping**
- **Real-time code structure analysis**

### 📚 Git History Integration
- **Comprehensive commit analysis** with change patterns
- **Hotspot detection** for frequently modified files
- **Risk assessment** based on change frequency and complexity
- **Author contribution tracking**

### 🤖 AI-Powered Insights
- **Code quality scoring** with Gemini AI
- **Security vulnerability detection**
- **Performance bottleneck identification**
- **Intelligent refactoring suggestions**

### 🔗 Rich Context Provision
- **Related file discovery** (tests, documentation, similar files)
- **Cross-reference analysis** between modules
- **Workspace-level insights** and project summaries

## 📦 Installation

### Prerequisites
- Node.js 18+ 
- TypeScript 5+
- Git repository (for git analysis features)
- Gemini API key (optional, for AI features)

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/vibecoding-playground/temp.git
   cd codesense-mcp
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the project**
   ```bash
   npm run build
   ```

4. **Set up environment variables**
   ```bash
   export GEMINI_API_KEY="your-gemini-api-key"  # Optional
   export CODESENSE_WORKSPACE="/path/to/your/project"  # Optional
   ```

## 🎯 Usage

### Running the MCP Server

```bash
# Using default workspace (current directory)
npm start

# Specify workspace
npm start -- --workspace=/path/to/your/project

# With Gemini API key
GEMINI_API_KEY=your-key npm start
```

### Available MCP Tools

#### `analyze_context`
Comprehensive analysis of a file including structure, dependencies, and metadata.

```json
{
  "file_path": "src/main.ts",
  "analysis_depth": "deep",
  "include_git": true,
  "include_ai_insights": true
}
```

#### `get_related_files`
Find files related through imports, tests, and similarity.

```json
{
  "file_path": "src/utils/helper.ts",
  "relation_types": ["imports", "tests", "similar"]
}
```

#### `get_git_history`
Analyze git history and change patterns.

```json
{
  "file_path": "src/main.ts",
  "max_commits": 50,
  "time_range": {
    "from": "2024-01-01",
    "to": "2024-12-31"
  }
}
```

#### `get_ai_insights`
Generate AI-powered code analysis and suggestions.

```json
{
  "file_path": "src/main.ts",
  "analysis_types": ["quality", "security", "performance"]
}
```

#### `explain_code`
Get AI explanation of code snippets.

```json
{
  "code_content": "function fibonacci(n) { return n < 2 ? n : fibonacci(n-1) + fibonacci(n-2); }",
  "context": {
    "file_path": "src/math.ts",
    "function_name": "fibonacci"
  }
}
```

### Available MCP Resources

#### `code_context://`
Access detailed code analysis information.
```
code_context:///path/to/file.ts?depth=deep
```

#### `git_history://`
Access git history and change analysis.
```
git_history:///path/to/file.ts?max_commits=100
```

#### `ai_insights://`
Access AI-powered code insights.
```
ai_insights:///path/to/file.ts?type=quality,security
```

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `CODESENSE_WORKSPACE` | Target workspace path | Current directory |
| `GEMINI_API_KEY` | Google Gemini API key | Not set |
| `LOG_LEVEL` | Logging level | `info` |

### Command Line Options

```bash
npm start -- --workspace=/path/to/project --gemini-key=your-key
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run unit tests only
npm test -- tests/unit

# Run with coverage
npm run test:coverage

# Type checking
npm run type-check

# Linting
npm run lint
```

## 📊 Example Output

### Code Analysis
```json
{
  "workspace": {
    "name": "my-project",
    "type": "npm",
    "path": "/path/to/project"
  },
  "current_file": {
    "functions": [
      {
        "name": "calculateTotal",
        "line_range": [15, 25],
        "parameters": [{"name": "items", "type": "Item[]"}],
        "is_async": false,
        "is_exported": true
      }
    ],
    "classes": [...],
    "imports": [...],
    "exports": [...]
  },
  "git_summary": {
    "total_commits": 145,
    "risk_score": 0.3,
    "change_patterns": ["bug fix", "feature", "refactor"]
  },
  "ai_insights": {
    "quality_score": 85,
    "top_suggestions": [
      {
        "type": "optimization",
        "priority": "medium",
        "description": "Consider memoizing the calculateTotal function"
      }
    ]
  }
}
```

## 🏗 Architecture

CodeSense MCP is built with a modular architecture:

- **Server Layer**: MCP protocol implementation
- **Providers**: Tools and Resources implementation  
- **Analyzers**: Code, Git, and dependency analysis
- **Integrations**: External APIs (Gemini)
- **Utils**: Shared utilities and caching

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Run `npm run precommit` to validate
6. Submit a pull request

## 📜 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Built with [Model Context Protocol (MCP)](https://spec.modelcontextprotocol.io/)
- Code analysis powered by TypeScript compiler APIs
- AI insights via Google Gemini API
- Git analysis using simple-git

---

**🚀 Generated with [Claude Code](https://claude.ai/code)**

**Co-Authored-By: Claude <noreply@anthropic.com>**