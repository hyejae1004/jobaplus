import { Badge } from "@/components/Badge";
import type { ReactNode } from "react";

function ResumeBlock({ title, value, action }: { title: string; value: ReactNode; action: string }) {
  return (
    <article className="resume-block">
      <div>
        <span className="muted">{title}</span>
        <p>{value}</p>
      </div>
      <button>{action}</button>
    </article>
  );
}

export default function ApplyPage() {
  return (
    <>
      <section className="page-head">
        <div>
          <h1>교육과정 신청 및 취업 신청 지원</h1>
          <p>실제 외부 제출 대신 신청 가능 상태를 목업으로 보여주고, 신청 준비와 서류 갱신을 지원합니다.</p>
        </div>
        <div className="badges">
          <Badge tone="warn">목업 신청 가능</Badge>
          <Badge tone="bad">서류 갱신 필요</Badge>
        </div>
      </section>

      <section className="apply-grid">
        <aside className="panel">
          <h2>선택 항목 요약</h2>
          <strong>전산회계 1급 취득과정</strong>
          <p>마포여성인력개발센터 · 2026.06.10-2026.08.02 · 180,000원</p>
          <ul className="checklist">
            <li>개인정보 동의 완료</li>
            <li>자격요건 확인 필요</li>
            <li>제출 서류 갱신 필요</li>
          </ul>
          <button>서류 갱신</button>
        </aside>

        <section className="panel resume">
          <div className="tabs">
            <button>교육과정 신청</button>
            <button className="active">취업 신청</button>
          </div>
          <h2>이력서 초안</h2>
          <ResumeBlock title="기본 정보" value="김잡아 · 1989년생 · 서울 마포구" action="수정" />
          <ResumeBlock title="보유 자격증" value="컴퓨터활용능력 2급, ERP 정보관리사 회계 2급" action="다시 생성" />
          <ResumeBlock
            title="경력기술서"
            value={<>한빛유통에서 월별 매출정산 자료를 검토하고 거래처별 누락 데이터를 정리했습니다.<br />누리서비스에서 고객 문의 이력을 분류하고 반복 이슈를 데이터로 정리했습니다.</>}
            action="AI 문장 제안"
          />
          <ResumeBlock
            title="자기소개서"
            value="저는 현장의 데이터를 꼼꼼하게 정리하고 문제를 끝까지 확인하는 방식으로 업무 신뢰를 쌓아왔습니다."
            action="AI 문장 제안"
          />
        </section>

        <aside className="panel chatbot">
          <h2>자기소개서 챗봇</h2>
          <div className="chat">
            <p><strong>AI</strong> 성장 과정에서 꾸준함을 보여준 경험이 있나요?</p>
            <p><strong>나</strong> 고객 문의를 매일 정리하며 반복 문제를 찾았습니다.</p>
            <p><strong>AI</strong> 이 경험을 사무행정 직무의 강점 문단으로 확장할 수 있습니다.</p>
          </div>
          <textarea defaultValue="정확한 데이터 정리로 팀의 반복 문의 대응 시간을 줄였습니다." />
          <button>문단 생성</button>
        </aside>
      </section>

      <div className="actionbar">
        <span>자동 저장됨</span>
        <button>수정</button>
        <button>미리보기</button>
        <button>저장</button>
        <button>제출 준비</button>
      </div>
    </>
  );
}
