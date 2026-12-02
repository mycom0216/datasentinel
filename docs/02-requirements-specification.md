# DataSentinel 요구사항명세서

작성일 2026년 12월 2일 · 버전 1.0

## 개요

구현 기준은 src/pipeline.mjs와 schema.sql, rag.mjs 및 cli.mjs다. 아래 요구는 로컬 단일 사용자 CLI 범위다.

| ID | 요구사항 | 수용 기준 |
| --- | --- | --- |
| FR01 | 계약 검사 | name, fields, 필수 string idField, extraFields:reject |
| FR02 | 입력 제한 | 파일 2MiB, 비어 있지 않은 행 1~1000개, 행 64KiB |
| FR03 | 타입 | string, safe integer, finite number, boolean만 지원, 자동 변환 없음 |
| FR04 | 필드 제약 | required, min/max, maxLength, enum, email/date-time |
| FR05 | 오류 격리 | JSON 문법 오류도 raw와 원본 행 번호 및 코드 저장 |
| FR06 | 배치 멱등성 | 같은 key·원문 hash·계약 hash면 기존 결과, 다르면 거절 |
| FR07 | 식별자 중복 | 정규화 JSON이 같으면 생략, 다르면 격리 |
| FR08 | 수정 재처리 | 원래 배치 계약으로 검사하고 기록·해결 상태를 한 트랜잭션으로 반영 |
| FR09 | revision 검사 | open 상태와 expectedRevision 일치 시에만 수정 |
| FR10 | RAG | 첫 오류 코드 관련 근거 검색, 선택적 생성, 원문과 기권 구분 |
| FR11 | 저장 | 외래키, UNIQUE, JSON CHECK와 재시작 영속성 |
| FR12 | 보고서 | demo.json 및 HTML에 가상 데이터 조건과 현재 상태 표시 |

## CLI 계약

| 명령 | 입력과 동작 |
| --- | --- |
| demo | 가상 주문 11행과 1행 수정을 메모리 DB에서 실행 |
| ingest KEY input.jsonl contract.json | 배치 저장과 행 검사 결과 JSON |
| batches / records / quarantine | 현재 배치, 정상 레코드, 격리 이력 조회 |
| repair ID replacement.json REVISION | 사용자가 확인한 수정값의 재검사·반영 |
| ask QUARANTINE_ID 질문 | 격리 행의 첫 오류 코드로 RAG 검색 |

기본 DB는 data/datasentinel.sqlite다. 빈 행은 제외하되 실제 파일 행 번호는 보존한다. BOM은 첫 문자만 제거한다. 입력 파일 hash는 원문 바이트를 문자열로 읽은 결과 기준으로 계산하여 줄바꿈이 바뀌면 다른 배치 내용으로 처리한다. field maxLength는 JavaScript 문자열의 UTF-16 코드 단위 길이다.

## 오류와 원자성

MALFORMED, TYPE, REQUIRED, RANGE, LENGTH, ENUM, EXTRA, DUPLICATE, FORMAT 코드가 있다. 한 행에 여러 오류가 있으면 모두 보존한다. RAG 질의는 첫 오류를 기준으로 하므로 복수 오류의 종합 설명은 아니다. 계약 자체 오류나 배치 충돌은 적재를 시작하지 않거나 롤백한다. 정상과 격리 행은 한 배치 트랜잭션에서 함께 저장한다. 잘못된 수정이나 revision 충돌은 레코드·수정 이력·상태 변경을 남기지 않는다.

갱신 이벤트는 지원하지 않으며 기존 레코드를 덮어쓰지 않는다. 이메일은 간단한 모양 검사다. 날짜시간은 UTC Z로 끝나는 ISO 형식만 지원한다.
