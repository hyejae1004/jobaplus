import Link from "next/link";
import { Badge } from "@/components/Badge";
import { systemStatus } from "@/lib/mock-data";

function StatusCard({ label, value, state }: { label: string; value: string; state: string }) {
  return (
    <article className="panel mini">
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{state}</em>
    </article>
  );
}

export default function IntroPage() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">로컬 실행 · SQLite · 목업 연동 준비</p>
          <h1>잡아플러스</h1>
          <p>공공데이터를 준비하고, 개인 고용정보와 매칭해 자격증·취업가능 업종·교육과정을 순서대로 추천합니다.</p>
          <div className="badges">
            <Badge tone="ok">로컬 실행</Badge>
            <Badge tone="ok">SQLite 준비</Badge>
            <Badge tone="warn">공식 데이터 연결 대기</Badge>
          </div>
        </div>
      </section>

      <section className="split">
        <article className="panel role">
          <div className="role-head">
            <span className="role-icon admin-icon">⚙</span>
            <div>
              <h2>관리자</h2>
              <p>공공데이터와 시스템 기초정보를 준비합니다.</p>
            </div>
          </div>
          <ul>
            <li><span>▣</span>공공데이터 관리</li>
            <li><span>◆</span>인증키 사이트별 로컬 저장</li>
            <li><span>▤</span>데이터셋 설정</li>
            <li><span>↗</span>수집/정규화 진행률 확인</li>
          </ul>
          <Link className="button" href="/admin">관리자 시작</Link>
        </article>

        <article className="panel role">
          <div className="role-head">
            <span className="role-icon user-icon">●</span>
            <div>
              <h2>사용자</h2>
              <p>내 정보 기반으로 교육과 취업 추천을 진행합니다.</p>
            </div>
          </div>
          <ul>
            <li><span>●</span>내 정보 기반 추천</li>
            <li><span>▦</span>보유 자격증·회사 이력 확인</li>
            <li><span>▦</span>추천 타일 확인</li>
            <li><span>▰</span>교육 신청</li>
            <li><span>▣</span>취업 신청</li>
          </ul>
          <Link className="button secondary" href="/recommendations">사용자 시작</Link>
        </article>
      </section>

      <section className="status-grid">
        <StatusCard label="인증키" value={`${systemStatus.apiKeys.saved} / ${systemStatus.apiKeys.total} 사이트`} state="일부 완료" />
        <StatusCard label="데이터셋" value={`${systemStatus.datasets.done} / ${systemStatus.datasets.total} 완료`} state="일부 완료" />
        <StatusCard label="SQLite" value="jobaplus.sqlite" state="연결됨" />
        <StatusCard label="최근 수집" value={systemStatus.lastCollectedAt} state="미실행" />
      </section>

      <p className="local-note">현재 화면은 로컬 전용입니다. 인증키와 연동 데이터는 외부 배포물에 포함하지 않습니다.</p>
    </>
  );
}
