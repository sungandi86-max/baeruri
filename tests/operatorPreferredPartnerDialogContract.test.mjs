import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/components/ui/OperatorPreferredPartnerDialog.jsx', import.meta.url), 'utf8');

test('dialog exposes modal semantics, focus trap, and 48px trigger', () => {
  for (const contract of ['role="dialog"', 'aria-modal="true"', "event.key !== 'Tab'", "event.key === 'Escape'", 'h-12 w-12']) {
    assert.ok(source.includes(contract), `missing accessibility contract: ${contract}`);
  }
});

test('guest note is read-only guidance and never parser-driven selection', () => {
  assert.ok(source.includes('게스트 신청 댓글 · 읽기 전용'));
  assert.ok(source.includes('댓글은 자동으로 파트너로 선택되지 않습니다'));
  assert.ok(!source.includes('parseGuest'));
});

test('responsive sheet and explicit actions are preserved', () => {
  for (const contract of ['rounded-t-[28px]', 'sm:rounded-[28px]', '파트너 지정 저장', '파트너 변경 저장', '신청 취소', '최대 3게임']) {
    assert.ok(source.includes(contract), `missing UI contract: ${contract}`);
  }
});

test('candidate radios implement roving keyboard navigation', () => {
  for (const contract of ["'ArrowDown'", "'ArrowRight'", "'ArrowUp'", "'ArrowLeft'", "event.key === 'Home'", "event.key === 'End'", 'tabIndex={candidate.id === rovingCandidateId ? 0 : -1}']) {
    assert.ok(source.includes(contract), `missing radio keyboard contract: ${contract}`);
  }
});

test('dialog follows CJK wrapping and soft-shadow design rules', () => {
  assert.ok(source.includes('[word-break:keep-all]'));
  assert.ok(source.includes('shadow-sm'));
  assert.ok(!source.includes('shadow-2xl'));
  assert.ok(!source.includes('mt-1 truncate font-baeruri-display'));
});

test('initial search focus never scrolls the mobile sheet past participant context', () => {
  assert.ok(source.includes('contentRef.current.scrollTop = 0'));
  assert.ok(source.includes('focus({ preventScroll: true })'));
});

test('long requester names wrap separately from badges without splitting Korean words', () => {
  assert.ok(source.includes('flex flex-col items-start gap-2'));
  assert.ok(source.includes('<span className="break-words [word-break:keep-all]">{requester.name}</span>'));
});
