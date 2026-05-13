import { datasetSeeds, interestAreaSeeds, profileSeeds, regionSeeds } from "./seed-data.js";

let initialized = false;

const schemaSql = `
CREATE TABLE IF NOT EXISTS public_datasets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rank_no INTEGER NOT NULL,
  dataset_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  agency_name TEXT NOT NULL,
  link TEXT NOT NULL,
  category TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS api_site_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset_id TEXT NOT NULL UNIQUE,
  site_name TEXT NOT NULL,
  agency_name TEXT,
  key_alias TEXT NOT NULL,
  key_value TEXT,
  approval_status TEXT,
  auth_param_name TEXT DEFAULT 'serviceKey',
  test_url TEXT,
  test_params_json TEXT,
  notes TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS interest_areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  usage_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS korea_regions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sido TEXT NOT NULL,
  sigungu TEXT NOT NULL,
  region_label TEXT NOT NULL UNIQUE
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
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  certificate_name TEXT NOT NULL,
  acquired_date TEXT,
  certificate_number TEXT,
  issuer_name TEXT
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
  notes TEXT
);

CREATE TABLE IF NOT EXISTS recommendation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id TEXT NOT NULL,
  interest_area TEXT,
  desired_region TEXT,
  result_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;

async function seedDatasets(db) {
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM public_datasets").first();
  if (Number(existing?.count || 0) > 0) return;

  for (const item of datasetSeeds) {
    await db.prepare(`
      INSERT INTO public_datasets (rank_no, dataset_id, title, agency_name, link, category)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      item.rank,
      item.datasetId,
      item.title,
      item.agencyName,
      item.link,
      item.category
    ).run();

    await db.prepare(`
      INSERT INTO api_site_keys (dataset_id, site_name, agency_name, key_alias, key_value, approval_status, auth_param_name, test_url, test_params_json, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      item.datasetId,
      item.title,
      item.agencyName,
      `${item.datasetId}_key`,
      "",
      "대기",
      "serviceKey",
      item.link,
      "{}",
      item.link
    ).run();
  }
}

async function seedInterests(db) {
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM interest_areas").first();
  if (Number(existing?.count || 0) > 0) return;
  for (const item of interestAreaSeeds) {
    await db.prepare("INSERT INTO interest_areas (code, label, usage_count) VALUES (?, ?, ?)").bind(
      item.code,
      item.label,
      item.usageCount
    ).run();
  }
}

async function seedRegions(db) {
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM korea_regions").first();
  if (Number(existing?.count || 0) > 0) return;
  for (const item of regionSeeds) {
    await db.prepare("INSERT INTO korea_regions (sido, sigungu, region_label) VALUES (?, ?, ?)").bind(
      item.sido,
      item.sigungu,
      item.regionLabel
    ).run();
  }
}

async function seedProfiles(db) {
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM user_profiles").first();
  if (Number(existing?.count || 0) > 0) return;

  for (const profile of profileSeeds) {
    await db.prepare(`
      INSERT INTO user_profiles (
        login_id, full_name, gender, birth_year, address, phone, mobile, email, desired_region, interest_area
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      profile.loginId,
      profile.fullName,
      profile.gender,
      profile.birthYear,
      profile.address,
      profile.phone,
      profile.mobile,
      profile.email,
      profile.desiredRegion,
      profile.interestArea
    ).run();

    for (const education of profile.educations) {
      await db.prepare(`
        INSERT INTO education_records (
          login_id, school_level, school_name, admission_date, graduation_date,
          major_name, minor_name, grade_text, is_highest, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        profile.loginId,
        education.schoolLevel,
        education.schoolName,
        education.admissionDate,
        education.graduationDate,
        education.majorName,
        education.minorName,
        education.gradeText,
        education.isHighest,
        education.sortOrder
      ).run();
    }

    for (const certificate of profile.certificates) {
      await db.prepare(`
        INSERT INTO user_certificates (
          login_id, certificate_name, acquired_date, certificate_number, issuer_name
        ) VALUES (?, ?, ?, ?, ?)
      `).bind(
        profile.loginId,
        certificate.certificateName,
        certificate.acquiredDate,
        certificate.certificateNumber,
        certificate.issuerName
      ).run();
    }

    for (const history of profile.employmentHistory) {
      await db.prepare(`
        INSERT INTO employment_history (
          login_id, company_name, employment_start, employment_end, insurance_acquired_date,
          insurance_lost_date, employment_status, position_title, job_type, wage_text, main_duties, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        profile.loginId,
        history.companyName,
        history.employmentStart,
        history.employmentEnd,
        history.insuranceAcquiredDate,
        history.insuranceLostDate,
        history.employmentStatus,
        history.positionTitle,
        history.jobType,
        history.wageText,
        history.mainDuties,
        history.notes
      ).run();
    }
  }
}

export async function ensureDatabase(db) {
  if (initialized) return;
  await db.exec(schemaSql);
  await seedDatasets(db);
  await seedInterests(db);
  await seedRegions(db);
  await seedProfiles(db);
  initialized = true;
}

export async function getAdminState(db) {
  const datasets = await db.prepare(`
    SELECT
      d.rank_no AS rankNo,
      d.dataset_id AS datasetId,
      d.title,
      d.agency_name AS agencyName,
      d.link,
      d.category,
      k.id,
      k.key_alias AS keyAlias,
      k.key_value AS keyValue,
      k.approval_status AS approvalStatus,
      k.auth_param_name AS authParamName,
      k.test_url AS testUrl,
      k.test_params_json AS testParamsJson,
      k.notes
    FROM public_datasets d
    LEFT JOIN api_site_keys k ON k.dataset_id = d.dataset_id
    ORDER BY d.rank_no ASC
  `).all();

  const keySavedCount = datasets.results.filter((item) => item.keyValue).length;
  return {
    datasets: datasets.results,
    summary: {
      datasetTotal: datasets.results.length,
      keySavedCount
    }
  };
}

export async function saveDatasetKey(db, payload) {
  const paramsJson = typeof payload.testParamsJson === "string"
    ? payload.testParamsJson
    : JSON.stringify(payload.testParamsJson || {});

  await db.prepare(`
    UPDATE api_site_keys
    SET
      key_alias = ?,
      key_value = ?,
      approval_status = ?,
      auth_param_name = ?,
      test_url = ?,
      test_params_json = ?,
      notes = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE dataset_id = ?
  `).bind(
    payload.keyAlias || `${payload.datasetId}_key`,
    payload.keyValue || "",
    payload.approvalStatus || "저장",
    payload.authParamName || "serviceKey",
    payload.testUrl || "",
    paramsJson,
    payload.notes || "",
    payload.datasetId
  ).run();

  return { ok: true };
}

export async function getRecommendationState(db) {
  const profiles = await db.prepare(`
    SELECT
      login_id AS loginId,
      full_name AS fullName,
      gender,
      birth_year AS birthYear,
      address,
      phone,
      mobile,
      email,
      desired_region AS desiredRegion,
      interest_area AS interestArea
    FROM user_profiles
    ORDER BY login_id ASC
  `).all();

  const interests = await db.prepare(`
    SELECT code, label, usage_count AS usageCount
    FROM interest_areas
    ORDER BY usage_count DESC, label ASC
  `).all();

  const regions = await db.prepare(`
    SELECT region_label AS regionLabel
    FROM korea_regions
    ORDER BY region_label ASC
  `).all();

  const enrichedProfiles = [];
  for (const profile of profiles.results) {
    const educations = await db.prepare(`
      SELECT
        school_level AS schoolLevel,
        school_name AS schoolName,
        admission_date AS admissionDate,
        graduation_date AS graduationDate,
        major_name AS majorName,
        minor_name AS minorName,
        grade_text AS gradeText,
        is_highest AS isHighest,
        sort_order AS sortOrder
      FROM education_records
      WHERE login_id = ?
      ORDER BY sort_order ASC
    `).bind(profile.loginId).all();

    const certificates = await db.prepare(`
      SELECT
        certificate_name AS certificateName,
        acquired_date AS acquiredDate,
        certificate_number AS certificateNumber,
        issuer_name AS issuerName
      FROM user_certificates
      WHERE login_id = ?
      ORDER BY acquired_date DESC, certificate_name ASC
    `).bind(profile.loginId).all();

    const employmentHistory = await db.prepare(`
      SELECT
        company_name AS companyName,
        employment_start AS employmentStart,
        employment_end AS employmentEnd,
        insurance_acquired_date AS insuranceAcquiredDate,
        insurance_lost_date AS insuranceLostDate,
        employment_status AS employmentStatus,
        position_title AS positionTitle,
        job_type AS jobType,
        wage_text AS wageText,
        main_duties AS mainDuties,
        notes
      FROM employment_history
      WHERE login_id = ?
      ORDER BY employment_start DESC
    `).bind(profile.loginId).all();

    enrichedProfiles.push({
      ...profile,
      educations: educations.results,
      certificates: certificates.results,
      employmentHistory: employmentHistory.results
    });
  }

  return {
    loginIds: enrichedProfiles.map((item) => item.loginId),
    interestAreas: interests.results,
    regions: regions.results,
    profiles: enrichedProfiles
  };
}

export function buildRecommendationResult(profile, interestArea, desiredRegion) {
  const tracks = [
    {
      keywords: ["회계", "사무", "행정"],
      certificate: "전산회계 1급",
      examWindow: "다음 회차 접수 예상 2~4주 이내",
      eligibility: "학력 제한 없이 응시 가능",
      course: "회계 기초 + 전산회계 실습",
      studyPlan: ["1주차 회계원리 정리", "2주차 분개/전표 실습", "3주차 기출문제 풀이", "4주차 모의고사 점검"]
    },
    {
      keywords: ["IT", "전산", "운영", "지원"],
      certificate: "정보처리기사",
      examWindow: "정기 기사 회차 기준 일정 확인",
      eligibility: "학력·경력 조건 확인 필요",
      course: "SQL/알고리즘/시스템 운영 보강 과정",
      studyPlan: ["1주차 컴퓨터 일반 정리", "2주차 데이터베이스 기초", "3주차 알고리즘/실무 이론", "4주차 기출 및 약점 보완"]
    },
    {
      keywords: ["디자인", "콘텐츠"],
      certificate: "컴퓨터그래픽스운용기능사",
      examWindow: "연간 회차 운영, 실기 포함",
      eligibility: "입문자 준비 가능",
      course: "포토샵/일러스트 실무",
      studyPlan: ["1주차 툴 기본", "2주차 작업물 실습", "3주차 공개문제 풀이", "4주차 실기 대비"]
    },
    {
      keywords: ["시설", "안전"],
      certificate: "전기기능사",
      examWindow: "정기 기능사 회차 일정 확인",
      eligibility: "기능사 등급은 입문자 응시 가능",
      course: "전기이론 + 안전 + 배선 실습",
      studyPlan: ["1주차 전기기초", "2주차 회로 계산", "3주차 실기 안전 훈련", "4주차 기출 문제 정리"]
    }
  ];

  const interestText = `${interestArea || ""} ${profile?.interestArea || ""}`.trim();
  const track = tracks.find((item) => item.keywords.some((keyword) => interestText.includes(keyword))) || tracks[0];
  const highestEducation = (profile?.educations || []).find((item) => Number(item.isHighest) === 1) || profile?.educations?.at(-1) || null;
  const topCertificate = profile?.certificates?.[0] || null;

  return {
    generatedAt: new Date().toISOString(),
    profileName: profile?.fullName || "선택 사용자",
    context: {
      interestArea: interestArea || profile?.interestArea || "-",
      desiredRegion: desiredRegion || profile?.desiredRegion || "-"
    },
    flow: [
      "개인 정보 요약에서 학력, 자격증, 고용보험 경력사항을 정리했습니다.",
      "공공데이터 OpenAPI 기준으로 자격증, 시험일정, 응시자격, 교육과정을 우선 연결했습니다.",
      "관심영역과 희망지역을 반영해 학습계획 중심의 추천 순서를 계산했습니다."
    ],
    cards: [
      {
        type: "certificate",
        title: `${track.certificate} 추천`,
        reason: "현재 프로필에서 가장 먼저 준비하기 좋은 자격증입니다.",
        bullets: [
          `관심영역 기준: ${interestArea || profile?.interestArea || "-"}`,
          `학력 기준: ${highestEducation ? `${highestEducation.schoolName} ${highestEducation.majorName || ""}`.trim() : "-"}`,
          `보유 자격증 기준: ${topCertificate?.certificateName || "신규 준비 가능"}`
        ]
      },
      {
        type: "exam",
        title: `${track.certificate} 시험일정`,
        reason: "학습계획 생성을 위해 먼저 확인할 일정 정보입니다.",
        bullets: [
          `예상 일정: ${track.examWindow}`,
          `희망지역 반영: ${desiredRegion || profile?.desiredRegion || "-"}`,
          "정확한 회차 정보는 관리자 데이터 수집 후 자동 연결됩니다."
        ]
      },
      {
        type: "eligibility",
        title: `${track.certificate} 응시자격`,
        reason: "학력과 경력 정보를 기준으로 응시 가능 여부를 점검합니다.",
        bullets: [
          `응시자격 요약: ${track.eligibility}`,
          highestEducation ? `${highestEducation.schoolName}${highestEducation.majorName ? ` / ${highestEducation.majorName}` : ""} 기준 검토` : "학력 정보 추가 확인 필요",
          "세부 조건은 공식 공고 기준으로 재확인 권장"
        ]
      },
      {
        type: "study",
        title: `${track.certificate} 학습계획`,
        reason: "시험 일정과 현재 상태를 바탕으로 주차별 학습 흐름을 제안합니다.",
        bullets: [
          `연계 교육과정: ${track.course}`,
          ...track.studyPlan
        ]
      }
    ]
  };
}

export async function saveRecommendationEvent(db, payload) {
  await db.prepare(`
    INSERT INTO recommendation_events (login_id, interest_area, desired_region, result_json)
    VALUES (?, ?, ?, ?)
  `).bind(
    payload.loginId,
    payload.interestArea,
    payload.desiredRegion,
    JSON.stringify(payload.result)
  ).run();
}
