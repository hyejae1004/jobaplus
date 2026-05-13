import Link from "next/link";
import { Badge } from "@/components/Badge";
import { profile, recommendations } from "@/lib/mock-data";

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function RecGroup({ title, type, items }: { title: string; type: string; items: Array<{ id: string; title: string; score: number; summary?: string; institution?: string }> }) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      <div className="tiles">
        {items.map((item) => (
          <Link className="rec-tile" href={`/apply?item=${item.id}`} key={item.id}>
            <span>{type}</span>
            <strong>{item.title}</strong>
            <em>{item.score}점</em>
            <p>{item.summary ?? item.institution}</p>
          </Link>
        ))}
      </div>
    </article>
  );
}

export default function RecommendationsPage() {
  return (
    <>
      <section className="page-head">
        <div>
          <h1>내 정보 기반 추천</h1>
          <p>외부 개인정보 연동을 우선 시도하고, 현재는 목업 개인정보 연동 완료 상태로 테스트합니다.</p>
        </div>
        <div className="badges">
          <Badge tone="warn">목업 개인정보 연동 완료</Badge>
          <Badge tone="ok">추천용 파생 프로필 구성 완료</Badge>
        </div>
      </section>

      <section className="user-grid">
        <aside className="panel form-panel">
          <h2>내 정보 입력</h2>
          <label>관심영역<input defaultValue="회계, 사무행정, 데이터관리" /></label>
          <label>취업가능일<input type="date" defaultValue="2026-06-15" /></label>
          <label>희망 지역<input defaultValue={profile.region} /></label>
          <label>희망 교육 방식<select defaultValue="혼합"><option>혼합</option><option>온라인</option><option>오프라인</option></select></label>
          <label>교육 가능 시간<input defaultValue="주 12시간" /></label>
          <button>추천 실행</button>
          <button className="ghost">목업 데이터로 테스트</button>
          <h3>추천 순서</h3>
          <ol><li>자격증 추천</li><li>취업가능 업종 추천</li><li>교육과정 추천</li></ol>
        </aside>

        <section className="stack">
          <article className="panel">
            <h2>고용정보 조회</h2>
            <div className="profile-grid">
              <Info label="보유 자격증" value={profile.certificates.join(", ")} />
              <Info label="면허증" value={profile.licenses.join(", ")} />
              <Info label="학력" value={profile.education} />
              <Info label="회사 이력" value={profile.companies.map((company) => `${company.name} ${company.role}`).join(" / ")} />
            </div>
          </article>

          <article className="panel">
            <h2>업무영역 추정</h2>
            <div className="badges">
              <Badge tone="ok">사무행정</Badge>
              <Badge tone="ok">회계지원</Badge>
              <Badge tone="warn">데이터관리</Badge>
              <Badge>고객상담</Badge>
            </div>
          </article>

          <section className="rec-groups">
            <RecGroup title="1. 자격증 추천" type="자격증" items={recommendations.certificates} />
            <RecGroup title="2. 취업가능 업종 추천" type="업종" items={recommendations.jobs} />
            <RecGroup title="3. 교육과정 추천" type="교육" items={recommendations.courses} />
          </section>
        </section>

        <aside className="panel detail">
          <h2>선택 상세</h2>
          <strong>전산회계 1급 취득과정</strong>
          <p>매칭 점수 91점. ERP 회계 자격과 매출정산 경험을 기반으로 회계지원 직무 전환 가능성이 높습니다.</p>
          <ul>
            <li>기관: 마포여성인력개발센터</li>
            <li>일정: 2026.06.10-2026.08.02</li>
            <li>수강료: 180,000원</li>
            <li>자격: 기초 회계 지식 권장</li>
          </ul>
          <Link className="button" href="/apply?type=education">교육 신청</Link>
          <Link className="button secondary" href="/apply?type=job">취업 신청</Link>
        </aside>
      </section>
    </>
  );
}

