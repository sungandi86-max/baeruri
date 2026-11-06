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
