import React, { useEffect, useRef, useState } from "react";
import { useMeetingChat } from "../../hooks/useMeetingChat";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { applySuccessfulMeetingChatRetry, getMeetingChatUnavailableMessage } from "./meetingChatUiState";

export function MeetingChatRoom({ meetingId, authUserId, canManage = false, title = "정모 채팅방" }) {
  const chat = useMeetingChat({ meetingId, authUserId, enabled: Boolean(meetingId && authUserId) });
  const [body, setBody] = useState("");
  const [announcement, setAnnouncement] = useState(false);
  const inputRef = useRef(null);
  const headingRef = useRef(null);
  const lastReadRef = useRef("");

  const latest = chat.messages.at(-1);
  useEffect(() => {
    lastReadRef.current = "";
  }, [meetingId, authUserId]);

  useEffect(() => {
    if (!latest?.created_at || latest.created_at === lastReadRef.current || !chat.access.can_read) return;
    lastReadRef.current = latest.created_at;
    void chat.markRead(latest.created_at);
  }, [chat, latest?.created_at]);

  async function submitMessage() {
    const value = body.trim();
    if (!value || chat.sending || !chat.access.can_write) return;
    const result = await chat.send(value, announcement ? "announcement" : "message");
    if (result.ok) {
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
    <section aria-labelledby="meeting-chat-title" className="pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div className="border-b border-baeruri-border pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">참석 확정자 전용</p>
            <h2 id="meeting-chat-title" ref={headingRef} tabIndex="-1" className="font-baeruri-display mt-1 text-[23px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{title}</h2>
          </div>
          {chat.unread > 0 ? <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-bold tabular-nums text-baeruri-pink">새 메시지 {chat.unread > 99 ? "99+" : chat.unread}</span> : null}
        </div>
        <p className="mt-2 text-sm leading-6 text-baeruri-secondary">참석이 취소되면 채팅 접근도 즉시 종료됩니다.</p>
      </div>

      <div aria-live="polite" className="mt-4 space-y-3">
        {connectionProblem ? (
          <StatusPanel tone="warning" text={chat.realtime === "connecting" ? "채팅을 연결하고 있어요." : "실시간 연결이 끊겼어요. 최신 메시지를 다시 확인해주세요."} action="다시 시도" onAction={chat.refresh} />
        ) : null}
        {chat.error ? <StatusPanel tone="error" text={chat.error} action="다시 시도" onAction={chat.refresh} /> : null}
        {readOnly ? <StatusPanel tone="neutral" text="종료된 정모입니다. 채팅 기록은 종료 후 24시간까지 확인할 수 있어요." /> : null}
      </div>

      <div className="mt-5">
        {chat.messages.length ? (
          <>
            {chat.hasMore ? <Button type="button" variant="outline" onClick={chat.loadOlder} className="w-full">이전 메시지 보기</Button> : null}
            <ol className="mt-4 space-y-3 pb-48" aria-label="채팅 메시지">
              {chat.messages.map((message) => (
                <ChatMessage key={message.id} message={message} canDelete={canManage && !message.is_deleted} onDelete={deleteMessage} />
              ))}
            </ol>
          </>
        ) : <ChatEmpty readOnly={readOnly} />}
      </div>

      {!readOnly ? (
        <div className="sticky bottom-0 mt-5 border-t border-baeruri-border bg-baeruri-background pt-4 pb-[env(safe-area-inset-bottom)]">
          {canManage ? (
            <label className="mb-3 flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary">
              <input type="checkbox" checked={announcement} onChange={(event) => setAnnouncement(event.target.checked)} className="h-5 w-5 accent-baeruri-pink" />
              <Icon name="megaphone" size={18} /> 공지로 보내기
            </label>
          ) : null}
          <label htmlFor="meeting-chat-body" className="mb-2 block text-sm font-semibold text-baeruri-text">메시지</label>
          <textarea
            id="meeting-chat-body"
            ref={inputRef}
            value={body}
            maxLength={1000}
            rows={3}
            placeholder="정모 참가자에게 전할 내용을 입력하세요"
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void submitMessage(); }
            }}
            disabled={chat.sending}
            className="min-h-24 w-full resize-none rounded-2xl border border-baeruri-border bg-white px-4 py-3 text-base leading-6 outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-50"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs tabular-nums text-baeruri-muted">{body.length}/1000</span>
            <div className="flex gap-2">
              {chat.retryPending ? <Button type="button" variant="outline" disabled={chat.sending} onClick={retryMessage}>전송 재시도</Button> : null}
              <Button type="button" disabled={chat.sending || !body.trim()} onClick={submitMessage}>{chat.sending ? "전송 중" : announcement ? "공지 보내기" : "메시지 보내기"}</Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ChatMessage({ message, canDelete, onDelete }) {
  const announcement = message.message_kind === "announcement";
  return (
    <li className={`rounded-[20px] border p-4 ${announcement ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {announcement ? <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-baeruri-pink">운영진 공지</span> : null}
            <strong className="break-all text-sm">{message.sender_display_name || "참가자"}</strong>
          </div>
          <time className="mt-1 block text-xs text-baeruri-muted">{formatMessageTime(message.created_at)}</time>
        </div>
        {canDelete ? <button type="button" aria-label={`${message.sender_display_name || "참가자"} 메시지 삭제`} onClick={() => onDelete(message.id)} className="flex min-h-12 min-w-12 items-center justify-center rounded-full text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="trash" size={18} /></button> : null}
      </div>
      <p className={`mt-3 whitespace-pre-wrap break-words text-sm leading-6 ${message.is_deleted ? "italic text-baeruri-muted" : "text-baeruri-text"}`}>{message.is_deleted ? "삭제된 메시지입니다." : message.body}</p>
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
