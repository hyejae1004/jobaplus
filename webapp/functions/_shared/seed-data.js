export const datasetSeeds = [
  {
    rank: 1,
    datasetId: "15003024",
    title: "한국산업인력공단_국가자격 종목 목록 정보",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15003024/openapi.do",
    category: "자격증"
  },
  {
    rank: 2,
    datasetId: "15003029",
    title: "한국산업인력공단_국가기술자격 종목별 시험정보",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15003029/openapi.do",
    category: "시험정보"
  },
  {
    rank: 3,
    datasetId: "15003027",
    title: "한국산업인력공단_국가전문자격 시험 시행일정 정보",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15003027/openapi.do",
    category: "시험일정"
  },
  {
    rank: 4,
    datasetId: "15074408",
    title: "한국산업인력공단_국가자격 시험일정 조회 서비스",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15074408/openapi.do",
    category: "시험일정"
  },
  {
    rank: 5,
    datasetId: "3072161",
    title: "한국산업인력공단_국가직무능력표준 정보",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/3072161/openapi.do",
    category: "NCS"
  },
  {
    rank: 6,
    datasetId: "15029006",
    title: "한국산업인력공단_국가기술자격 대학별 학과 데이터",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15029006/openapi.do",
    category: "응시자격"
  },
  {
    rank: 7,
    datasetId: "15037519",
    title: "한국산업인력공단_국가자격 등급별 응시자격 항목 정보",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15037519/openapi.do",
    category: "응시자격"
  },
  {
    rank: 8,
    datasetId: "15037522",
    title: "한국산업인력공단_국가자격 응시자격 관련 현황 데이터",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15037522/openapi.do",
    category: "응시자격"
  },
  {
    rank: 9,
    datasetId: "15086418",
    title: "한국산업인력공단_NCS 교육과정",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15086418/openapi.do",
    category: "교육과정"
  },
  {
    rank: 10,
    datasetId: "15069613",
    title: "한국산업인력공단_NCS 고교직업교육과정 정보 서비스",
    agencyName: "한국산업인력공단",
    link: "https://www.data.go.kr/data/15069613/openapi.do",
    category: "교육과정"
  }
];

export const interestAreaSeeds = [
  { code: "acct_admin", label: "회계·사무행정", usageCount: 42 },
  { code: "it_support", label: "IT 지원·전산운영", usageCount: 28 },
  { code: "design_media", label: "디자인·콘텐츠", usageCount: 15 },
  { code: "facility_safe", label: "시설관리·안전", usageCount: 13 },
  { code: "public_service", label: "공공행정·민원지원", usageCount: 22 }
];

export const regionSeeds = [
  { sido: "서울특별시", sigungu: "마포구", regionLabel: "서울특별시 마포구" },
  { sido: "서울특별시", sigungu: "강남구", regionLabel: "서울특별시 강남구" },
  { sido: "경기도", sigungu: "성남시", regionLabel: "경기도 성남시" },
  { sido: "경기도", sigungu: "수원시", regionLabel: "경기도 수원시" },
  { sido: "부산광역시", sigungu: "해운대구", regionLabel: "부산광역시 해운대구" },
  { sido: "대전광역시", sigungu: "유성구", regionLabel: "대전광역시 유성구" }
];

export const profileSeeds = [
  {
    loginId: "joba01",
    fullName: "김서연",
    gender: "여",
    birthYear: 1992,
    address: "서울특별시 마포구 월드컵북로 112",
    phone: "02-3144-2450",
    mobile: "010-3345-9812",
    email: "seoyeon.kim@jobaplus.local",
    desiredRegion: "서울특별시 마포구",
    interestArea: "회계·사무행정",
    educations: [
      { schoolLevel: "고등학교", schoolName: "서울여자상업고등학교", admissionDate: "2008-03-02", graduationDate: "2011-02-10", majorName: "", minorName: "", gradeText: "졸업", isHighest: 0, sortOrder: 1 },
      { schoolLevel: "대학교", schoolName: "숙명여자대학교", admissionDate: "2011-03-02", graduationDate: "2015-02-20", majorName: "경영학과", minorName: "경제학", gradeText: "4.12 / 4.5", isHighest: 1, sortOrder: 2 }
    ],
    certificates: [
      { certificateName: "전산회계 1급", acquiredDate: "2020-08-14", certificateNumber: "A1-2020-884211", issuerName: "한국세무사회" },
      { certificateName: "컴퓨터활용능력 1급", acquiredDate: "2019-11-22", certificateNumber: "C1-2019-182144", issuerName: "대한상공회의소" }
    ],
    employmentHistory: [
      { companyName: "세림유통", employmentStart: "2018-03-01", employmentEnd: "2021-11-30", insuranceAcquiredDate: "2018-03-05", insuranceLostDate: "2021-12-01", employmentStatus: "퇴사", positionTitle: "사원", jobType: "영업지원", wageText: "월 245만원", mainDuties: "매출 정산, 거래처 전표 관리, 문서 정리", notes: "회계 보조 및 사무 행정 경험" },
      { companyName: "프리서비스", employmentStart: "2022-01-03", employmentEnd: null, insuranceAcquiredDate: "2022-01-03", insuranceLostDate: null, employmentStatus: "재직중", positionTitle: "주임", jobType: "고객상담", wageText: "월 290만원", mainDuties: "고객 문의 응대, 데이터 정리, CRM 운영 보조", notes: "상담과 행정 데이터 처리 경험" }
    ]
  },
  {
    loginId: "joba02",
    fullName: "이준호",
    gender: "남",
    birthYear: 1988,
    address: "경기도 성남시 분당구 판교역로 18",
    phone: "031-705-1182",
    mobile: "010-4421-2731",
    email: "junho.lee@jobaplus.local",
    desiredRegion: "경기도 성남시",
    interestArea: "IT 지원·전산운영",
    educations: [
      { schoolLevel: "대학교", schoolName: "한국공학대학교", admissionDate: "2007-03-02", graduationDate: "2011-02-18", majorName: "컴퓨터공학과", minorName: "정보보호학", gradeText: "3.84 / 4.5", isHighest: 0, sortOrder: 1 },
      { schoolLevel: "대학원", schoolName: "아주대학교 대학원", admissionDate: "2016-03-02", graduationDate: "2018-02-23", majorName: "정보통신공학", minorName: "데이터분석", gradeText: "4.18 / 4.5", isHighest: 1, sortOrder: 2 }
    ],
    certificates: [
      { certificateName: "정보처리기사", acquiredDate: "2014-06-20", certificateNumber: "IT-2014-441901", issuerName: "한국산업인력공단" },
      { certificateName: "네트워크관리사 2급", acquiredDate: "2017-04-28", certificateNumber: "NW-2017-108334", issuerName: "한국정보통신자격협회" }
    ],
    employmentHistory: [
      { companyName: "테크브릿지", employmentStart: "2012-01-09", employmentEnd: "2018-09-30", insuranceAcquiredDate: "2012-01-09", insuranceLostDate: "2018-10-01", employmentStatus: "퇴사", positionTitle: "대리", jobType: "전산운영", wageText: "연 4200만원", mainDuties: "서버 운영, 계정 관리, 장애 대응", notes: "인프라 및 운영 경험" },
      { companyName: "넥스트시스템", employmentStart: "2018-10-15", employmentEnd: null, insuranceAcquiredDate: "2018-10-15", insuranceLostDate: null, employmentStatus: "재직중", positionTitle: "과장", jobType: "IT 지원", wageText: "연 5200만원", mainDuties: "사내 IT 지원, 보안 점검, 업무 자동화", notes: "보안과 데이터 자동화 경험" }
    ]
  }
];
