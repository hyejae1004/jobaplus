# plan.md: 잡아플러스 웹앱 아키텍처 및 실행 계획

문서 ID: `JBP-PLAN-001`

이 문서는 잡아플러스 웹앱의 실제 실행 구조, 디렉토리 구조, 프론트엔드/백엔드 아키텍처, SQLite 기반 로컬 데이터베이스, 서버 실행 자동화 방식을 관리한다.
작업 지시 원문과 기능 요구사항은 `docs/prompts.md`, 화면 기획은 `docs/ux.md`에서 관리한다.
화면의 버튼, 메뉴, 링크, 타일 선택 동작은 `docs/action.md`에서 관리한다.

## 1. 현재 목표

잡아플러스는 프론트엔드, 백엔드, 로컬 데이터베이스, 실행 자동화를 포함하는 웹앱으로 구성한다.
로컬 실행 장벽을 낮추기 위해 데이터베이스는 SQLite를 기본으로 사용한다.

확정 기준:

- 최상위 웹앱 디렉토리: `webapp/`
- 프론트엔드 디렉토리: `webapp/front/`
- 백엔드 디렉토리: `webapp/backend/`
- 구현 언어: TypeScript
- 프론트엔드 기술: Next.js
- 백엔드 기술: Node.js/TypeScript 기반 API 서버 또는 Next.js Route Handler와 분리 가능한 서비스 계층
- 기본 데이터베이스: SQLite
- 기본 실행 방식: Docker 없이 로컬 파일 DB로 실행
- 선택 인프라: Docker는 향후 Redis, 검색엔진, 배포 검증 등이 필요할 때만 사용
- 실행 진입점: `webapp/run.ps1` 및 필요 시 `webapp/run.sh`
- 로그 위치: `webapp/logs/`

## 2. 목표 디렉토리 구조

```text
webapp/
  README.md
  run.ps1
  run.sh
  .env.example
  data/
    jobaplus.sqlite
    seed/
    exports/
  logs/
    front/
    backend/
    run/
    db/
  front/
    package.json
    next.config.ts
    tsconfig.json
    src/
      app/
      components/
      features/
      lib/
      styles/
      types/
    public/
      data/
  backend/
    package.json
    tsconfig.json
    src/
      main.ts
      config/
      db/
      modules/
      routes/
      services/
      jobs/
      utils/
    prisma/
      schema.prisma
      migrations/
  infra/
    scripts/
      check-env.ps1
      init-sqlite.ps1
      migrate.ps1
      seed.ps1
```

구성 원칙:

- `front/`는 화면, 사용자 입력, 추천 결과 표시, 학습 대시보드를 담당한다.
- `backend/`는 공공데이터 호출, 인증키 보호, 추천 계산, 데이터 정규화, 사용자/학습 데이터 API를 담당한다.
- `data/`에는 SQLite DB 파일, 시드 데이터, 내보내기 산출물을 둔다.
- `infra/`는 로컬 개발 환경 준비, SQLite 초기화, 마이그레이션, 시드 작업을 담당한다.
- `logs/`에는 실행 로그를 남기되 민감정보와 인증키는 기록하지 않는다.

## 3. 프론트엔드 아키텍처

작업 ID: `JBP-WEBAPP-FRONT-001`

프론트엔드는 Next.js App Router와 TypeScript를 기준으로 구성한다.

역할:

- 사용자 프로필 입력
- 자격증/교육과정 추천 화면
- 자격증 상세 화면
- 교육과정 비교 화면
- 개인화 학습 대시보드
- 데이터 출처 및 갱신 상태 표시

권장 구조:

```text
front/src/app/
  page.tsx
  layout.tsx
  recommendations/
  certificates/
  courses/
  learning/
  admin/

front/src/features/
  profile/
  recommendations/
  certificates/
  courses/
  learning/
  data-sources/
```

프론트엔드 원칙:

- 인증키와 외부 API 키는 프론트엔드에 노출하지 않는다.
- 화면 데이터는 백엔드 API를 통해 조회한다.
- 서버 상태와 사용자 입력 상태를 분리한다.
- 모바일과 데스크톱에서 모두 사용할 수 있는 반응형 UI를 기본으로 한다.

## 4. 백엔드 아키텍처

작업 ID: `JBP-WEBAPP-BACKEND-001`

백엔드는 TypeScript 기반 API 서버로 구성하고, 향후 Next.js Route Handler로 합치거나 별도 서버로 분리할 수 있도록 서비스 계층을 독립적으로 설계한다.

역할:

- 공공데이터 API 호출과 인증키 보호
- SQLite 읽기/쓰기
- 추천 점수 계산
- 시험일정, 자격정보, 교육과정 데이터 정규화
- 사용자 학습계획, 즐겨찾기, 추천 이력 관리
- API 호출 실패 원인 분류와 로그 기록

권장 모듈:

```text
backend/src/modules/
  auth/
  public-data/
  certificates/
  courses/
  recommendations/
  learning-plans/
  notifications/
  admin/
```

백엔드 원칙:

- 외부 API 호출은 백엔드에서만 수행한다.
- 인증키는 `.env` 또는 로컬 비밀 파일에서만 읽는다.
- API 응답은 도메인 모델로 정규화한 뒤 프론트엔드에 전달한다.
- 실패 로그에는 요청 ID, 데이터셋 ID, 원인 코드, 다음 조치만 남기고 키 값은 남기지 않는다.
- SQLite DB 파일은 Git에 커밋하지 않고, 스키마와 시드 데이터만 커밋한다.

## 5. SQLite 데이터베이스

작업 ID: `JBP-INFRA-DB-001`

SQLite는 별도 서버 설치 없이 파일 기반으로 실행한다.
따라서 Docker Desktop 설치나 별도 DB 서버 실행 과정이 필요 없다.

초기 데이터베이스:

- DB 파일: `webapp/data/jobaplus.sqlite`
- 개발 백업 파일: `webapp/data/exports/`
- 시드 데이터: `webapp/data/seed/`
- 연결 문자열: `file:./data/jobaplus.sqlite`

초기 테이블 후보:

- `data_sources`
- `api_cache`
- `api_site_keys`
- `dataset_key_mappings`
- `mock_personal_profiles`
- `derived_user_profiles`
- `certificates`
- `exam_schedules`
- `training_courses`
- `recommendation_events`
- `learning_plans`
- `user_profiles`
- `job_logs`
- `reset_logs`

마이그레이션 원칙:

- 스키마 변경은 `backend/prisma/migrations/` 또는 선택한 SQLite 마이그레이션 폴더에 기록한다.
- 개발 초기에는 Prisma + SQLite를 우선 후보로 둔다.
- 시드 데이터는 반복 실행해도 같은 결과가 나오도록 idempotent 방식으로 작성한다.
- DB 파일이 없으면 `run.ps1`이 자동으로 생성하고 마이그레이션을 실행한다.

## 6. 실행 자동화

작업 ID: `JBP-INFRA-RUN-001`

`webapp/run.ps1`은 Docker 확인 없이 Node.js와 SQLite 파일 DB 기준으로 실행한다.

`webapp/run.ps1` 실행 흐름:

```text
1. Node.js 설치 여부 확인
2. Node.js가 없으면 사용자 영역 `winget` 설치 또는 `webapp/.runtime/node` 포터블 설치 시도
3. npm 또는 pnpm 설치 여부 확인
4. `webapp/data/` 디렉토리 생성
5. `webapp/logs/` 하위 디렉토리 생성
6. `.env`가 없으면 `.env.example` 기준으로 생성 안내
7. 백엔드 의존성 설치
8. 프론트엔드 의존성 설치
9. SQLite DB 파일 존재 여부 확인
10. DB 파일이 없으면 생성
11. DB 마이그레이션 실행
12. 필요 시 시드 데이터 적재
13. 백엔드 서버 실행
14. 프론트엔드 서버 실행
15. 로그를 `webapp/logs/` 아래에 저장
```

자동화 원칙:

- Docker 설치를 요구하지 않는다.
- 별도 DB 서버 실행을 요구하지 않는다.
- SQLite DB 파일이 없으면 자동 생성한다.
- Node.js가 없으면 자동 설치를 시도하고, 설치 실패 시에만 수동 설치 안내를 출력한다.
- 관리자 권한이 필요한 작업은 기본 실행 흐름에 포함하지 않는다.

## 7. 실행 파일 요구사항

작업 ID: `JBP-INFRA-RUN-002`

`webapp/` 아래에서 곧바로 서버를 실행할 수 있어야 한다.

필수 파일:

- `webapp/run.ps1`: Windows 기본 실행 파일
- `webapp/run.cmd`: PowerShell 실행 정책 차단 시 사용하는 Windows 우회 실행 파일
- `webapp/run.sh`: macOS/Linux 보조 실행 파일
- `webapp/.env.example`: 환경변수 템플릿
- `webapp/README.md`: 실행 방법과 문제 해결

선택 파일:

- `webapp/docker-compose.yml`: 향후 Redis, 검색엔진, 통합 테스트가 필요할 때만 추가

권장 실행 명령:

```powershell
cd webapp
.\run.ps1
```

PowerShell 실행 정책으로 `.ps1` 실행이 차단되면 아래 명령을 사용한다.

```cmd
cd webapp
run.cmd
```

로그 파일:

```text
webapp/logs/run/run-YYYYMMDD-HHMMSS.log
webapp/logs/backend/backend-YYYYMMDD-HHMMSS.log
webapp/logs/front/front-YYYYMMDD-HHMMSS.log
webapp/logs/db/sqlite-YYYYMMDD-HHMMSS.log
```

## 8. SQLite 스키마 초안

```sql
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
  request_url TEXT,
  request_params_json TEXT,
  response_json TEXT,
  response_hash TEXT,
  fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT,
  FOREIGN KEY (source_id) REFERENCES data_sources(id)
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
  source_refs_json TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

추가 관리 테이블 후보:

```sql
CREATE TABLE IF NOT EXISTS api_site_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_name TEXT NOT NULL,
  agency_name TEXT,
  key_alias TEXT NOT NULL,
  encrypted_key_value TEXT NOT NULL,
  approval_status TEXT,
  last_called_at TEXT,
  last_result TEXT,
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

CREATE TABLE IF NOT EXISTS reset_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reset_scope TEXT NOT NULL,
  reset_result TEXT NOT NULL,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

## 9. 환경변수 초안

```text
NODE_ENV=development
APP_ENV=local
FRONT_PORT=3000
BACKEND_PORT=4000
DATABASE_URL=file:./data/jobaplus.sqlite
SQLITE_DB_PATH=./data/jobaplus.sqlite
PUBLIC_DATA_SERVICE_KEY=
LOG_LEVEL=info
```

보안 원칙:

- `.env`와 `.env.local`은 커밋하지 않는다.
- `.env.example`에는 실제 키를 넣지 않는다.
- `webapp/data/*.sqlite`는 커밋하지 않는다.
- 인증키 값은 로그에 남기지 않는다.

## 10. 단계별 체크리스트

### 10.1 문서 정리

- [x] `docs/작업지시서.md`를 `docs/prompts.md`로 변경
- [x] `docs/화면기획서.md`를 `docs/ux.md`로 변경
- [x] 웹앱 실행 아키텍처를 `docs/plan.md`로 분리
- [x] 기본 DB를 SQLite로 변경

### 10.2 웹앱 골격

- [x] `webapp/` 디렉토리 생성
- [x] `webapp/front/` Next.js TypeScript 프로젝트 생성
- [x] `webapp/backend/` TypeScript API 서버 프로젝트 생성
- [ ] 공통 코드와 타입 공유 방식 결정
- [x] `.env.example` 작성

### 10.3 데이터베이스

- [x] `webapp/data/` 디렉토리 생성
- [x] SQLite 연결 방식 결정
- [ ] DB 마이그레이션 도구 선택
- [x] 초기 스키마 작성
- [x] 시드 데이터 적재 스크립트 작성
- [x] `webapp/data/*.sqlite` Git 제외 설정

### 10.4 실행 자동화

- [x] `webapp/run.ps1` 작성
- [x] Node.js 설치 여부 확인 로직 작성
- [x] SQLite DB 파일 자동 생성 로직 작성
- [ ] DB 마이그레이션 자동 실행
- [ ] 프론트엔드/백엔드 의존성 설치 자동화
- [x] 프론트엔드/백엔드 동시 실행 자동화
- [x] 서버 로그 파일 저장 확인

### 10.5 검증

- [x] `.\run.ps1` 한 번으로 SQLite DB, 백엔드, 프론트엔드가 준비된다.
- [x] 브라우저에서 `http://127.0.0.1:4173` 접속이 가능하다.
- [x] 백엔드 헬스체크가 `http://127.0.0.1:4173/api/health`에서 응답한다.
- [x] SQLite 파일 준비가 성공한다.
- [x] 로그가 `webapp/logs/`에 생성된다.
- [ ] 인증키와 민감정보가 로그와 프론트엔드 번들에 포함되지 않는다.

## 11. Docker의 처리

Docker는 기본 실행에 필요하지 않다.

사용하지 않는 경우:

- 로컬 개발
- SQLite 기반 MVP
- 공공데이터 캐시
- 추천 이력과 학습계획 저장

향후 선택적으로 사용할 수 있는 경우:

- 외부 DB 전환 검증
- Redis, 큐, 검색엔진 등 외부 인프라 도입
- 운영 배포와 가까운 컨테이너 통합 테스트

## 12. 목업 연동 및 초기화 기준

개인정보 연동은 실제 외부 연동을 목표로 하되, 연동이 어려운 경우 목업 개인정보 데이터를 사용한다.

목업 연동 기준:

- 목업 데이터는 `mock_personal_profiles`에 저장한다.
- 목업 데이터로 테스트할 때 화면에는 `목업 연동` 배지를 표시한다.
- 외부 연동 데이터와 목업 데이터는 모두 `derived_user_profiles`로 변환해 추천에 사용한다.

관리자 초기화 기준:

- API 호출 캐시, 정규화 데이터, 추천 캐시, 목업 개인정보 데이터를 초기화할 수 있어야 한다.
- 인증키는 기본 초기화 대상에서 제외한다.
- 인증키 초기화는 별도 확인을 받은 경우에만 수행한다.
- 모든 초기화 이력은 `reset_logs`에 기록한다.

## 13. 이전 정적 웹앱 기준의 처리

기존 GitHub Pages 정적 웹앱 기준은 초기 기록으로 보존한다.
다만 신규 구현 기준은 `webapp/front`와 `webapp/backend`를 포함하는 Next.js/TypeScript + SQLite 구조로 한다.

정적 JSON은 완전히 폐기하지 않고 다음 용도로 유지할 수 있다.

- 초기 시드 데이터
- 공공데이터 캐시
- 백엔드 테스트 fixture
- 프론트엔드 목업 데이터

## 14. 기술 스택 기준

작업지시서의 기술 스택 기준은 이 섹션을 참조한다.

권장 구성:

- 언어: TypeScript
- 프론트엔드: Next.js + TypeScript
- 백엔드: Node.js + TypeScript API 서버 또는 Next.js와 분리 가능한 서비스 계층
- 스타일링: CSS Modules 또는 Tailwind CSS
- 데이터베이스: SQLite
- 로컬 인프라: 별도 DB 서버 없이 파일 기반 SQLite
- 데이터 형식: SQLite, JSON, CSV, Markdown
- 실행 자동화: `webapp/run.ps1`
- 코드 저장소: `https://github.com/hyejae1004/jobaplus.git`

선정 이유:

- TypeScript는 대규모 유지보수와 정적 타입 검증에 유리하다.
- Next.js는 화면, 라우팅, 서버 렌더링, API 연동을 함께 다룰 수 있어 웹앱 확장에 유리하다.
- SQLite는 별도 설치 없이 파일 기반으로 실행할 수 있어 초기 MVP와 로컬 개발에 적합하다.
- 추후 동시 접속, 운영 서버, 고급 검색 요구가 커지면 외부 DB 또는 검색 저장소로 확장할 수 있다.

## 15. 로컬 캐시 및 SQLite 관리 방침

작업지시서의 캐시와 SQLite 관리 기준은 이 섹션을 참조한다.

예상 구조:

```text
jobaplus/cache/
  raw/
  normalized/
  logs/
webapp/data/jobaplus.sqlite
webapp/data/seed/
webapp/data/exports/
webapp/logs/
```

캐시 목적:

- 공공데이터 API 반복 호출 감소
- 원본 데이터와 정규화 데이터 분리
- 수집 이력 관리
- 추천 결과 디버깅
- API 응답 변경 추적

운영 원칙:

- `jobaplus/cache/` 폴더는 개발용 전처리 산출물 관리에 사용한다.
- 전처리 결과는 SQLite 시드 데이터, 백엔드 fixture, 또는 프론트엔드 목업 JSON으로 재사용한다.
- 브라우저는 기본적으로 백엔드 API를 통해 데이터를 조회한다.
- `webapp/data/*.sqlite`는 Git에 커밋하지 않는다.

캐시 만료 기준:

- 시험일정: 1일
- 훈련과정: 1일
- 훈련기관 기본정보: 7일
- 자격증 기본정보: 30일
- 법령 필수 자격 정보: 7일
- 기출문제 메타데이터: 30일

## 16. Codex 작업 원칙

작업지시서의 Codex 작업 기준은 이 섹션을 참조한다.

### 16.1 작업 전 확인

- [ ] 현재 브랜치 확인
- [ ] Git 상태 확인
- [ ] 기존 파일 변경사항 확인
- [ ] `공공데이터리스트.xlsx` 잠금 해제 여부 확인
- [ ] 필요한 API 키와 환경변수 확인
- [ ] `cache` 폴더 존재 여부 확인
- [ ] 공공데이터포털 활용신청 상태 확인
- [ ] API별 샘플 호출 성공 여부 확인
- [ ] `.env.example`과 `.env.local` 키 이름 일치 여부 확인
- [ ] `webapp/front`와 `webapp/backend` 구조가 있는지 확인
- [ ] SQLite DB 파일 경로 확인
- [ ] DB 파일이 없을 때 자동 생성 가능한지 확인
- [ ] `webapp/run.ps1` 실행 로그 저장 위치 확인

### 16.2 토큰 최적화 원칙

- 큰 원본 데이터는 마크다운에 직접 붙여넣지 않는다.
- 공공데이터 원본 응답은 `jobaplus/cache/raw`에 저장한다.
- 정규화된 요약 데이터는 `jobaplus/cache/normalized` 또는 SQLite에 저장한다.
- Codex가 다시 참고해야 하는 결정사항은 `codex_work_cache` 테이블 또는 회고관리 문서에 요약한다.
- 긴 API 응답은 해시와 요약만 문서에 남긴다.
- 동일한 데이터 요청은 먼저 SQLite 캐시를 확인한 뒤 만료되었을 때만 재호출한다.
- 배포용 데이터와 DB 시드 데이터는 재사용 가능한 작은 단위로 분할한다.

### 16.3 구현 작업 순서

- [ ] GitHub 저장소 연결 상태 확인
- [ ] `webapp/` 루트 디렉토리 생성
- [ ] `webapp/front` Next.js + TypeScript 프로젝트 생성
- [ ] `webapp/backend` TypeScript API 서버 생성
- [ ] `webapp/run.ps1` 작성
- [ ] `webapp/data/` 디렉토리 생성
- [ ] SQLite DB 파일 자동 생성 확인
- [ ] 기본 페이지와 입력 폼 구현
- [ ] 백엔드 헬스체크 API 구현
- [ ] DB 스키마와 마이그레이션 설계
- [ ] 공공데이터 목록 엑셀 파서 작성
- [ ] 공공데이터포털 활용신청 및 API 키 설정
- [ ] 로컬 전처리 스크립트 작성
- [ ] 데이터 소스 매핑 테이블 생성
- [ ] 자격증 검색용 DB 테이블 또는 시드 데이터 생성
- [ ] 시험일정용 DB 테이블 또는 시드 데이터 생성
- [ ] 추천 점수 계산 모듈 구현
- [ ] 추천 결과 화면 구현
- [ ] 학습계획 생성 모듈 구현
- [ ] 로컬 실행 자동화 검증

## 17. 다음 실행 작업

다음 작업은 아래 순서로 진행한다.

- [x] `webapp/` 실제 디렉토리 생성
- [x] `webapp/data/` SQLite 데이터 디렉토리 생성
- [x] `webapp/run.ps1` 작성
- [x] `webapp/front` Next.js TypeScript 초기화
- [x] `webapp/backend` TypeScript API 서버 초기화
- [x] SQLite 파일 준비와 헬스체크 검증
- [ ] Next.js/Backend 의존성 설치 후 정식 TypeScript 서버 실행 검증
- [ ] SQLite 실제 쿼리 어댑터 연결
- [ ] 관리자 인증키 저장/초기화 API를 SQLite 쓰기로 연결
