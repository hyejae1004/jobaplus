import { buildRecommendationResult, ensureDatabase, getAdminState, getRecommendationState, saveDatasetKey, saveRecommendationEvent } from "./_shared/db.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function screenTag(id, label) {
  return `<span class="screen-tag">화면 ${escapeHtml(id)}${label ? ` · ${escapeHtml(label)}` : ""}</span>`;
}

function pageShell({ title, active, body, stateScript = "" }) {
  const nav = [
    ["/", "인트로"],
    ["/admin", "관리자"],
    ["/recommendations", "사용자추천"]
  ].map(([href, label]) => `<a class="${active === href ? "active" : ""}" href="${href}">${label}</a>`).join("");

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#0f2747" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="JobA!+" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
  <title>${escapeHtml(title)} - JobA!+</title>
  <style>${baseCss}</style>
</head>
<body>
  <header class="topbar">
    <div class="brand-wrap">
      <span class="brand-mark">J+</span>
      <div>
        <strong>JobA!+</strong>
        <span>자격증 · 시험일정 · 응시자격 · 학습계획</span>
      </div>
    </div>
    <nav>${nav}</nav>
  </header>
  <main>${body}</main>
  <div id="modal-root" class="modal-root"></div>
  <script>window.__PAGE_STATE__=${stateScript};</script>
  <script>${clientJs}</script>
</body>
</html>`;
}

function introPage() {
  return pageShell({
    title: "인트로",
    active: "/",
    stateScript: JSON.stringify({ page: "intro" }),
    body: `
      <section class="page-head hero">
        <div>
          ${screenTag("01", "인트로")}
          <h1>공공데이터 기반 자격증 학습 흐름</h1>
          <p>잡아플러스는 공공데이터를 활용해 자격증, 시험일정, 응시자격, 교육과정, 학습계획을 하나의 흐름으로 연결하는 설치형 웹앱입니다.</p>
          <div class="button-row">
            <a class="button" href="/admin">관리자 시작</a>
            <a class="button secondary" href="/recommendations">사용자 시작</a>
          </div>
        </div>
      </section>
      <section class="split">
        <article class="panel role-card">
          <div>${screenTag("01-01", "관리자 역할")}</div>
          <h2>관리자</h2>
          <p>공공데이터 OpenAPI별 인증키, 테스트 URL, 호출 파라미터를 관리하고 수집 준비 상태를 점검합니다.</p>
          <ul>
            <li>공공데이터 OpenAPI별 인증키 관리</li>
            <li>테스트 URL / 요청 파라미터 관리</li>
            <li>D1 기반 공개 환경 운영 준비</li>
          </ul>
        </article>
        <article class="panel role-card">
          <div>${screenTag("01-02", "사용자 역할")}</div>
          <h2>사용자</h2>
          <p>로그인 ID 기준 프로필을 확인하고, 준비해야 할 자격증과 시험일정, 응시자격, 학습계획을 한 번에 확인합니다.</p>
          <ul>
            <li>개인정보 요약 확인</li>
            <li>자격증 추천 실행</li>
            <li>시험일정 / 응시자격 / 학습계획 확인</li>
          </ul>
        </article>
      </section>
    `
  });
}

function adminPage(state) {
  return pageShell({
    title: "관리자",
    active: "/admin",
    stateScript: JSON.stringify({ page: "admin", admin: state }),
    body: `
      <section class="page-head panel slim">
        <div>
          ${screenTag("02", "관리자")}
          <h1>공공데이터 OpenAPI별 인증키 관리</h1>
          <p>D1 기반 공개 배포 환경에서 사용할 OpenAPI 설정을 관리합니다.</p>
        </div>
        <div class="summary-inline">
          <div class="mini-stat"><span>관리 대상</span><strong>${state.summary.datasetTotal}</strong></div>
          <div class="mini-stat"><span>키 저장</span><strong>${state.summary.keySavedCount}</strong></div>
        </div>
      </section>
      <section class="panel">
        ${screenTag("02-01", "데이터셋 구성")}
        <div class="row section-head">
          <div>
            <h2>공공데이터 OpenAPI 목록</h2>
            <p class="muted">교육·자격증·시험일정 중심의 우선 데이터셋을 D1 기준으로 관리합니다.</p>
          </div>
          <button data-action="refresh-admin">새로고침</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>순위</th>
                <th>기관</th>
                <th>OpenAPI</th>
                <th>분류</th>
                <th>키 별칭</th>
                <th>상태</th>
                <th>테스트 URL</th>
                <th>작업</th>
              </tr>
            </thead>
            <tbody>
              ${state.datasets.map((item) => `
                <tr>
                  <td>${item.rankNo}</td>
                  <td>${escapeHtml(item.agencyName)}</td>
                  <td>
                    <strong>${escapeHtml(item.title)}</strong>
                    <div><a class="text-link" target="_blank" rel="noreferrer" href="${escapeHtml(item.link)}">공공데이터 페이지 열기</a></div>
                  </td>
                  <td><span class="chip">${escapeHtml(item.category)}</span></td>
                  <td>${escapeHtml(item.keyAlias || "-")}</td>
                  <td><span class="chip ${item.keyValue ? "ok" : "warn"}">${item.keyValue ? "저장됨" : "미저장"}</span></td>
                  <td class="break-all">${escapeHtml(item.testUrl || "-")}</td>
                  <td><button class="secondary compact" data-action="edit-key" data-dataset-id="${escapeHtml(item.datasetId)}">설정</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `
  });
}

function profileSummaryMarkup(profile) {
  if (!profile) {
    return `<section class="summary-card"><p class="muted">로그인 ID를 선택하면 개인정보 요약을 불러옵니다.</p></section>`;
  }
  return `
    <div class="stack">
      <details class="fold-panel" open>
        <summary><span>인적 사항</span><span class="chip info">기본</span></summary>
        <div class="summary-grid">
          <article class="info-card"><span>성명</span><strong>${escapeHtml(profile.fullName)}</strong></article>
          <article class="info-card"><span>성별</span><strong>${escapeHtml(profile.gender || "-")}</strong></article>
          <article class="info-card"><span>출생년도</span><strong>${escapeHtml(profile.birthYear || "-")}</strong></article>
          <article class="info-card"><span>연락처</span><strong>${escapeHtml(profile.phone || "-")} / ${escapeHtml(profile.mobile || "-")}</strong></article>
          <article class="info-card span-two"><span>주소</span><strong>${escapeHtml(profile.address || "-")}</strong></article>
          <article class="info-card span-two"><span>이메일</span><strong>${escapeHtml(profile.email || "-")}</strong></article>
        </div>
      </details>
      <details class="fold-panel" open>
        <summary><span>학력 정보</span><span class="chip">${profile.educations.length}건</span></summary>
        <div class="stack">
          ${profile.educations.map((item) => `
            <section class="summary-card">
              <div class="row"><strong>${escapeHtml(item.schoolLevel)}</strong><span class="chip ${Number(item.isHighest) ? "ok" : ""}">${Number(item.isHighest) ? "최종학력" : "이력"}</span></div>
              <div class="summary-grid">
                <article class="info-card"><span>학교명</span><strong>${escapeHtml(item.schoolName)}</strong></article>
                <article class="info-card"><span>입학 / 졸업</span><strong>${escapeHtml(item.admissionDate || "-")} / ${escapeHtml(item.graduationDate || "-")}</strong></article>
                <article class="info-card"><span>학과 / 부전공</span><strong>${escapeHtml(item.majorName || "-")} / ${escapeHtml(item.minorName || "-")}</strong></article>
                <article class="info-card"><span>학점 / 상태</span><strong>${escapeHtml(item.gradeText || "-")}</strong></article>
              </div>
            </section>
          `).join("")}
        </div>
      </details>
      <details class="fold-panel" open>
        <summary><span>자격증 정보</span><span class="chip">${profile.certificates.length}건</span></summary>
        <div class="stack">
          ${profile.certificates.map((item) => `
            <section class="summary-card">
              <div class="row"><strong>${escapeHtml(item.certificateName)}</strong><span class="chip ok">${escapeHtml(item.issuerName || "-")}</span></div>
              <div class="summary-grid">
                <article class="info-card"><span>취득일</span><strong>${escapeHtml(item.acquiredDate || "-")}</strong></article>
                <article class="info-card"><span>자격번호</span><strong>${escapeHtml(item.certificateNumber || "-")}</strong></article>
              </div>
            </section>
          `).join("")}
        </div>
      </details>
      <details class="fold-panel" open>
        <summary><span>경력 사항</span><span class="chip">${profile.employmentHistory.length}건</span></summary>
        <div class="stack">
          ${profile.employmentHistory.map((item) => `
            <section class="summary-card">
              <div class="row"><strong>${escapeHtml(item.companyName)}</strong><span class="chip ${item.employmentStatus === "재직중" ? "ok" : ""}">${escapeHtml(item.employmentStatus || "-")}</span></div>
              <div class="summary-grid">
                <article class="info-card"><span>근무기간</span><strong>${escapeHtml(item.employmentStart || "-")} ~ ${escapeHtml(item.employmentEnd || "현재")}</strong></article>
                <article class="info-card"><span>직급 / 직종</span><strong>${escapeHtml(item.positionTitle || "-")} / ${escapeHtml(item.jobType || "-")}</strong></article>
                <article class="info-card"><span>취득 / 상실</span><strong>${escapeHtml(item.insuranceAcquiredDate || "-")} / ${escapeHtml(item.insuranceLostDate || "-")}</strong></article>
                <article class="info-card"><span>임금</span><strong>${escapeHtml(item.wageText || "-")}</strong></article>
                <article class="info-card span-two"><span>주요 직무</span><strong>${escapeHtml(item.mainDuties || "-")}</strong></article>
                <article class="info-card span-two"><span>기타 사항</span><strong>${escapeHtml(item.notes || "-")}</strong></article>
              </div>
            </section>
          `).join("")}
        </div>
      </details>
    </div>
  `;
}

function recommendationsPage(state) {
  const firstProfile = state.profiles[0] || null;
  return pageShell({
    title: "사용자추천",
    active: "/recommendations",
    stateScript: JSON.stringify({ page: "recommendations", recommendations: state }),
    body: `
      <section class="page-head panel slim">
        <div>
          ${screenTag("03", "사용자추천")}
          <h1>자격증 추천과 학습계획</h1>
          <p>로그인 ID 기준 프로필을 불러와 자격증, 시험일정, 응시자격, 학습계획 순서로 추천합니다.</p>
        </div>
      </section>
      <section class="user-grid">
        <aside class="panel form-panel">
          ${screenTag("03-01", "입력")}
          <h2>입력</h2>
          <label>나의 로그인 ID
            <input id="login-id-input" list="login-id-list" value="${escapeHtml(firstProfile?.loginId || "")}" />
            <datalist id="login-id-list">${state.loginIds.map((item) => `<option value="${escapeHtml(item)}"></option>`).join("")}</datalist>
          </label>
          <label>관심 영역
            <select id="interest-area-select">
              ${state.interestAreas.map((item) => `<option value="${escapeHtml(item.label)}" ${item.label === firstProfile?.interestArea ? "selected" : ""}>${escapeHtml(item.label)} (${item.usageCount})</option>`).join("")}
            </select>
          </label>
          <label>희망지역
            <select id="desired-region-select">
              ${state.regions.map((item) => `<option value="${escapeHtml(item.regionLabel)}" ${item.regionLabel === firstProfile?.desiredRegion ? "selected" : ""}>${escapeHtml(item.regionLabel)}</option>`).join("")}
            </select>
          </label>
          <button class="ghost" data-action="mock-profile">목업 데이터로 테스트</button>
        </aside>
        <section class="stack">
          <article class="panel">
            <div class="row">
              <div>
                ${screenTag("03-02", "개인 정보 요약")}
                <h2>개인 정보 요약</h2>
                <p class="muted">프로필과 학력, 자격증, 경력을 기반으로 추천 근거를 만듭니다.</p>
              </div>
              <div class="button-row">
                <span class="chip warn">외부 연동/목업 겸용</span>
                <button data-action="recommend">추천 실행</button>
              </div>
            </div>
            <div id="profile-summary-root">${profileSummaryMarkup(firstProfile)}</div>
          </article>
          <article class="panel">
            ${screenTag("03-03", "추천 결과")}
            <div class="row">
              <div>
                <h2>추천 결과</h2>
                <p id="recommendation-context" class="muted">${escapeHtml(firstProfile ? `${firstProfile.fullName} / ${firstProfile.interestArea} / ${firstProfile.desiredRegion} 기준 추천 대기 중` : "추천 실행 전")}</p>
              </div>
              <span class="chip ok">자격증 / 시험일정 / 응시자격 / 학습계획</span>
            </div>
            <div id="recommendation-summary-root">
              <section class="summary-card">
                <div class="row"><strong>추천 실행 전 상태</strong><span class="chip warn">대기</span></div>
                <p class="muted">추천 실행 버튼을 누르면 AI 분석 팝업에서 자격증 추천과 시험일정, 응시자격, 학습계획을 생성합니다.</p>
              </section>
            </div>
          </article>
        </section>
      </section>
    `
  });
}

function recommendationModalMarkup(result) {
  const flow = result.flow.map((item, index) => `<div class="flow-line"><div class="flow-step">${index + 1}</div><div class="summary-card">${escapeHtml(item)}</div></div>`).join("");
  const cards = result.cards.map((card, index) => `
    <section class="result-card">
      <div class="row"><h3>${index + 1}. ${escapeHtml(card.title)}</h3><span class="chip ok">${escapeHtml(card.type)}</span></div>
      <p class="muted">${escapeHtml(card.reason)}</p>
      <div class="meta">${card.bullets.map((bullet) => `<span class="chip">${escapeHtml(bullet)}</span>`).join("")}</div>
    </section>
  `).join("");
  return `
    <div><span class="screen-tag">화면 03-03 · 추천 결과 팝업</span></div>
    <div class="row"><h3>추천 결과</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>
    <section class="summary-card">
      <div class="row"><strong>추천 과정 흐름</strong><span class="chip ok">근거 표시</span></div>
      <div class="stack">${flow}</div>
    </section>
    <div class="stack">${cards}</div>
  `;
}

const clientJs = `
function escapeClientHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toast(message) {
  let box = document.querySelector('.toast');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toast';
    document.body.appendChild(box);
  }
  box.textContent = message;
  box.classList.add('show');
  setTimeout(() => box.classList.remove('show'), 2200);
}

function openModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = '<div class="modal"><div class="modal-card">' + html + '</div></div>';
  root.style.pointerEvents = 'auto';
}

function closeModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = '';
  root.style.pointerEvents = 'none';
}

function state() {
  return window.__PAGE_STATE__ || {};
}

function recommendationState() {
  return state().recommendations || { profiles: [], interestAreas: [], regions: [], loginIds: [] };
}

function findProfile(loginId) {
  return recommendationState().profiles.find((item) => item.loginId === loginId) || null;
}

function profileSummaryMarkup(profile) {
  if (!profile) {
    return '<section class="summary-card"><p class="muted">로그인 ID를 선택하면 개인정보 요약을 불러옵니다.</p></section>';
  }
  const educations = (profile.educations || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.schoolLevel) + '</strong><span class="chip ' + (Number(item.isHighest) ? 'ok' : '') + '">' + (Number(item.isHighest) ? '최종학력' : '이력') + '</span></div>' +
      '<div class="summary-grid">' +
        '<article class="info-card"><span>학교명</span><strong>' + escapeClientHtml(item.schoolName) + '</strong></article>' +
        '<article class="info-card"><span>입학 / 졸업</span><strong>' + escapeClientHtml(item.admissionDate || '-') + ' / ' + escapeClientHtml(item.graduationDate || '-') + '</strong></article>' +
        '<article class="info-card"><span>학과 / 부전공</span><strong>' + escapeClientHtml(item.majorName || '-') + ' / ' + escapeClientHtml(item.minorName || '-') + '</strong></article>' +
        '<article class="info-card"><span>학점 / 상태</span><strong>' + escapeClientHtml(item.gradeText || '-') + '</strong></article>' +
      '</div>' +
    '</section>'
  ).join('');
  const certificates = (profile.certificates || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.certificateName) + '</strong><span class="chip ok">' + escapeClientHtml(item.issuerName || '-') + '</span></div>' +
      '<div class="summary-grid">' +
        '<article class="info-card"><span>취득일</span><strong>' + escapeClientHtml(item.acquiredDate || '-') + '</strong></article>' +
        '<article class="info-card"><span>자격번호</span><strong>' + escapeClientHtml(item.certificateNumber || '-') + '</strong></article>' +
      '</div>' +
    '</section>'
  ).join('');
  const histories = (profile.employmentHistory || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.companyName) + '</strong><span class="chip ' + (item.employmentStatus === '재직중' ? 'ok' : '') + '">' + escapeClientHtml(item.employmentStatus || '-') + '</span></div>' +
      '<div class="summary-grid">' +
        '<article class="info-card"><span>근무기간</span><strong>' + escapeClientHtml(item.employmentStart || '-') + ' ~ ' + escapeClientHtml(item.employmentEnd || '현재') + '</strong></article>' +
        '<article class="info-card"><span>직급 / 직종</span><strong>' + escapeClientHtml(item.positionTitle || '-') + ' / ' + escapeClientHtml(item.jobType || '-') + '</strong></article>' +
        '<article class="info-card"><span>취득 / 상실</span><strong>' + escapeClientHtml(item.insuranceAcquiredDate || '-') + ' / ' + escapeClientHtml(item.insuranceLostDate || '-') + '</strong></article>' +
        '<article class="info-card"><span>임금</span><strong>' + escapeClientHtml(item.wageText || '-') + '</strong></article>' +
        '<article class="info-card span-two"><span>주요 직무</span><strong>' + escapeClientHtml(item.mainDuties || '-') + '</strong></article>' +
      '</div>' +
    '</section>'
  ).join('');
  return '' +
    '<div class="stack">' +
      '<details class="fold-panel" open><summary><span>인적 사항</span><span class="chip info">기본</span></summary><div class="summary-grid">' +
      '<article class="info-card"><span>성명</span><strong>' + escapeClientHtml(profile.fullName) + '</strong></article>' +
      '<article class="info-card"><span>성별</span><strong>' + escapeClientHtml(profile.gender || '-') + '</strong></article>' +
      '<article class="info-card"><span>출생년도</span><strong>' + escapeClientHtml(profile.birthYear || '-') + '</strong></article>' +
      '<article class="info-card"><span>연락처</span><strong>' + escapeClientHtml(profile.phone || '-') + ' / ' + escapeClientHtml(profile.mobile || '-') + '</strong></article>' +
      '<article class="info-card span-two"><span>주소</span><strong>' + escapeClientHtml(profile.address || '-') + '</strong></article>' +
      '<article class="info-card span-two"><span>이메일</span><strong>' + escapeClientHtml(profile.email || '-') + '</strong></article>' +
      '</div></details>' +
      '<details class="fold-panel" open><summary><span>학력 정보</span><span class="chip">' + ((profile.educations || []).length) + '건</span></summary><div class="stack">' + educations + '</div></details>' +
      '<details class="fold-panel" open><summary><span>자격증 정보</span><span class="chip">' + ((profile.certificates || []).length) + '건</span></summary><div class="stack">' + certificates + '</div></details>' +
      '<details class="fold-panel" open><summary><span>경력 사항</span><span class="chip">' + ((profile.employmentHistory || []).length) + '건</span></summary><div class="stack">' + histories + '</div></details>' +
    '</div>';
}

function syncProfileSummary() {
  const input = document.getElementById('login-id-input');
  const root = document.getElementById('profile-summary-root');
  if (!input || !root) return null;
  const profile = findProfile(input.value.trim());
  root.innerHTML = profileSummaryMarkup(profile);
  return profile;
}

function recommendationSummaryMarkup(result) {
  const flow = (result.flow || []).map((item, index) =>
    '<div class="flow-line"><div class="flow-step">' + (index + 1) + '</div><div class="summary-card">' + escapeClientHtml(item) + '</div></div>'
  ).join('');
  const cards = (result.cards || []).map((card, index) =>
    '<section class="result-card">' +
      '<div class="row"><h3>' + (index + 1) + '. ' + escapeClientHtml(card.title) + '</h3><span class="chip ok">' + escapeClientHtml(card.type) + '</span></div>' +
      '<p class="muted">' + escapeClientHtml(card.reason) + '</p>' +
      '<div class="meta">' + (card.bullets || []).map((bullet) => '<span class="chip">' + escapeClientHtml(bullet) + '</span>').join('') + '</div>' +
    '</section>'
  ).join('');
  return '<section class="summary-card"><div class="row"><strong>추천 과정 흐름</strong><span class="chip ok">근거 표시</span></div><div class="stack">' + flow + '</div></section><div class="stack">' + cards + '</div>';
}

async function refreshAdmin() {
  const response = await fetch('/api/admin/status');
  const data = await response.json();
  window.location.reload();
  return data;
}

function openAdminEdit(datasetId) {
  const admin = state().admin;
  const item = (admin?.datasets || []).find((row) => row.datasetId === datasetId);
  if (!item) return;
  openModal(
    '<div><span class="screen-tag">화면 02-01 · 데이터셋 구성 팝업</span></div>' +
    '<div class="row"><h3>공공데이터 OpenAPI 인증키 설정</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
    '<form id="key-form" class="stack">' +
      '<input type="hidden" name="datasetId" value="' + escapeClientHtml(item.datasetId) + '" />' +
      '<label>OpenAPI 제목<input name="siteName" value="' + escapeClientHtml(item.title) + '" disabled /></label>' +
      '<label>키 별칭<input name="keyAlias" value="' + escapeClientHtml(item.keyAlias || (item.datasetId + '_key')) + '" /></label>' +
      '<label>인증키 값<input name="keyValue" value="' + escapeClientHtml(item.keyValue || '') + '" /></label>' +
      '<label>상태<input name="approvalStatus" value="' + escapeClientHtml(item.approvalStatus || '저장') + '" /></label>' +
      '<label>인증 파라미터명<input name="authParamName" value="' + escapeClientHtml(item.authParamName || 'serviceKey') + '" /></label>' +
      '<label>테스트 URL<input name="testUrl" value="' + escapeClientHtml(item.testUrl || item.link || '') + '" /></label>' +
      '<label>테스트 파라미터 JSON<textarea name="testParamsJson">' + escapeClientHtml(item.testParamsJson || '{}') + '</textarea></label>' +
      '<label>메모<textarea name="notes">' + escapeClientHtml(item.notes || '') + '</textarea></label>' +
      '<div class="footer"><button type="button" class="ghost" data-action="modal-close">닫기</button><button type="submit">저장</button></div>' +
    '</form>'
  );
}

async function saveKeyForm(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  const response = await fetch('/api/admin/key', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (result.ok) {
    toast('D1에 인증키 설정을 저장했습니다.');
    closeModal();
    setTimeout(() => window.location.reload(), 250);
  }
}

async function runRecommendation() {
  const profile = syncProfileSummary();
  const loginId = document.getElementById('login-id-input')?.value || '';
  const interestArea = document.getElementById('interest-area-select')?.value || '';
  const desiredRegion = document.getElementById('desired-region-select')?.value || '';
  openModal(
    '<div><span class="screen-tag">화면 03-03 · 추천 결과 팝업</span></div>' +
    '<div class="row"><h3>추천 실행</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
    '<div class="spinner-wrap"><div class="spinner"></div><strong>추천 실행을 위한 AI 분석을 진행 중입니다.</strong><p class="muted">자격증, 시험일정, 응시자격, 학습계획 흐름을 계산하고 있습니다.</p></div>'
  );
  const response = await fetch('/api/recommend', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ loginId, interestArea, desiredRegion })
  });
  const result = await response.json();
  openModal(result.modalHtml);
  const summaryRoot = document.getElementById('recommendation-summary-root');
  if (summaryRoot) summaryRoot.innerHTML = recommendationSummaryMarkup(result.result);
  const context = document.getElementById('recommendation-context');
  if (context) context.textContent = (profile ? profile.fullName : '선택 사용자') + ' / ' + interestArea + ' / ' + desiredRegion + ' 기준 추천 결과를 생성했습니다.';
  toast('추천을 실행했습니다. 자격증, 시험일정, 응시자격, 학습계획 순서로 갱신했습니다.');
}

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'modal-close') return closeModal();
  if (action === 'refresh-admin') return refreshAdmin();
  if (action === 'edit-key') return openAdminEdit(target.dataset.datasetId);
  if (action === 'recommend') return runRecommendation();
  if (action === 'mock-profile') {
    const ids = recommendationState().loginIds || [];
    const input = document.getElementById('login-id-input');
    if (input && ids.length) input.value = ids[0];
    syncProfileSummary();
    return toast('목업 프로필을 불러왔습니다.');
  }
});

document.addEventListener('submit', async (event) => {
  if (event.target.id === 'key-form') {
    event.preventDefault();
    return saveKeyForm(event.target);
  }
});

document.addEventListener('change', (event) => {
  if (event.target?.id === 'login-id-input') syncProfileSummary();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
`;

const baseCss = `
*{box-sizing:border-box}body{margin:0;font-family:Arial,'Malgun Gothic',sans-serif;background:#f5f6f8;color:#17202a}a{color:inherit;text-decoration:none}button,.button{border:0;background:#0f2747;color:#fff;border-radius:8px;padding:10px 14px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.secondary{background:#0f766e}.ghost{background:#eef2f7;color:#17202a}.compact{padding:7px 10px;font-size:12px}.topbar{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid #d9e0e7;padding:14px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px}.brand-wrap{display:flex;align-items:center;gap:12px}.brand-mark{display:inline-flex;width:40px;height:40px;align-items:center;justify-content:center;background:#0f2747;color:#fff;border-radius:10px;font-weight:800}.topbar strong{display:block;font-size:20px}.topbar span{color:#64748b;font-size:13px}.topbar nav{display:flex;gap:8px;flex-wrap:wrap}.topbar nav a{padding:8px 11px;border-radius:8px;color:#475467}.topbar nav a.active,.topbar nav a:hover{background:#e7eef8;color:#0f2747}main{padding:24px;max-width:1440px;margin:0 auto}.hero{background:linear-gradient(135deg,#eaf1fb,#f7fbff 55%,#eff8f6);border:1px solid #dbe4ef;border-radius:8px;padding:36px;margin-bottom:18px}.hero h1{font-size:42px;margin:8px 0 10px}.hero p{max-width:760px;color:#475467;line-height:1.6}.page-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:18px}.page-head h1,.panel h2,.panel h3{margin:0 0 8px}.panel{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:18px;box-shadow:0 1px 2px rgba(16,24,40,.04)}.slim{padding:16px 18px}.muted{color:#667085}.split,.user-grid{display:grid;gap:18px}.split{grid-template-columns:1fr 1fr}.user-grid{grid-template-columns:280px 1fr}.stack{display:flex;flex-direction:column;gap:16px}.summary-inline{display:flex;gap:12px;flex-wrap:wrap}.mini-stat{min-width:112px;padding:10px 12px;border:1px solid #dde3ea;border-radius:8px;background:#f8fafc}.mini-stat span,.info-card span{display:block;color:#667085;font-size:12px}.mini-stat strong,.info-card strong{display:block;margin-top:4px}.button-row{display:flex;gap:8px;flex-wrap:wrap}.form-panel label{display:flex;flex-direction:column;gap:6px;font-weight:700;margin-bottom:12px}.form-panel input,.form-panel select,.form-panel textarea,.modal-card input,.modal-card textarea{width:100%;border:1px solid #d0d5dd;border-radius:8px;padding:10px;background:#fff}.screen-tag{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#edf4ff;color:#0b63d8;border:1px solid #bfd4fb;font-size:12px;font-weight:800;margin-bottom:10px}.chip{display:inline-flex;align-items:center;padding:5px 9px;border:1px solid #d8dee7;background:#f8fafc;border-radius:8px;font-size:12px;font-weight:700;color:#475467}.chip.ok{background:#ecfdf3;border-color:#b7ebc6;color:#166534}.chip.warn{background:#fff7e6;border-color:#f8d8a8;color:#9a5b00}.chip.info{background:#e9f2ff;border-color:#bfd4fb;color:#0b63d8}.role-card ul{margin:12px 0 0;padding-left:18px;line-height:1.9;color:#475467}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:10px;border-bottom:1px solid #eef2f7;text-align:left;vertical-align:top}th{color:#667085;background:#f8fafc;position:sticky;top:0}.text-link{color:#0b63d8;text-decoration:underline}.break-all{word-break:break-all}.summary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.info-card{padding:12px;border:1px solid #e5e7eb;border-radius:8px;background:#fbfcfe}.span-two{grid-column:span 2}.fold-panel{border:1px solid #e5e7eb;border-radius:8px;background:#fcfdff}.fold-panel summary{cursor:pointer;list-style:none;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;font-weight:700}.fold-panel summary::-webkit-details-marker{display:none}.fold-panel > div{padding:0 16px 16px}.summary-card{border:1px solid #e5e7eb;border-radius:8px;padding:14px;background:#fbfcfe}.result-card{border:1px solid #dbe4ef;border-radius:8px;padding:14px;background:#fff}.meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.flow-line{display:grid;grid-template-columns:32px 1fr;gap:10px;align-items:flex-start}.flow-step{width:32px;height:32px;border-radius:8px;background:#0f2747;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800}.toast{position:fixed;right:24px;bottom:24px;background:#17202a;color:#fff;border-radius:8px;padding:12px 14px;box-shadow:0 12px 32px rgba(16,24,40,.22);opacity:0;transform:translateY(10px);transition:.18s;z-index:70;max-width:360px}.toast.show{opacity:1;transform:translateY(0)}.modal-root{position:fixed;inset:0;pointer-events:none}.modal{position:fixed;inset:0;background:rgba(7,21,47,.42);display:flex;align-items:flex-start;justify-content:center;z-index:60;padding:72px 24px 24px;overflow:auto}.modal-card{background:#fff;border-radius:10px;padding:20px;box-shadow:0 24px 60px rgba(10,26,53,.26);width:min(820px,calc(100vw - 48px));max-height:calc(100dvh - 96px);overflow:auto;margin:0 auto}.modal-card>.row:first-of-type{position:sticky;top:-20px;background:#fff;padding:0 0 12px;margin:0 0 14px;border-bottom:1px solid #eef2f7;z-index:2}.footer{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}.spinner-wrap{display:flex;flex-direction:column;align-items:center;gap:12px;padding:28px 12px;text-align:center}.spinner{width:48px;height:48px;border-radius:50%;border:5px solid #d9e3f2;border-top-color:#0f2747;animation:spin 1s linear infinite}.section-head{margin-bottom:12px}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:1100px){.split,.user-grid,.summary-grid{grid-template-columns:1fr}.span-two{grid-column:auto}.hero h1{font-size:32px}main{padding:16px}.topbar{padding:14px 16px;flex-direction:column;align-items:flex-start}.modal{padding:48px 12px 12px}.modal-card{width:min(820px,calc(100vw - 24px));max-height:calc(100dvh - 60px)}}`;

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  await ensureDatabase(env.DB);

  if (url.pathname === "/api/health") {
    return json({ ok: true, mode: "cloudflare-pages", d1Binding: Boolean(env.DB) });
  }

  if (url.pathname === "/api/admin/status") {
    return json(await getAdminState(env.DB));
  }

  if (url.pathname === "/api/admin/key" && request.method === "POST") {
    const payload = await request.json();
    return json(await saveDatasetKey(env.DB, payload));
  }

  if (url.pathname === "/api/recommendations") {
    return json(await getRecommendationState(env.DB));
  }

  if (url.pathname === "/api/recommend" && request.method === "POST") {
    const payload = await request.json();
    const state = await getRecommendationState(env.DB);
    const profile = state.profiles.find((item) => item.loginId === payload.loginId) || state.profiles[0] || null;
    const result = buildRecommendationResult(profile, payload.interestArea, payload.desiredRegion);
    await saveRecommendationEvent(env.DB, {
      loginId: payload.loginId || profile?.loginId || "",
      interestArea: payload.interestArea || "",
      desiredRegion: payload.desiredRegion || "",
      result
    });
    return json({ ok: true, result, modalHtml: recommendationModalMarkup(result) });
  }

  if (url.pathname === "/" || url.pathname === "/index.html") {
    return html(introPage());
  }
  if (url.pathname === "/admin") {
    return html(adminPage(await getAdminState(env.DB)));
  }
  if (url.pathname === "/recommendations") {
    return html(recommendationsPage(await getRecommendationState(env.DB)));
  }

  return html(pageShell({
    title: "404",
    active: "",
    stateScript: JSON.stringify({ page: "404" }),
    body: `<section class="panel"><h1>페이지를 찾을 수 없습니다.</h1><a class="button" href="/">인트로로 이동</a></section>`
  }), 404);
}
