import { Badge } from "@/components/Badge";
import { Progress } from "@/components/Progress";
import { datasetProgress, logs, siteKeys, systemStatus } from "@/lib/mock-data";

export default function AdminPage() {
  const done = Math.round((datasetProgress.filter((item) => item.status === "완료").length / datasetProgress.length) * 100);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>잡아플러스 관리자</h1>
          <p>사이트별 인증키, 데이터셋 연결, 수집·정규화 상태를 관리합니다.</p>
        </div>
        <div className="badges">
          <Badge tone="ok">로컬 실행</Badge>
          <Badge tone="ok">SQLite 연결됨</Badge>
          <Badge tone="ok">인증키 {systemStatus.apiKeys.saved}개 저장</Badge>
        </div>
      </section>

      <section className="admin-grid">
        <aside className="panel side-menu">
          {["데이터셋", "사이트별 인증키", "데이터셋별 키 연결", "호출 설정", "수집 로그", "정규화 오류", "매칭 사전"].map((item) => (
            <a key={item}>{item}</a>
          ))}
        </aside>

        <section className="stack">
          <article className="panel">
            <div className="row">
              <h2>데이터 구성 진행률</h2>
              <strong>{done}%</strong>
            </div>
            <Progress value={done} />
            <div className="cards">
              {datasetProgress.map((item) => (
                <article className="tile" key={item.name}>
                  <div className="row">
                    <strong>{item.name}</strong>
                    <Badge tone={item.status === "완료" ? "ok" : item.status === "오류" ? "bad" : "warn"}>{item.status}</Badge>
                  </div>
                  <span>{item.count} / {item.target}건</span>
                  <Progress value={(item.count / item.target) * 100} />
                </article>
              ))}
            </div>
          </article>

          <article className="panel">
            <div className="row">
              <h2>최근 수집 로그</h2>
              <button>전체 새로고침</button>
            </div>
            <table>
              <thead>
                <tr><th>사이트</th><th>데이터셋</th><th>사용 키</th><th>호출 결과</th><th>SQLite</th><th>다음 조치</th><th>시각</th></tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={`${log.site}-${log.at}`}>
                    <td>{log.site}</td>
                    <td>{log.dataset}</td>
                    <td>{log.keyAlias}</td>
                    <td>{log.result}</td>
                    <td>{log.sqlite}</td>
                    <td>{log.nextAction}</td>
                    <td>{log.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </section>

        <section className="stack">
          <article className="panel">
            <div className="row">
              <h2>사이트별 인증키 저장</h2>
              <button>키 추가</button>
            </div>
            {siteKeys.map((key) => (
              <div className="key-row" key={key.siteName}>
                <div>
                  <strong>{key.siteName}</strong>
                  <span>{key.agencyName} · {key.keyAlias}</span>
                </div>
                <Badge tone={key.saved ? "ok" : "bad"}>{key.saved ? "저장됨" : "미등록"}</Badge>
                <small>{key.lastCall}</small>
              </div>
            ))}
          </article>

          <article className="panel">
            <h2>데이터셋별 키 연결</h2>
            <div className="mapping">시험일정 API <strong>Q-Net / qnet_key_01</strong> <Badge tone="ok">연결됨</Badge></div>
            <div className="mapping">훈련과정 API <strong>HRD-Net / hrd_main</strong> <Badge tone="ok">연결됨</Badge></div>
            <div className="mapping">고용정보 API <strong>고용24 / work24_key</strong> <Badge tone="ok">연결됨</Badge></div>
          </article>

          <article className="panel danger-zone">
            <h2>데이터 초기화</h2>
            <p>API 캐시, 정규화 데이터, 추천 캐시, 목업 개인정보를 초기화하고 다시 수집할 수 있습니다.</p>
            <div className="badges">
              <button>초기화</button>
              <button>초기화 후 재수집</button>
            </div>
            <small>인증키는 기본 초기화 대상에서 제외됩니다.</small>
          </article>
        </section>
      </section>
    </>
  );
}

