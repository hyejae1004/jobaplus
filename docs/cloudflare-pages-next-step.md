# Cloudflare Pages 다음 단계

현재 준비된 값

- GitHub 저장소: `https://github.com/hyejae1004/jobaplus.git`
- D1 데이터베이스 이름: `jobaplus-db`
- D1 데이터베이스 ID: `061ea37c-7d80-41ab-a99a-4e2921163164`
- D1 바인딩 이름: `DB`

## 1. 지금 사용자가 Cloudflare 대시보드에서 할 일

아직 Pages 프로젝트를 바로 연결하지 않는다.

이유:
- 현재 로컬 코드는 Cloudflare Pages Functions 구조로 완전 변환 중이다.
- 변환 완료 전에 GitHub를 바로 연결하면 첫 배포가 실패할 가능성이 높다.

따라서 지금은 아래 값만 기억하면 된다.

### D1 바인딩 정보

- Variable name: `DB`
- D1 database: `jobaplus-db`

## 2. 변환 완료 후 Cloudflare에서 할 순서

1. `Workers & Pages`
2. `Create application`
3. `Pages`
4. `Connect to Git`
5. GitHub 저장소 `hyejae1004/jobaplus` 선택
6. 프로젝트 생성
7. Pages 프로젝트 > `Settings`
8. `Bindings`
9. `Add`
10. `D1 database`
11. Variable name: `DB`
12. Database: `jobaplus-db`
13. 저장 후 재배포

## 3. 로컬에 준비해둔 파일

- `webapp/wrangler.toml`
- `webapp/migrations/0001_init.sql`

## 4. 현재 상태 요약

지금은 D1과 바인딩 정보가 준비된 상태다.

다음 실제 작업은:
- `webapp`를 Cloudflare Pages + Pages Functions 구조로 변환
- SQLite 접근 로직을 D1 쿼리로 이전
- GitHub 연결 후 첫 배포
