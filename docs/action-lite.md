# action-lite.md: 잡아플러스 구현 우선 액션 경량판

문서 ID: `JBP-ACTION-LITE-001`

이 문서는 지금 바로 구현해야 하는 액션만 남긴 경량판이다.
상세 설명, 전체 화면 목록, 배경 맥락은 `docs/action.md`를 참고한다.

## 1. 사용 규칙

- 앞으로 구현 요청은 가능하면 이 문서의 액션 ID만 사용한다.
- 상세 배경이 필요할 때만 `docs/action.md`를 연다.
- 아키텍처/실행 구조는 `docs/plan.md`를 본다.
- 큰 요구사항 원문은 `docs/prompts.md`를 다시 읽지 않고 필요할 때만 확인한다.

## 2. 지금 구현할 액션

| 우선순위 | 액션 ID | 버튼/메뉴 | 현재 상태 | 다음 구현 목표 | 막히는 결정 |
| --- | --- | --- | --- | --- | --- |
| 1 | `ACT-ADMIN-004` | 관리자 `API 호출 테스트` | 부분동작 | 실제 테스트 URL/파라미터 기반 호출 안정화 | `DEC-ACTION-002` |
| 2 | `ACT-USER-001` | 사용자 `추천 실행` | 목업동작 | 입력값 기준 실제 추천 갱신 | `DEC-ACTION-004` |
| 3 | `ACT-USER-RESULT-001` | 추천 타일 선택 | 부분동작 | 우측 상세 패널 갱신 | `DEC-ACTION-006` |
| 4 | `ACT-APPLY-010` | 신청/이력서 `저장` | 목업동작 | 초안 SQLite 저장 | `DEC-ACTION-009` |
| 5 | `ACT-APPLY-009` | 신청/이력서 `미리보기` | 목업동작 | 문서 미리보기 화면 | `DEC-ACTION-008` |
| 6 | `ACT-APPLY-007` | 자기소개서 `문단 생성` | 목업동작 | 실제 AI 문단 생성 | `DEC-ACTION-007` |

## 3. 바로 필요한 결정값

아래 값만 있으면 구현 속도가 크게 올라간다.

```text
DEC-ACTION-002:
DEC-ACTION-004:
DEC-ACTION-006:
DEC-ACTION-008:
DEC-ACTION-009:
```

## 4. 추천 지시 형식

```text
기준 문서:
- docs/action-lite.md
- docs/plan.md

작업:
- ACT-ADMIN-002
- ACT-ADMIN-009

결정값:
- DEC-ACTION-001: ...
```

## 5. 토큰 절약 원칙

- `docs/prompts.md` 전체를 매번 다시 설명하지 않는다.
- 구현 요청은 액션 ID 1~2개 단위로 끊는다.
- 완료된 액션은 이 문서에서 제거하거나 `완료` 구역으로 이동한다.
- 새 세션에서는 이 문서와 `docs/plan.md`만 먼저 지정한다.

## 6. 완료 액션 요약

다음 액션은 이미 구현되어 추가 설명 없이 사용 가능하다.

- `ACT-NAV-001` `ACT-NAV-002` `ACT-NAV-003` `ACT-NAV-004`
- `ACT-INTRO-001` `ACT-INTRO-002`
- `ACT-ADMIN-MENU-001` `ACT-ADMIN-MENU-002` `ACT-ADMIN-MENU-003` `ACT-ADMIN-MENU-004` `ACT-ADMIN-MENU-005` `ACT-ADMIN-MENU-006` `ACT-ADMIN-MENU-007`
- `ACT-ADMIN-002` `ACT-ADMIN-003` `ACT-ADMIN-005` `ACT-ADMIN-006` `ACT-ADMIN-007` `ACT-ADMIN-009`
- `ACT-USER-RESULT-003` `ACT-USER-RESULT-004`
