# Compact operator meeting selector QA

Base: Production `6c0bfd0c23101d0fa5a4ca0aff9a2b76638f7aa1`.
All screenshots and browser tests use synthetic local data. No production DB, API mutation, deployment, migration or Actions dispatch was performed.

## Change

`OperatorMeetingSelector` shows one selected card and a native keyboard-accessible disclosure. Upcoming meetings are inside it; past meetings are initially collapsed, newest first. Selection and Escape close the picker. The existing KST resolver is reused.
`LiveCourt` puts the attendance summary and mobile quick match actions before the board, preserving attendance/partner access and existing game tools. `OperatorCourtSummary` hides all totals during remote loading/errors. Responsive action headings have unique IDs.

Existing AppShell meeting/session/history ownership, keyed LiveCourt remounts, request generation guards and meeting-scoped participation rows remain unchanged. Engine, RPCs, authorization and migrations are unchanged.

## Verification

- Related Node tests: 11/11 PASS (`operatorMeetingSelection`, `operatorFieldOperationsNavigation`, `operatorCourtSummary`).
- Build: PASS. Existing large-chunk and module-type warnings remain.
- Chromium 360, 390, 430, 768, 1280, 1440px: PASS, no horizontal overflow; selected card height 100px.
- Picker open/close, upcoming selection, automatic close, past collapse and descending order, Escape, empty state and member operator-control exclusion: PASS.
- Actual AppShell + actual AttendanceManage and LiveCourt with local fallback data: KST default, differing attendance totals, shared selection, Back/Forward and refresh retention PASS.
- Summary render tests cover pending court load, pending participation and both error sources: all totals hidden until ready.
- Production API/network race integration: NOT RUN. Existing scoped request guards reviewed; no real operational data used.
- 390px same synthetic fixture: quick match heading moved from y=1309 to y=424 (885px higher). Before is the exact base components; after is the changed components. The fixture adds an identical synthetic-data label and navigation to both.
- Native summary/button touch areas >=48px; focus-visible outlines and Escape focus return checked. No new dependencies.

## Reproduce

Start `npm run dev -- --host 127.0.0.1 --port 4193`.
Run `node --test tests/operatorMeetingSelection.test.mjs tests/operatorFieldOperationsNavigation.test.mjs tests/operatorCourtSummary.test.mjs` and `npm run build`.
With Playwright available in the QA execution environment (not added as a product dependency), run `node tests/browser/operator-meeting-verify.cjs` and `node tests/browser/operator-meeting-shell.cjs`. Set `CHROMIUM_PATH` if Chromium is not at `/usr/bin/chromium`.

Screenshots were removed from the repository ahead of a public-visibility review. Original captures may remain in historical Git commits; do not switch repository visibility without a history audit.

Production deployment / main merge: NOT RUN.
