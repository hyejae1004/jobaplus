# style-guide.md: 잡아플러스 UI 스타일 가이드

문서 ID: `JBP-STYLE-001`  
문서 상태: `Draft`  
기준 버전: `v0.1`

이 문서는 잡아플러스 웹앱의 공통 UI 스타일 기준을 정의한다.  
화면 설계는 `ux.md`, 기능 요구는 `prompts.md`, 구현 실행 구조는 `plan.md`를 따르되, 시각적 방향과 컴포넌트 톤은 이 문서를 우선 참조한다.

## 1. 공통 스타일 가이드

### 1.1 비주얼 톤
- 전문적인 엔터프라이즈 SaaS UI
- 고밀도 데이터 중심 레이아웃
- 신뢰감 있는 재무 시스템 분위기
- 과장된 3D, 마케팅 랜딩페이지 스타일 배제

### 1.2 컬러 방향
- 기본 배경: 밝은 중성 회색 또는 오프 화이트
- 포인트 색상: 네이비, 딥 티얼, 슬레이트
- 상태 색상:
  - 정상/완료: 그린
  - 주의: 앰버
  - 지연: 오렌지
  - 오류: 레드
  - 검토중/정보: 블루

### 1.3 컴포넌트 스타일
- 데이터 그리드는 촘촘하되 행간은 너무 답답하지 않게
- 카드형 KPI는 숫자, 변화율, 상태 라벨을 함께 표시
- 차트는 막대, 라인, 도넛, 히트맵 위주
- 상태 배지는 둥근 pill 형태보다 직선적이고 실무적인 칩 스타일 선호
- 사이드 패널은 상세 검토, 예외 처리, 신청 보조 흐름 용도로 사용

### 1.4 금지 요소
- 과도한 글래스모피즘
- 장식 위주의 대형 일러스트
- 소비자용 앱 같은 밝고 캐주얼한 색상
- 데이터보다 장식이 많은 레이아웃

## 2. 공통 프롬프트 베이스

```text
Design a high-density enterprise accounting dashboard for month-end closing operations.
Show professional finance workflow UI with structured data grids, KPI summary cards, status indicators, risk alerts, and actionable detail panels.
Use a clean desktop web application layout, subtle neutral background, navy and deep teal accents, clear typography, realistic spacing, and practical data visualization.
Avoid marketing-style illustrations, avoid playful consumer UI, avoid excessive shadows.
```

## 3. 화면별 프롬프트

### 3.1 마감 요약 대시보드

```text
Create a desktop enterprise UI for a month-end closing summary dashboard.
Top area contains global filters for closing period, entity, owner, and status.
Main section includes KPI cards for completion rate, unresolved exceptions, delayed tasks, and reconciled journal count.
Add a horizontal closing stage timeline, a risk heatmap by entity, a line or bar chart for daily progress, and a prioritized issue table.
Show status chips for normal, warning, delayed, error, and completed.
The layout should feel like a real accounting control tower, highly structured, information-dense, and suitable for controllers and finance managers.
Use modern B2B design, crisp grid lines, restrained colors, subtle shadows, no dramatic gradients.
```

### 3.2 상세 전표 대조 화면

```text
Create a detailed journal reconciliation screen for an enterprise accounting system.
Use a split layout with a dense comparison data grid in the center, difference highlights in red or amber, and a right-side action panel for exception handling.
Include columns for journal number, account, source amount, ERP amount, difference, match status, owner, and recommended action.
Show auto-match suggestions, expandable detail rows, and an audit trail or memo area.
The interface should optimize for analysts reviewing many discrepancies quickly.
Make it precise, operational, and visually disciplined rather than decorative.
```

### 3.3 마감 결과 보고서

```text
Create an executive-friendly month-end closing result report screen inside a finance web application.
Include a concise header summary with completion rate, total close duration, unresolved issues, and month-over-month comparison.
Add a clean combination of summary cards, compact charts, risk sections, and action item lists.
The design should balance leadership readability with drill-down capability.
Use polished enterprise reporting aesthetics, restrained color coding, and clear section hierarchy.
```

## 4. 변형 프롬프트 규칙

### 4.1 더 전문적으로
- `institutional finance UI`
- `controller cockpit`
- `audit-ready dashboard`
- `dense operational layout`

### 4.2 더 직관적으로
- `clear visual hierarchy`
- `reduced clutter`
- `more whitespace between sections`
- `simplified KPI grouping`

### 4.3 더 고급스럽게
- `premium enterprise software aesthetic`
- `refined typography`
- `subtle contrast`
- `editorial data presentation`

### 4.4 더 실무적으로
- `realistic accounting operations`
- `task-oriented table design`
- `less conceptual, more executable`

## 5. 프롬프트 작성 규칙
1. 반드시 화면 목적을 먼저 서술한다.
2. 반드시 포함할 데이터 요소를 명시한다.
3. 레이아웃 구조를 상단, 중단, 하단 또는 좌/우로 구체화한다.
4. 색상과 상태 체계를 프롬프트에 포함한다.
5. 제외할 스타일을 함께 적어 결과 품질을 안정화한다.

## 6. 자산 연동 메모
- 이미지 생성 후 `Asset_Log.md`에 자산 ID와 피드백 상태를 기록한다.
- 특정 시안의 레이아웃을 선호하면, 해당 특징을 다음 프롬프트의 고정 조건으로 승격한다.

## 7. 잡아플러스 적용 메모
- 추천, 관리자, 신청 화면 모두 엔터프라이즈 운영툴 톤을 유지한다.
- 추천 결과는 단순 카드보다 “근거, 흐름, 상태, 다음 액션”이 함께 보이도록 설계한다.
- 상태 배지는 과하게 둥글지 않은 칩 스타일로 유지한다.
- 신청/이력서 화면은 소비자용 폼보다 실무 문서 작성 툴처럼 보이게 구성한다.
