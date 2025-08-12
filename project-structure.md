# CodeSense MCP - Project Structure

```
codesense-mcp/
├── src/
│   ├── server/
│   │   ├── index.ts              # MCP 서버 진입점
│   │   ├── server.ts             # MCP 서버 구현
│   │   └── config.ts             # 서버 설정
│   │
│   ├── analyzers/
│   │   ├── code/
│   │   │   ├── parser.ts         # 코드 파싱 및 AST 분석
│   │   │   ├── context.ts        # 코드 컨텍스트 추출
│   │   │   └── scanner.ts        # 파일 스캐닝
│   │   │
│   │   ├── git/
│   │   │   ├── history.ts        # Git 히스토리 분석
│   │   │   ├── changes.ts        # 변경사항 추적
│   │   │   └── blame.ts          # 코드 작성자 추적
│   │   │
│   │   └── dependency/
│   │       ├── graph.ts          # 의존성 그래프 생성
│   │       ├── mapper.ts         # 의존성 매핑
│   │       └── resolver.ts       # 의존성 해결
│   │
│   ├── providers/
│   │   ├── context.ts            # 통합 컨텍스트 제공자
│   │   ├── resources.ts          # MCP 리소스 제공자
│   │   └── tools.ts              # MCP 도구 제공자
│   │
│   ├── integrations/
│   │   └── gemini/
│   │       ├── client.ts         # Gemini API 클라이언트
│   │       ├── insights.ts       # AI 인사이트 생성
│   │       └── prompts.ts        # AI 프롬프트 템플릿
│   │
│   ├── utils/
│   │   ├── file.ts               # 파일 시스템 유틸리티
│   │   ├── cache.ts              # 캐시 관리
│   │   ├── logger.ts             # 로깅
│   │   └── patterns.ts           # 패턴 매칭
│   │
│   └── types/
│       ├── mcp.ts                # MCP 타입 정의
│       ├── code.ts               # 코드 분석 타입
│       ├── git.ts                # Git 분석 타입
│       └── context.ts            # 컨텍스트 타입
│
├── tests/
│   ├── unit/                     # 단위 테스트
│   ├── integration/              # 통합 테스트
│   └── fixtures/                 # 테스트 데이터
│
├── docs/
│   ├── api/                      # API 문서
│   ├── guides/                   # 사용 가이드
│   └── architecture.md           # 아키텍처 문서
│
├── examples/
│   ├── basic/                    # 기본 사용 예제
│   └── advanced/                 # 고급 사용 예제
│
├── package.json
├── tsconfig.json
├── .gitignore
├── README.md
└── CLAUDE.md
```

## MCP Server Structure

- **Server**: MCP 프로토콜 구현, 도구와 리소스 노출
- **Analyzers**: 코드, Git, 의존성 분석 모듈들
- **Providers**: 통합된 컨텍스트 제공 및 MCP 인터페이스
- **Integrations**: 외부 API (Gemini) 통합
- **Utils**: 공통 유틸리티 함수들
- **Types**: TypeScript 타입 정의