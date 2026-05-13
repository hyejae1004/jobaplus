# action-learning-lite.md

문서 ID: `JBP-ACTION-LEARNING-001`

이 문서는 잡아플러스의 학습 지원형 컨셉에 맞춘 구현 우선 액션만 남긴 경량 문서다.

기준 문서:
- `docs/concept-reset.md`
- `docs/prompts.md`

## 구현 우선 액션

| 우선순위 | 액션 ID | 화면 | 핵심 동작 |
| --- | --- | --- | --- |
| 1 | `ACT-LEARN-001` | 사용자 입력 | 관심 자격증/관심 분야, 지역, 학력, 경력, 학습 가능 시간 입력 |
| 2 | `ACT-LEARN-002` | 추천 결과 | 자격증 후보 추천 |
| 3 | `ACT-LEARN-003` | 추천 결과 | 시험일정 / 접수일정 표시 |
| 4 | `ACT-LEARN-004` | 추천 결과 | 응시자격 충족 여부 판단 |
| 5 | `ACT-LEARN-005` | 추천 결과 | 교육과정 연결 |
| 6 | `ACT-LEARN-006` | 추천 결과 | 공개문제 / 기출문제 / 학습자료 연결 |
| 7 | `ACT-LEARN-007` | 학습계획 | 시험일까지 주차별 학습계획 생성 |
| 8 | `ACT-LEARN-008` | 학습계획 | 진도 저장 / 복습 포인트 관리 |
| 9 | `ACT-ADMIN-LEARN-001` | 관리자 | 자격증 / 시험일정 / 응시자격 / 교육과정 / 공개문제 데이터 수집 및 저장 |

## 제외 또는 후순위

아래 항목은 현재 핵심 범위에서 제외한다.

- 취업 신청
- 이력서 작성
- 자기소개서 챗봇
- 채용 지원

## 지시 예시

```text
기준 문서:
- docs/concept-reset.md
- docs/action-learning-lite.md

작업:
- ACT-LEARN-003
- ACT-LEARN-004
- ACT-LEARN-007
```
