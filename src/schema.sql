PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS batches(
 id INTEGER PRIMARY KEY, batch_key TEXT NOT NULL UNIQUE, content_hash TEXT NOT NULL,
 contract_json TEXT NOT NULL CHECK(json_valid(contract_json)), contract_hash TEXT NOT NULL,
 total INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS records(
 id INTEGER PRIMARY KEY, external_id TEXT NOT NULL UNIQUE, payload_json TEXT NOT NULL CHECK(json_valid(payload_json)), payload_hash TEXT NOT NULL,
 batch_id INTEGER NOT NULL REFERENCES batches(id), line INTEGER NOT NULL
);
-- 검증을 통과하지 못한 원문과 오류 목록을 행 단위로 보존한다. 나중에 수정 기록을 조회할 수 있도록 해결돼도 격리 행을 삭제하지 않는다.
CREATE TABLE IF NOT EXISTS quarantine(
 id INTEGER PRIMARY KEY, batch_id INTEGER NOT NULL REFERENCES batches(id), line INTEGER NOT NULL,
 raw TEXT NOT NULL, errors_json TEXT NOT NULL CHECK(json_valid(errors_json)),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','resolved')), revision INTEGER NOT NULL DEFAULT 0,
 resolved_record_id INTEGER REFERENCES records(id), UNIQUE(batch_id,line)
);
-- 대체 값과 최종 연결 레코드를 남겨 어느 격리 행을 어떻게 해결했는지 확인한다. 이것이 원본 데이터를 직접 덮어쓰지 않는 이유다.
CREATE TABLE IF NOT EXISTS repairs(
 id INTEGER PRIMARY KEY, quarantine_id INTEGER NOT NULL REFERENCES quarantine(id),
 record_id INTEGER NOT NULL REFERENCES records(id), replacement_json TEXT NOT NULL CHECK(json_valid(replacement_json)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_quarantine_state ON quarantine(state,batch_id);
