# DataSentinel 데이터정의서

작성일 2026년 12월 2일 · 버전 1.0

## 개요

DataSentinel의 실제 SQLite 테이블과 관계를 정의한다. 아래 표는 src/schema.sql을 메모리 DB에 적용한 PRAGMA table_info 및 foreign_key_list 결과에서 생성한다.

## ERD 다이어그램

![물리 ERD](assets/erd.svg)

batches 1 대 records N, batches 1 대 quarantine N, quarantine 1 대 repairs N 관계다. quarantine.resolved_record_id와 repairs.record_id는 records를 참조한다. 현재 API는 open 행만 한 번 해결하므로 각 격리 행의 성공 repair는 현재 1개까지다. 테이블 설계는 이력 확장을 허용한다.

batches는 계약 JSON과 계약 hash를 스냅샷으로 저장한다. records.external_id는 전체 DB에서 UNIQUE이며 계약이나 배치별 namespace가 없다. 서로 다른 계약이 같은 식별자를 사용하면 충돌할 수 있다. records payload는 키를 정렬한 JSON을 기준으로 hash를 계산한다. 원본 raw는 quarantine에 유지하고 repairs는 replacement_json을 별도 보존한다.

created_at은 UTC ISO 문자열이다. batch.accepted는 현재 해당 배치의 records 수이고 quarantined는 해결된 행까지 포함하는 원본 오류 이력 수다. 수정 후 두 수치를 단순 합산하면 입력 수와 다를 수 있다. 동일 내용으로 생략된 행 수는 첫 ingest 반환에만 있으며 별도 행 원장으로 저장하지 않는다. 배치 재조회는 이 생략 수를 재계산하지 않는다. RAG 대화는 DB에 저장하지 않고 CLI에 출력한다.

## 테이블 정의

### batches

| 열 | 타입 | NOT NULL | 키·참조 |
| --- | --- | --- | --- |
| id | INTEGER | N | PK 없음 |
| batch_key | TEXT | Y | 없음 |
| content_hash | TEXT | Y | 없음 |
| contract_json | TEXT | Y | 없음 |
| contract_hash | TEXT | Y | 없음 |
| total | INTEGER | Y | 없음 |
| created_at | TEXT | Y | 없음 |

### quarantine

| 열 | 타입 | NOT NULL | 키·참조 |
| --- | --- | --- | --- |
| id | INTEGER | N | PK 없음 |
| batch_id | INTEGER | Y | batches.id |
| line | INTEGER | Y | 없음 |
| raw | TEXT | Y | 없음 |
| errors_json | TEXT | Y | 없음 |
| state | TEXT | Y | 없음 |
| revision | INTEGER | Y | 없음 |
| resolved_record_id | INTEGER | N | records.id |

### records

| 열 | 타입 | NOT NULL | 키·참조 |
| --- | --- | --- | --- |
| id | INTEGER | N | PK 없음 |
| external_id | TEXT | Y | 없음 |
| payload_json | TEXT | Y | 없음 |
| payload_hash | TEXT | Y | 없음 |
| batch_id | INTEGER | Y | batches.id |
| line | INTEGER | Y | 없음 |

### repairs

| 열 | 타입 | NOT NULL | 키·참조 |
| --- | --- | --- | --- |
| id | INTEGER | N | PK 없음 |
| quarantine_id | INTEGER | Y | quarantine.id |
| record_id | INTEGER | Y | records.id |
| replacement_json | TEXT | Y | 없음 |
| created_at | TEXT | Y | 없음 |

## 저장과 백업

서버·CLI worker를 종료한 뒤 data 폴더 전체를 복사한다. WAL 사용 중인 DB 파일만 복사하면 최신 데이터가 빠질 수 있다. 자동 백업·복구 훈련과 개인정보 보존 정책은 구현하지 않았다. 예제와 evidence에는 가상 데이터만 포함한다.
