export const systemStatus = {
  apiKeys: { saved: 5, total: 7 },
  datasets: { done: 12, total: 32 },
  sqlite: "connected",
  lastCollectedAt: "미실행"
};

export const siteKeys = [
  { siteName: "공공데이터포털", agencyName: "행정안전부", keyAlias: "dataPortal_Main", saved: true, approvalStatus: "승인", lastCall: "2026-05-05 14:12" },
  { siteName: "Q-Net", agencyName: "한국산업인력공단", keyAlias: "qnet_key_01", saved: true, approvalStatus: "승인", lastCall: "2026-05-05 14:08" },
  { siteName: "HRD-Net", agencyName: "고용노동부", keyAlias: "hrd_main", saved: true, approvalStatus: "승인", lastCall: "2026-05-05 14:05" },
  { siteName: "고용24", agencyName: "고용노동부", keyAlias: "work24_key", saved: true, approvalStatus: "승인", lastCall: "2026-05-05 14:11" },
  { siteName: "워크넷", agencyName: "한국고용정보원", keyAlias: "worknet_key", saved: false, approvalStatus: "-", lastCall: "-" },
  { siteName: "한국고용정보원", agencyName: "한국고용정보원", keyAlias: "keis_key", saved: true, approvalStatus: "승인", lastCall: "2026-05-05 13:58" }
];

export const datasetProgress = [
  { name: "자격증 기본정보", count: 1584, target: 1584, status: "완료" },
  { name: "응시자격", count: 920, target: 920, status: "완료" },
  { name: "시험일정", count: 221, target: 380, status: "수집중" },
  { name: "교육과정", count: 740, target: 1200, status: "수집중" },
  { name: "교육기관", count: 430, target: 430, status: "완료" },
  { name: "취업률/성과정보", count: 82, target: 210, status: "오류" },
  { name: "공통코드", count: 34, target: 34, status: "완료" },
  { name: "매칭 사전", count: 510, target: 700, status: "수집중" }
];

export const profile = {
  linkageState: "mock_connected",
  name: "김잡아",
  birthYear: 1989,
  region: "서울 마포구",
  education: "전문대 졸업, 경영정보 전공",
  certificates: ["컴퓨터활용능력 2급", "ERP 정보관리사 회계 2급"],
  licenses: ["2종 보통"],
  companies: [
    { name: "한빛유통", period: "2018.03-2021.11", role: "영업지원/매출정산" },
    { name: "누리서비스", period: "2022.01-2024.08", role: "고객상담/데이터관리" }
  ]
};

export const recommendations = {
  certificates: [
    { id: "cert-001", title: "전산회계 1급", score: 92, summary: "회계 보조와 사무행정 경력 확장에 적합" },
    { id: "cert-002", title: "컴퓨터활용능력 1급", score: 88, summary: "데이터 정리/사무 자동화 직무 경쟁력 강화" },
    { id: "cert-003", title: "직업상담사 2급", score: 81, summary: "고객상담 경력 기반 전환 직무 후보" }
  ],
  jobs: [
    { id: "job-001", title: "사무행정 및 회계지원", score: 90, summary: "자격증과 경력이 가장 직접적으로 연결되는 업종" },
    { id: "job-002", title: "고객 데이터 관리", score: 84, summary: "상담 이력과 데이터관리 경험을 함께 활용" }
  ],
  courses: [
    { id: "course-001", title: "전산회계 1급 취득과정", institution: "마포여성인력개발센터", schedule: "2026.06.10-2026.08.02", tuition: 180000, score: 91, requirements: "기초 회계 지식 권장" },
    { id: "course-002", title: "엑셀 데이터관리 실무", institution: "서울직업전문학교", schedule: "2026.06.03-2026.07.12", tuition: 120000, score: 87, requirements: "컴퓨터 기본 활용 가능자" },
    { id: "course-003", title: "직업상담사 2급 필기 대비", institution: "고용서비스교육원", schedule: "2026.07.01-2026.09.15", tuition: 240000, score: 82, requirements: "상담직무 관심자" }
  ]
};

export const logs = [
  { site: "HRD-Net", dataset: "훈련과정 API", keyAlias: "hrd_main", result: "성공 (200)", sqlite: "완료 740건", nextAction: "증분 수집", at: "2026-05-05 14:20" },
  { site: "워크넷", dataset: "직업정보 API", keyAlias: "-", result: "실패 (401)", sqlite: "미반영", nextAction: "인증키 등록 후 재시도", at: "2026-05-05 14:17" }
];

