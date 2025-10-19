CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DROP TABLE IF EXISTS job_skills;
DROP TABLE IF EXISTS jobs_fact;
DROP TABLE IF EXISTS skills_dim;
DROP TABLE IF EXISTS trend_metrics;
DROP TABLE IF EXISTS candidate_profiles;
DROP TABLE IF EXISTS cpi_iw;

CREATE TABLE skills_dim (
  skill_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  type TEXT DEFAULT 'tech',
  synonyms TEXT[] DEFAULT '{}'
);

CREATE TABLE jobs_fact (
  job_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  company TEXT,
  city TEXT,
  state TEXT,
  location TEXT,
  remote_flag BOOLEAN DEFAULT FALSE,
  salary_min NUMERIC,
  salary_max NUMERIC,
  currency TEXT DEFAULT 'INR',
  salary_period TEXT DEFAULT 'ANNUAL',
  posted_at TIMESTAMP NOT NULL,
  experience_band TEXT,
  source TEXT DEFAULT 'seed'
);

CREATE TABLE job_skills (
  job_id UUID REFERENCES jobs_fact(job_id) ON DELETE CASCADE,
  skill_id UUID REFERENCES skills_dim(skill_id) ON DELETE CASCADE,
  weight REAL DEFAULT 1.0,
  confidence REAL DEFAULT 0.9,
  PRIMARY KEY (job_id, skill_id)
);


CREATE TABLE trend_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city TEXT,
  role TEXT,
  skill TEXT,
  time_window TEXT,
  postings_count INT,
  growth_rate REAL,
  salary_p25 NUMERIC,
  salary_p50 NUMERIC,
  salary_p75 NUMERIC
);

CREATE TABLE candidate_profiles (
  user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  skills TEXT[],
  years_exp INT,
  target_role TEXT,
  city TEXT
);

-- CPI-IW: demo placeholders
CREATE TABLE cpi_iw (
  city TEXT PRIMARY KEY,
  index_num REAL
);

INSERT INTO cpi_iw(city, index_num) VALUES
 ('Bengaluru', 100.0),
 ('Hyderabad', 98.0),
 ('Pune', 96.0),
 ('Mumbai', 110.0),
 ('NCR', 104.0),
 ('Chennai', 97.0)
ON CONFLICT (city) DO NOTHING;
