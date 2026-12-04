# 공연 관리 로컬 실행

프론트 저장소에서 아래 명령을 실행하세요.

```powershell
npm.cmd exec -- vite --config vite.management.config.ts
```

터미널에 표시된 주소의 `/admin`으로 접속하세요. 개발 서버는
`/api` 요청을 기본적으로 8080 포트의 백엔드에 전달합니다.
팀 수정 링크를 복사하거나 열면 현재 로컬 프론트 주소를 사용합니다.
관리자 메뉴는 `/admin/reservations`, `/admin/sms`, `/admin/teams`, `/admin/setlist`로 열립니다.
곡 넘기기 화면은 백엔드 `main`의 현재 곡 변경 API가 실행 중이어야 사용할 수 있습니다.

스태프 입장 확인은 같은 개발 서버의 `/staff/tickets/{ticketToken}`에서 열립니다.
테스트 티켓 문자 링크가 `/t/{ticketToken}`이면 그 토큰을 그대로 사용하세요.
스태프 비밀번호로 로그인한 후 예매 정보와 남은 인원을 확인할 수 있습니다.
관객 QR과 연동할 때는 QR 값에 `https://deulbull.store/staff/tickets/{ticketToken}`을 사용합니다.

같은 로컬 프론트에서 관객 `/setlist`까지 비교하려면 아래처럼 기존 관객용
API 주소 환경변수도 설정하고 개발 서버를 시작하세요.

```powershell
$env:VITE_API_BASE_URL = 'http://localhost:8080'
npm.cmd exec -- vite --config vite.management.config.ts
```

관리자 화면까지 확인하려면 백엔드의 로컬 DB에 관리자 비밀번호와 팀 명단이
등록되어 있어야 합니다. 세부 데이터 준비는 백엔드의 배포 문서를 참고하세요.

관리자 빌드는 `npm.cmd exec -- vite build --config vite.management.config.ts`로
확인할 수 있습니다. 운영 환경에서는 `/admin`, `/admin/*`, `/team-edit/*`, `/staff/tickets/*`를
`management.html`로 연결해야 합니다.
