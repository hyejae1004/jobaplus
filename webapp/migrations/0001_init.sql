CREATE TABLE IF NOT EXISTS data_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  link TEXT NOT NULL,
  description TEXT,
  provider TEXT,
  source_type TEXT,
  requires_api_key INTEGER DEFAULT 0,
  refresh_cycle TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS api_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER,
  cache_key TEXT NOT NULL UNIQUE,
  dataset_id TEXT,
  request_url TEXT,
  request_params_json TEXT,
  response_json TEXT,
  response_hash TEXT,
  response_content_type TEXT,
  http_status INTEGER,
  analysis_json TEXT,
  fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT,
  FOREIGN KEY (source_id) REFERENCES data_sources(id)
);

CREATE TABLE IF NOT EXISTS api_site_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset_id TEXT,
  site_name TEXT NOT NULL,
  agency_name TEXT,
  key_alias TEXT NOT NULL,
  key_value TEXT,
  encrypted_key_value TEXT NOT NULL,
  approval_status TEXT,
  last_called_at TEXT,
  last_result TEXT,
  auth_param_name TEXT DEFAULT 'serviceKey',
  test_url TEXT,
  test_params_json TEXT,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dataset_key_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset_id TEXT NOT NULL,
  api_name TEXT NOT NULL,
  site_key_id INTEGER NOT NULL,
  status TEXT DEFAULT 'connected',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (site_key_id) REFERENCES api_site_keys(id)
);

CREATE TABLE IF NOT EXISTS mock_personal_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scenario_name TEXT NOT NULL,
  profile_json TEXT NOT NULL,
  is_active INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS derived_user_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL,
  source_ref TEXT,
  profile_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  certificate_name TEXT NOT NULL,
  eligibility TEXT,
  exam_subjects_json TEXT,
  related_jobs_json TEXT,
  required_by_law INTEGER DEFAULT 0,
  source_refs_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  certificate_id INTEGER,
  application_start TEXT,
  application_end TEXT,
  exam_date TEXT,
  result_date TEXT,
  source_refs_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (certificate_id) REFERENCES certificates(id)
);

CREATE TABLE IF NOT EXISTS training_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_name TEXT NOT NULL,
  institution_name TEXT,
  address TEXT,
  region TEXT,
  learning_goals TEXT,
  curriculum_json TEXT,
  hours_total INTEGER,
  employment_rate REAL,
  tuition INTEGER,
  source_refs_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recommendation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  derived_profile_id INTEGER,
  recommendation_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (derived_profile_id) REFERENCES derived_user_profiles(id)
);

CREATE TABLE IF NOT EXISTS application_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  selected_item_id TEXT NOT NULL,
  application_type TEXT NOT NULL,
  resume_json TEXT NOT NULL,
  document_status TEXT DEFAULT 'mock_ready',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reset_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reset_scope TEXT NOT NULL,
  reset_result TEXT NOT NULL,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_test_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_name TEXT NOT NULL,
  dataset_name TEXT NOT NULL,
  key_alias TEXT,
  request_url TEXT,
  result_status TEXT,
  http_status INTEGER,
  duration_ms INTEGER,
  message TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ui_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  setting_key TEXT NOT NULL UNIQUE,
  setting_value TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS interest_areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  usage_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS korea_regions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sido TEXT NOT NULL,
  sigungu TEXT NOT NULL,
  region_label TEXT NOT NULL UNIQUE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  gender TEXT,
  birth_year INTEGER,
  address TEXT,
  phone TEXT,
  mobile TEXT,
  email TEXT,
  desired_region TEXT,
  interest_area TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS education_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  school_level TEXT NOT NULL,
  school_name TEXT NOT NULL,
  admission_date TEXT,
  graduation_date TEXT,
  major_name TEXT,
  minor_name TEXT,
  grade_text TEXT,
  is_highest INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  certificate_name TEXT NOT NULL,
  acquired_date TEXT,
  certificate_number TEXT,
  issuer_name TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employment_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  employment_start TEXT,
  employment_end TEXT,
  insurance_acquired_date TEXT,
  insurance_lost_date TEXT,
  employment_status TEXT,
  position_title TEXT,
  job_type TEXT,
  wage_text TEXT,
  main_duties TEXT,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS resume_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS education_application_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  course_title TEXT,
  payload_json TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
