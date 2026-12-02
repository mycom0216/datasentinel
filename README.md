# DataSentinel

JSONL 데이터 계약 검증·오류 행 격리·수정 재처리와 RAG 오류 안내를 제공하는 로컬 CLI 개발 도구입니다.

## 빠른 실행

Node.js 24 이상이 필요하며 v26.13.0으로 시험했습니다. 외부 npm 의존성은 없습니다.

```powershell
npm run demo
npm test
```

Windows에서 start.cmd를 실행하면 시연 후 HTML 보고서를 엽니다. [실행 결과 보고서](evidence/report.html), [실제 실행 JSON](evidence/demo.json), [시험 로그](evidence/tests.txt)를 포함했습니다. CLI 사용법은 node cli.mjs로 확인합니다.

## 문서 6종

[문서 목록](docs/index.html) · [요구사항분석서](docs/01-requirements-analysis.md) · [요구사항명세서](docs/02-requirements-specification.md) · [개발일정표](docs/03-development-schedule.md) · [데이터정의서와 ERD](docs/04-data-dictionary.md) · [순서도](docs/05-flowchart.md) · [포트폴리오](docs/06-portfolio.md)

각 문서는 편집용 Markdown과 브라우저용 HTML로 제공합니다. 요구사항분석서에는 개요와 목차가 있습니다. npm run docs로 HTML과 ERD·순서도를 다시 생성합니다.

## RAG

한국어 bigram BM25로 상태 또는 오류 관련 가이드를 검색합니다. 기본은 검색 원문(source-only)입니다. 로컬 Ollama와 설치된 모델이 있으면 환경변수 OLLAMA_MODEL을 지정해 생성 경로를 사용합니다. 모델 가중치는 포함하지 않으며 새 모델을 자동 다운로드하지 않습니다.

```powershell
$env:OLLAMA_MODEL='kanana2:3b'
node cli.mjs ask 1 "관련 오류를 어떻게 확인하나요?"
```

근거 없으면 기권, 연결·응답·인용 검사 실패는 원문으로 전환합니다. 유효 인용이 있어도 문장 사실 일치를 보장하지 않습니다. 이 프로젝트에서 실제 모델 생성 품질 평가는 수행하지 않았습니다. SpecGuard의 검색·호출 코드를 재사용하고 업무별 가이드와 프롬프트를 변경했습니다.

## 구현 범위와 정직한 기록

JSONL 평면 데이터와 자체 계약 형식을 검사하며 표준 JSON Schema 전체가 아닙니다. 입력 2MiB·1000행, 행 64KiB 제한이 있습니다. repair는 격리 ID와 수정 JSON 및 revision을 받아 원래 계약으로 재검사합니다. 자동 값 보정이나 기존 데이터 덮어쓰기는 없습니다.

가상 데이터로 시험한 로컬 CLI 시제품입니다. 인증·다중 사용자·부하·운영 배포는 검증하지 않았습니다. 코드와 문서는 사용자 요청에 따라 Codex가 작성·시험했습니다. 사용자의 직접 기여나 실운영 성과를 임의로 주장하지 않습니다. 기술과 요구의 상세 범위는 문서에 있습니다.

## 참고

- https://nodejs.org/api/sqlite.html
- https://docs.ollama.com/api/generate
- https://www.rfc-editor.org/rfc/rfc8259

가이드의 권고 문장은 자체 작성이며 참고 문서의 직접 인용이 아닙니다.
