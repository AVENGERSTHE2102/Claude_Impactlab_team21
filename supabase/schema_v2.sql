-- =============================================================================
-- JeevSamveda Setu v2 — additive schema (the production persistence path)
-- =============================================================================
-- The hackathon demo runs on a file-backed store (lib/store2.ts) so it works
-- with only an ANTHROPIC_API_KEY. This file is the Postgres/Supabase schema for
-- a real deployment. It is ADDITIVE — it does not touch the existing v1 tables
-- (groups, cases, reunion_nodes), so the current app keeps working.
--
-- Apply via the Supabase SQL editor or: psql "$DATABASE_URL" -f supabase/schema_v2.sql
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- pgvector for appearance semantic matching (nullable until an embedding model is wired)
CREATE EXTENSION IF NOT EXISTS vector;

-- -----------------------------------------------------------------------------
-- reports — the source-of-truth inbound report (one per WhatsApp/voice/operator msg)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  channel         VARCHAR(12) NOT NULL,            -- whatsapp | telegram | sms | operator | seed
  intent          VARCHAR(10) NOT NULL,            -- LOST | FOUND
  from_handle     TEXT,                            -- reporter contact (PII, consent-gated)
  raw_text        TEXT,
  raw_lang        VARCHAR(20),
  voice_transcript TEXT,
  voice_source    VARCHAR(10),                     -- sarvam | whisper | stub
  normalized      JSONB,                           -- NormalizedReport
  person_id       UUID,
  consent         BOOLEAN NOT NULL DEFAULT FALSE,
  retain_until    DATE,                            -- PII retention policy
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- persons — the normalized match index (one row per report). MISSING ≠ MISMATCH:
-- almost every column is nullable; matching drops blanks, never penalizes them.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS persons (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id       UUID NOT NULL REFERENCES reports(id),
  role            VARCHAR(10) NOT NULL,            -- LOST | FOUND
  status          VARCHAR(10) NOT NULL DEFAULT 'OPEN', -- OPEN|MATCHED|REUNITED|CLOSED
  -- raw, human-readable
  name_raw        TEXT,
  gender          VARCHAR(10),
  age_band        VARCHAR(8),
  language        VARCHAR(20),
  last_seen_raw   TEXT,
  appearance_text TEXT,
  appearance_tags JSONB,
  mobile_raw      TEXT,                            -- PII, consent-gated
  -- derived match keys
  name_norm       TEXT,
  name_dmeta      TEXT,
  name_dmeta_alt  TEXT,
  mobile_last4    VARCHAR(4),
  zone_id         INT,
  cluster         VARCHAR(10),                     -- NASHIK | TRIMBAK | OUTER
  lon             DOUBLE PRECISION,
  lat             DOUBLE PRECISION,
  age_band_ord    SMALLINT,
  appearance_vec  VECTOR(1024),                    -- NULL until an embedding model is wired
  blocking_keys   TEXT[] NOT NULL DEFAULT '{}',
  -- provenance
  channel         VARCHAR(12) NOT NULL,
  reported_at     TIMESTAMPTZ,
  source_case_id  TEXT,                            -- original CSV case_id for seeded rows
  is_duplicate_seed BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_persons_role     ON persons(role);
CREATE INDEX IF NOT EXISTS idx_persons_status   ON persons(status);
CREATE INDEX IF NOT EXISTS idx_persons_dmeta    ON persons(name_dmeta);
CREATE INDEX IF NOT EXISTS idx_persons_zone     ON persons(zone_id);
CREATE INDEX IF NOT EXISTS idx_persons_mobile4  ON persons(mobile_last4);
CREATE INDEX IF NOT EXISTS idx_persons_blocking ON persons USING GIN(blocking_keys);
-- vector index (build after backfilling embeddings):
-- CREATE INDEX idx_persons_vec ON persons USING ivfflat (appearance_vec vector_cosine_ops) WITH (lists = 100);

-- -----------------------------------------------------------------------------
-- match_candidates — candidate pairs from blocking, scored by fusion/adjudication
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS match_candidates (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  query_id     UUID NOT NULL REFERENCES persons(id),
  candidate_id UUID NOT NULL REFERENCES persons(id),
  block_reason TEXT[],
  fusion       JSONB NOT NULL,                     -- {score,coverage,error_margin,band,features}
  adjudication JSONB,                              -- {is_same_person,confidence,...}
  decided_by   VARCHAR(40),
  decision     VARCHAR(10),                        -- SAME | DIFFERENT | UNSURE | NULL
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (query_id, candidate_id)
);
CREATE INDEX IF NOT EXISTS idx_cand_query ON match_candidates(query_id);
CREATE INDEX IF NOT EXISTS idx_cand_band  ON match_candidates((fusion->>'band'));

-- -----------------------------------------------------------------------------
-- matches — confirmed identity links (the audit-safe "same person" graph)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS matches (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  person_a     UUID NOT NULL REFERENCES persons(id),
  person_b     UUID NOT NULL REFERENCES persons(id),
  confidence   REAL NOT NULL,
  method       VARCHAR(20) NOT NULL,               -- auto | operator | claude
  evidence     JSONB,
  confirmed_by VARCHAR(40),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- audit_log — append-only record of every action (responsible data handling)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  actor      VARCHAR(60) NOT NULL,                 -- system | <operator> | claude
  action     VARCHAR(40) NOT NULL,                 -- INGEST|MATCH_RUN|AUTO_MERGE|DECIDE|BROADCAST|NOTIFY|REDACT
  entity     VARCHAR(40),
  entity_id  UUID,
  detail     JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- durable offline queues (survive the peak-day network collapse)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingest_queue (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payload    JSONB NOT NULL,
  state      VARCHAR(10) NOT NULL DEFAULT 'PENDING', -- PENDING | DONE | ERROR
  attempts   INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS outbox (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider   VARCHAR(10),
  to_handle  TEXT,
  body       JSONB,
  state      VARCHAR(10) NOT NULL DEFAULT 'PENDING', -- PENDING | SENT | FAILED
  attempts   INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- broadcast_recipients — consent-gated zone broadcast opt-ins
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  zone_id    INT NOT NULL,
  handle     TEXT NOT NULL,
  role       VARCHAR(20),                          -- operator | volunteer | police | opted_in_public
  opted_in   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- additive columns on the existing v1 cases table (backward compatible)
-- -----------------------------------------------------------------------------
ALTER TABLE IF EXISTS cases ADD COLUMN IF NOT EXISTS report_id UUID;
ALTER TABLE IF EXISTS cases ADD COLUMN IF NOT EXISTS match_status VARCHAR(12) DEFAULT 'UNMATCHED';

-- Realtime for the live dashboard + review queue
ALTER PUBLICATION supabase_realtime ADD TABLE persons;
ALTER PUBLICATION supabase_realtime ADD TABLE match_candidates;

-- =============================================================================
-- PRIVACY: production deployments MUST enable Row Level Security + operator auth
-- before exposing any endpoint. Example retention purge (run daily):
--   UPDATE reports SET from_handle = NULL WHERE retain_until < CURRENT_DATE;
--   UPDATE persons SET mobile_raw = NULL, mobile_last4 = NULL
--     WHERE report_id IN (SELECT id FROM reports WHERE retain_until < CURRENT_DATE);
-- =============================================================================
