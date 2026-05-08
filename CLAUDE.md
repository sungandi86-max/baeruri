# FUN&COCK Court — Claude Code 작업 지시서

> App.jsx 실제 코드(2,486줄) 분석 기반 — 추측 없음

---

## 프로젝트 현황

- **스택**: React + Vite + Tailwind CSS
- **저장소**: localStorage (Supabase 연동 준비 중)
- **현재 파일**: `src/App.jsx` 단일 파일 2,486줄
- **타겟**: 모바일 우선, 실제 배드민턴 동호회 현장 운영용

---

## 현재 App.jsx 구조 분석

### 공통 UI 컴포넌트 (파일 상단)
```
Card, CardContent          border bg-white 기본 카드
Button                     variant: default(slate-950) | "outline"
Badge                      tone: slate|navy|blue|green|amber|red
StatCard                   icon + label + value + sub
EmptyState                 빈 상태 안내
ToastProvider / useToast   상단 고정 토스트 1.8초 자동 닫힘
CopyButton                 클립보드 복사 + 완료 피드백
```

### 유틸 함수 (파일 상단)
```
getDayName(dateText)                  날짜 → "수"
getTitleByDate(dateText)              날짜 → "5월 13일 수요민턴"
calcCapacity(courtCount, lesson)      코트수×8 - (레슨?4:0)
getGuestDisplayName(id, guestDetails) guest-xxx → "게스트:이름"
exportLocalPrototype()                JSON 백업 다운로드
importLocalPrototype(file)            JSON 백업 복원
```

### localStorage 키 목록 (절대 변경 금지)
```
funcock-members           회원 목록
funcock-events            운동 일정
funcock-votes             { eventId: { memberId: "참석"|"대기신청"|"불참" } }
funcock-payments          정산 내역
funcock-attendance        { "eventId-memberId": "출석"|"취소"|"노쇼" }
funcock-queue             현장 대기열 (닉네임 배열)
funcock-queue-by-event    이벤트별 대기열
funcock-queue-joined-at   대기 시작 시간 { name: timestamp }
funcock-paused            일시정지된 대기자
funcock-paused-names      (레거시)
funcock-recent-pairs      최근 파트너 쌍 키 배열
funcock-courts            코트 상태 배열
funcock-requests          (기타)
funcock-join-requests     가입 신청
funcock-reservations      코트 예약 현황
funcock-supabase-settings Supabase 설정
funcock-late-requests     지각 신청
funcock-guest-details     { "guest-xxx": {name, level, gender} }
funcock-supabase-url      Supabase URL
funcock-supabase-key      Supabase anon key
funcock-fee-settings      수수료 설정
funcock-leave-rows        탈퇴 기록
funcock-leave-history     탈퇴 이력
funcock-game-results      경기 결과
funcock-partner-requests  파트너 요청 목록
funcock-support-beginner  초보 배려 ON/OFF
```

### 데이터 스키마

```js
// 회원
{ id, nick, name, gender, birth, level, feeType, role[], status? }
// level: "A"|"B"|"C"|"D"|"입문"
// feeType: "월비"|"일비"
// role: ["대표운영진","회비담당","일정담당","운영진","회원"]
// status: undefined | "탈퇴"

// 이벤트
{ id, title, date, day, place, courtCount, start, end,
  capacity, mode, lesson, racketPoll, pollEnd }

// 코트
{ name, status, a[], b[], startedAt }
// status: "대기"|"경기중"
// a/b: 닉네임 또는 "guest-xxx"

// 정산
{ id, eventId, nick, category, amount, paid }
// category: "일비"|"게스트"|"월비"

// 경기 결과
{ id, eventId, court, a[], b[], winner, endedAt }
// winner: "A팀 승"|"B팀 승"|"무기록"
```

### 탭/권한 구조
```
홈           전체
참석투표      전체
가입링크      대표운영진
회원          운영진, 대표운영진
가입신청      운영진, 대표운영진
예약현황      운영진, 일정담당, 대표운영진
일정등록      운영진, 일정담당, 대표운영진
회비관리      회비담당, 대표운영진
정산관리      운영진, 회비담당, 대표운영진
카톡공유      운영진, 일정담당, 회비담당, 대표운영진
참석관리      운영진, 일정담당, 대표운영진
자동대진      운영진, 일정담당, 대표운영진  ← LiveCourt와 동일
현장모드      운영진, 일정담당, 대표운영진  ← 핵심
탈퇴관리      대표운영진
통계          운영진, 회비담당, 일정담당, 대표운영진
DB설계        대표운영진
Supabase연결  대표운영진
사용가이드    전체
문의/요청     전체
```

### 화면 컴포넌트 목록 (현재)
```
Home                 홈 대시보드
PollView             참석투표
ScheduleView         일정등록
AttendanceManage     참석관리
LiveCourt            현장모드+자동대진 ← 가장 복잡
FeeManage            회비관리
Settlement           정산관리
KakaoShare           카톡공유
Members              회원 목록
JoinRequests         가입신청
LeaveManage          탈퇴관리
StatsView            통계
InviteLink           가입링크
ReservationStatus    예약현황
Support              문의/요청
Guide                사용가이드
DatabaseDesign       DB설계
SupabaseConnect      Supabase연결
MoreMenu             더보기 메뉴
```

---

## LiveCourt 핵심 로직 — 절대 변경 금지

### 대진 알고리즘 makeNext()
급수 점수표: A=5, B=3, C=2, D=1, 입문=1

페널티 합산이 가장 낮은 조합을 선택:
```
balancePenalty         팀 점수 차이 절댓값
repeatedPairPenalty    최근 파트너 반복 ×30
consecutivePenalty     방금 경기자 포함:
                         대기 8명↑ → ×50
                         대기 6명↑ → ×15
sameFourPenalty        동일 4인 반복 ×45
opponentRepeatPenalty  같은 상대 반복 직전×16, 이전×8
matchTypePenalty       성별 조건 위반 ×6
beginnerSupportPenalty (초보 배려 ON 시)
                         강자+초보 팀 -14
                         일반+초보 팀 -8
                         초보끼리만 +18
                         강팀 vs 초보팀 +10
                         오래 기다린 초보 -1.2/분
waitOrderPenalty       대기 순서 후순위 ×0.1
longWaitBonus          오래 기다린 사람 -0.8/분(최대30분)
```

파트너 요청: 요청된 두 명이 같은 팀인 후보를 우선 풀로 사용

### startGame() 흐름
1. next 대진 4명 추출
2. 빈 코트(status="대기")에 배정
3. 4명 대기열 제거
4. recentPairs 업데이트

### endGame(courtName, winner) 흐름
1. 코트 status → "대기", a/b/startedAt 초기화
2. gameResults에 결과 기록
3. 4명 대기열 뒤에 재추가
4. queueJoinedAt 갱신

### syncFromAttendance() 우선순위
출석 처리 > 참석투표 "참석" > 코트 중인 사람 제외

---

## 목표 폴더 구조

```
src/
├── App.jsx                  라우팅 + 전역 상태 (200줄 이하 목표)
├── constants/
│   ├── storage.js           STORAGE_KEYS 배열 그대로
│   ├── roles.js             allTabs, hasRoleAccess
│   └── fees.js              회비 기본값, 급수 점수표
├── hooks/
│   ├── useLocalStorage.js   useLocalStorageState 그대로
│   ├── useToast.js          ToastProvider, useToast
│   ├── useMembers.js        members CRUD
│   ├── useEvents.js         events + createEventFromReservation
│   ├── useVotes.js          votes + payments 연동
│   └── useCourt.js          courts + queue + gameResults + makeNext
├── utils/
│   ├── date.js              getDayName, getTitleByDate, calcCapacity
│   ├── guest.js             getGuestDisplayName 등
│   ├── backup.js            export/importLocalPrototype
│   └── drawEngine.js        makeNext 순수함수 (사이드이펙트 없음)
├── components/
│   ├── ui/
│   │   ├── Card.jsx
│   │   ├── Button.jsx
│   │   ├── Badge.jsx
│   │   ├── StatCard.jsx
│   │   ├── EmptyState.jsx
│   │   ├── CopyButton.jsx
│   │   └── Toast.jsx
│   ├── layout/
│   │   ├── AppShell.jsx     헤더 + 탭 + 하단 네비 통합
│   │   ├── Header.jsx
│   │   └── BottomNav.jsx
│   └── screens/
│       ├── LiveCourt/
│       │   ├── index.jsx    진입점
│       │   ├── CourtBoard.jsx
│       │   ├── QueuePanel.jsx
│       │   ├── DrawRecommend.jsx
│       │   └── GameHistory.jsx
│       └── [나머지 화면들 단일 파일]
```

---

## 디자인 시스템 (현재 값 유지)

```
배경:  bg-gradient-to-br from-sky-50 via-white to-slate-50
카드:  bg-white border-slate-100 shadow-sm rounded-3xl
버튼:  bg-slate-950 text-white (primary)
       border-slate-200 bg-white (outline)
뱃지:  slate/navy/blue/green/amber/red
강조:  text-sky-700 (섹션 레이블)
```

모바일 UX 개선 목표 (Phase 3):
```
터치 타겟: min 44px 높이
코트 카드: grid-cols-1 기본, grid-cols-2 md:
대기열: flex overflow-x-auto 가로 스크롤 칩
경기버튼: w-full min-h-[52px] text-base
타이머: text-4xl font-black text-emerald-700
패딩: p-4 기본, md:p-6
하단 네비 여백: pb-28
```

---

## 작업 순서

### Phase 1 — 파일 분리만 (로직/스타일 변경 없음)
```
① constants/ 3파일
② hooks/useLocalStorage.js, useToast.js
③ utils/ 4파일
④ components/ui/ 7파일
⑤ components/screens/ 각 화면 이동
⑥ AppShell, Header, BottomNav 분리
⑦ App.jsx 슬림화 + import 연결
⑧ 동작 검증
```

### Phase 2 — LiveCourt 내부 분리
```
① drawEngine.js 순수함수 추출 (인자 기반, 사이드이펙트 없음)
② useCourt.js 훅으로 상태 분리
③ LiveCourt 서브컴포넌트 4개 분리
```

### Phase 3 — 모바일 UX
```
LiveCourt, PollView 레이아웃 개선
터치 타겟 보장
대기열 가로 스크롤
```

### Phase 4 — 완성도
```
PWA manifest
빈/로딩 상태 통일
```

---

## 절대 변경 금지

```
❌ STORAGE_KEYS 키 이름  → 사용자 데이터 소실
❌ makeNext() 페널티 수치 → 대진 품질 저하
❌ vote() + upsertPayment() 연동 → 정산 오류
❌ syncFromAttendance() 우선순위 → 현장 오동작
❌ hasRoleAccess / allTabs roles → 권한 붕괴
❌ feeType==="월비" → amount 0 처리 → 정산 오류
```

---

## 시작 프롬프트 (Claude Code에 그대로 붙여넣기)

```
CLAUDE.md를 읽었어. App.jsx를 분석하고 Phase 1을 시작해줘.

규칙:
1. 동작이 변하면 안 돼. 리팩토링이지 재작성이 아님.
2. STORAGE_KEYS 키 이름 절대 변경 금지.
3. makeNext() 알고리즘 로직/수치 변경 금지.
4. 한 번에 하나씩: constants/ 먼저, 완료 확인 후 다음으로.
5. 각 단계 끝나면 변경 목록 짧게 요약해줘.

constants/storage.js부터 시작해.
```
