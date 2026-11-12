import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMeetingChat } from "../../hooks/useMeetingChat";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { applySuccessfulMeetingChatRetry, getMeetingChatUnavailableMessage } from "./meetingChatUiState";

export function MeetingChatRoom({ meetingId, authUserId, canManage = false, title = "정모 채팅방", standalone = false }) {
  const chat = useMeetingChat({ meetingId, authUserId, enabled: Boolean(meetingId && authUserId) });
  const [body, setBody] = useState("");
  const [announcement, setAnnouncement] = useState(false);
  const inputRef = useRef(null);
  const headingRef = useRef(null);
  const lastReadRef = useRef("");
  const messageListRef = useRef(null);
  const initializedScrollRef = useRef(false);
  const forceScrollRef = useRef(false);
  const pinnedToBottomRef = useRef(true);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
    input.style.overflowY = input.scrollHeight > 120 ? "auto" : "hidden";
  }, [body]);

  const latest = chat.messages.at(-1);
  useEffect(() => {
    lastReadRef.current = "";
    initializedScrollRef.current = false;
    forceScrollRef.current = false;
    pinnedToBottomRef.current = true;
  }, [meetingId, authUserId]);

  useEffect(() => {
    if (!latest?.created_at || latest.created_at === lastReadRef.current || !chat.access.can_read) return;
    lastReadRef.current = latest.created_at;
    void chat.markRead(latest.created_at);
  }, [chat, latest?.created_at]);

  useLayoutEffect(() => {
    const list = messageListRef.current;
    if (!list || !chat.messages.length) return;
    if (!initializedScrollRef.current || forceScrollRef.current || pinnedToBottomRef.current) {
      list.scrollTop = list.scrollHeight;
      initializedScrollRef.current = true;
      forceScrollRef.current = false;
      pinnedToBottomRef.current = true;
    }
  }, [chat.messages.length, latest?.id]);

  async function submitMessage() {
    const value = body.trim();
    if (!value || chat.sending || !chat.access.can_write) return;
    const result = await chat.send(value, announcement ? "announcement" : "message");
    if (result.ok) {
      forceScrollRef.current = true;
      setBody("");
      setAnnouncement(false);
      inputRef.current?.focus();
    }
  }

  async function deleteMessage(messageId) {
    const deleted = await chat.removeMessage(messageId);
    if (deleted) headingRef.current?.focus();
  }

  async function retryMessage() {
    const result = await chat.retrySend();
    applySuccessfulMeetingChatRetry(result, {
      clearBody: () => setBody(""),
      clearAnnouncement: () => setAnnouncement(false),
      focusInput: () => inputRef.current?.focus(),
    });
  }

  if (chat.loading) return <ChatLoading />;
  if (!chat.access.can_read) return <ChatUnavailable reason={chat.access.reason} error={chat.error} onRetry={chat.refresh} />;

  const readOnly = !chat.access.can_write;
  const connectionProblem = chat.realtime === "error" || chat.realtime === "connecting";

  return (
    <section aria-labelledby="meeting-chat-title" className={`flex min-h-[22rem] flex-col overflow-hidden rounded-[20px] border border-baeruri-border bg-white ${standalone ? "h-[calc(100dvh-6.5rem-env(safe-area-inset-bottom))]" : "h-[calc(100dvh-13rem)] max-h-[46rem]"} min-[1200px]:h-[calc(100dvh-8rem)] min-[1200px]:max-h-[56rem]`}>
      {!standalone ? <header className="shrink-0 border-b border-baeruri-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-baeruri-pink">참석 확정자 전용</p>
            <h2 id="meeting-chat-title" ref={headingRef} tabIndex="-1" className="font-baeruri-display mt-0.5 text-[20px] leading-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{title}</h2>
          </div>
          {chat.unread > 0 ? <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-bold tabular-nums text-baeruri-pink">새 메시지 {chat.unread > 99 ? "99+" : chat.unread}</span> : null}
        </div>
        <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">참석이 취소되면 채팅 접근도 즉시 종료됩니다.</p>
      </header> : null}

      <div aria-live="polite" className="shrink-0 space-y-2 px-4 pt-2 sm:px-5">
        {connectionProblem ? (
          <StatusPanel tone="warning" text={chat.realtime === "connecting" ? "채팅을 연결하고 있어요." : "실시간 연결이 끊겼어요. 최신 메시지를 다시 확인해주세요."} action="다시 시도" onAction={chat.refresh} />
        ) : null}
        {chat.error ? <StatusPanel tone="error" text={chat.error} action="다시 시도" onAction={chat.refresh} /> : null}
        {readOnly ? <StatusPanel tone="neutral" text="종료된 정모입니다. 채팅 기록은 종료 후 24시간까지 확인할 수 있어요." /> : null}
      </div>

      <div
        ref={messageListRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-3 sm:px-5"
        data-chat-scroll-region
        onScroll={(event) => {
          const list = event.currentTarget;
          pinnedToBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 96;
        }}
      >
        {chat.messages.length ? (
          <>
            {chat.hasMore ? <Button type="button" variant="outline" onClick={chat.loadOlder} className="mb-3 w-full">이전 메시지 보기</Button> : null}
            <ol className="space-y-3" aria-label="채팅 메시지">
              {chat.messages.map((message) => (
                <ChatMessage key={message.id} message={message} canDelete={canManage && !message.is_deleted} onDelete={deleteMessage} />
              ))}
            </ol>
          </>
        ) : <ChatEmpty readOnly={readOnly} />}
      </div>

      {!readOnly ? (
        <footer className="shrink-0 border-t border-baeruri-border bg-baeruri-background px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4">
          <div className="flex items-end gap-2">
            <label htmlFor="meeting-chat-body" className="sr-only">메시지</label>
            <textarea
              id="meeting-chat-body"
              ref={inputRef}
              value={body}
              maxLength={1000}
              rows={1}
              placeholder="메시지 입력"
              onChange={(event) => setBody(event.target.value)}
              onFocus={() => inputRef.current?.scrollIntoView({ block: "nearest" })}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void submitMessage(); }
              }}
              disabled={chat.sending}
              className="min-h-12 max-h-[7.5rem] min-w-0 flex-1 resize-none rounded-2xl border border-baeruri-border bg-white px-4 py-3 text-base leading-6 outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-50"
            />
            <button type="button" disabled={chat.sending || !body.trim()} onClick={submitMessage} className="min-h-12 shrink-0 rounded-2xl bg-baeruri-pink-strong px-4 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:opacity-40">
              {chat.sending ? "전송 중" : "전송"}
            </button>
          </div>
          <div className="mt-1 flex min-h-6 items-center justify-between gap-3 px-1">
            {canManage ? (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-baeruri-secondary">
                <input type="checkbox" checked={announcement} onChange={(event) => setAnnouncement(event.target.checked)} className="h-4 w-4 accent-baeruri-pink" />
                <Icon name="megaphone" size={15} /> 공지로 보내기
              </label>
            ) : <span />}
            <div className="flex items-center gap-2">
              {chat.retryPending ? <button type="button" disabled={chat.sending} onClick={retryMessage} className="min-h-8 text-xs font-semibold text-baeruri-pink-strong underline underline-offset-4 disabled:opacity-40">전송 재시도</button> : null}
              <span className="text-[11px] tabular-nums text-baeruri-muted">{body.length}/1000</span>
            </div>
          </div>
        </footer>
      ) : null}
    </section>
  );
}

function ChatMessage({ message, canDelete, onDelete }) {
  const announcement = message.message_kind === "announcement";
  const senderName = message.sender_display_name || "참가자";
  return (
    <li className="flex items-start gap-2.5">
      <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${announcement ? "bg-baeruri-pink text-white" : "bg-baeruri-pink-soft text-baeruri-pink-strong"}`}>{senderName.slice(0, 1)}</span>
      <div className="min-w-0 max-w-[calc(100%-2.875rem)] flex-1">
        <div className="relative flex min-h-6 items-center gap-2 px-1 pr-10">
          {announcement ? <span className="rounded-full bg-baeruri-pink-soft px-2 py-0.5 text-[10px] font-bold text-baeruri-pink-strong">운영진 공지</span> : null}
          <strong className="min-w-0 truncate text-xs">{senderName}</strong>
          <time className="shrink-0 text-[11px] text-baeruri-muted">{formatMessageTime(message.created_at)}</time>
          {canDelete ? <button type="button" aria-label={`${senderName} 메시지 삭제`} onClick={() => onDelete(message.id)} className="absolute -right-1 -top-3 flex min-h-12 min-w-12 items-center justify-center rounded-full text-baeruri-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="trash" size={15} /></button> : null}
        </div>
        <p className={`mt-0.5 w-fit max-w-full whitespace-pre-wrap break-words rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-5 ${announcement ? "bg-baeruri-pink-soft text-baeruri-text" : message.is_deleted ? "border border-baeruri-border bg-baeruri-background italic text-baeruri-muted" : "bg-baeruri-background text-baeruri-text"}`}>{message.is_deleted ? "삭제된 메시지입니다." : message.body}</p>
      </div>
    </li>
  );
}

function ChatLoading() {
  return <div role="status" className="space-y-3 py-4"><p className="text-sm text-baeruri-secondary">채팅을 불러오고 있어요.</p>{[1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-[20px] bg-baeruri-background motion-reduce:animate-none" />)}</div>;
}
function ChatUnavailable({ reason, error, onRetry }) {
  const expired = reason === "chat_expired";
  return <section aria-labelledby="chat-unavailable-title" className="rounded-[20px] border border-baeruri-border bg-white p-5"><h2 id="chat-unavailable-title" className="font-baeruri-display text-xl">{expired ? "채팅 보관이 종료됐어요" : "채팅방을 이용할 수 없어요"}</h2><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{getMeetingChatUnavailableMessage(reason, error)}</p><Button type="button" variant="outline" onClick={onRetry} className="mt-4 w-full">다시 시도</Button></section>;
}
function ChatEmpty({ readOnly }) { return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">아직 메시지가 없어요</p><p className="mt-2 text-sm text-baeruri-secondary">{readOnly ? "보관된 채팅 메시지가 없습니다." : "정모 안내나 참가자 대화를 시작해보세요."}</p></div>; }
function StatusPanel({ text, tone, action, onAction }) {
  const color = tone === "error" ? "bg-rose-50 text-rose-700" : tone === "warning" ? "bg-baeruri-yellow text-amber-900" : "bg-baeruri-background text-baeruri-secondary";
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-sm leading-6 ${color}`}><p>{text}</p>{action ? <button type="button" onClick={onAction} className="mt-2 min-h-12 font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{action}</button> : null}</div>;
}
function formatMessageTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "시간 확인 중" : date.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
