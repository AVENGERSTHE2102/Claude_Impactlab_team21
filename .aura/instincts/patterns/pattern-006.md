---
id: pattern-006
category: db
language: unknown
score: 50
tags: [db, react-hook-form]
---

## 컨텍스트
파일: schema.sql (Write 완료)

## 핵심 코드
```unknown
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Groups table: registered pilgrim families
CREATE TABLE groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_code VARCHAR(20) UNIQUE NOT NULL,
  primary_language VARCHAR(30) NOT NULL,
  member_count INT NOT NULL DEFAULT 1,
  children_count INT NOT NULL DEFAULT 0,
  elderly_count INT NOT NULL DEFAULT 0,
  contact_name VARCHAR(100),
  contact_phone VARCHAR(20),
  reunion_node VARCHAR(50) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cases table: lost person incidents
CREATE TABLE cases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_number VARCHAR(15) UNIQUE NOT NULL,
  group_code VARCHAR(20),
  person_name VARCHAR(100),
  person_category VARCHAR(30) NOT NULL DEFAULT 'ADULT',
  severity VARCHAR(10) NOT NULL DEFAULT 'AMBER',
  severity_reason TEXT,
  reported_language VARCHAR(50),
  raw_description TEXT NOT NULL,
  family_description TEXT,
  last_known_location TEXT,
  reunion_node VARCHAR(50) NOT NULL,
  message_to_person TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  volunteer_name VARCHAR(100),
  found_at_node VARCHAR(50),
  separated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reunited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Realtime on cases table
ALTER PUBLICATION supabase_realtime ADD TABLE cases;
ALTER PUBLICATION supabase_realtime ADD TABLE groups;

-- Indexes for performance
CREATE INDEX idx_cases_status ON cases(status);
CREATE INDEX idx_cases_severity ON cases(severity);
CREATE INDEX idx_cases_created_at ON cases(created_at DESC);
CREATE INDEX idx_groups_group_code ON groups(group_code);
```

## 태그
- db
- react-hook-form