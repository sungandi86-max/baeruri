import React, { useEffect, useMemo, useState } from "react";
import { ANNOUNCEMENT_STATUS, formatAnnouncementDate } from "../../utils/announcements";
import { AnnouncementDetail, UnavailableAnnouncement } from "../announcements/AnnouncementDetail";
import { AnnouncementDeleteDialog } from "../announcements/AnnouncementDeleteDialog";
import { AnnouncementFormDialog } from "../announcements/AnnouncementFormDialog";
import { AnnouncementList } from "../announcements/AnnouncementList";
import { Icon } from "../ui/Icon";

export function Announcements({
  directory,
  meetings = [],
  members = [],
  canManage = false,
  initialAnnouncementId = null,
  initialCreateRequested = false,
  onInitialAnnouncementHandled,
  onInitialCreateHandled,
  onBackHome,
}) {
  const [filter, setFilter] = useState(ANNOUNCEMENT_STATUS.published);
  const [selectedId, setSelectedId] = useState(null);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [creating, setCreating] = useState(false);
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (!initialAnnouncementId) return;
    setSelectedId(initialAnnouncementId);
    onInitialAnnouncementHandled?.();
  }, [initialAnnouncementId, onInitialAnnouncementHandled]);

  useEffect(() => {
    if (!initialCreateRequested) return;
    if (canManage) {
      setSelectedId(null);
      setEditingAnnouncement(null);
      setCreating(true);
    }
    onInitialCreateHandled?.();
  }, [canManage, initialCreateRequested, onInitialCreateHandled]);

  const visibleAnnouncements = useMemo(() => {
    if (!canManage) return directory.publishedAnnouncements || [];
    if (filter === "all") return directory.announcements;
    return directory.announcements.filter((announcement) => announcement.status === filter);
  }, [canManage, directory.announcements, directory.publishedAnnouncements, filter]);

  const selectedAnnouncement = useMemo(() => (
    selectedId ? directory.announcements.find((announcement) => String(announcement.id) === String(selectedId)) || null : null
  ), [directory.announcements, selectedId]);

  const memberNames = useMemo(() => {
    const names = new Map();
    members.forEach((member) => {
      names.set(String(member.id), member.name || member.nickname || member.nick || "운영진");
    });
    directory.announcements.forEach((announcement) => {
      if (announcement.author?.id) {
        names.set(String(announcement.author.id), announcement.author.name || announcement.author.nickname || "운영진");
      }
    });
    return names;
  }, [directory.announcements, members]);

  const meetingLabels = useMemo(() => {
    const labels = new Map();
    meetings.forEach((meeting) => {
      labels.set(String(meeting.id), [meeting.date || meeting.meeting_date, meeting.title || "정모", meeting.location || meeting.place].filter(Boolean).join(" · "));
    });
    directory.announcements.forEach((announcement) => {
      if (announcement.meeting?.id) {
        labels.set(String(announcement.meeting.id), [
          formatAnnouncementDate(announcement.meeting.meeting_date),
          announcement.meeting.title || "정모",
          announcement.meeting.location || announcement.meeting.place,
        ].filter(Boolean).join(" · "));
      }
    });
    return labels;
  }, [directory.announcements, meetings]);

  const getAuthorName = (memberId) => memberNames.get(String(memberId)) || "운영진";
  const getMeetingLabel = (meetingId) => meetingLabels.get(String(meetingId)) || "연결 정모";

  const createAnnouncement = async (form) => {
    const row = await directory.create(form);
    setSuccessMessage("");
    setCreating(false);
    setSelectedId(row?.id || null);
  };

  const updateAnnouncement = async (form) => {
    const row = await directory.update(form.id, form);
    setSuccessMessage("");
    setEditingAnnouncement(null);
    setSelectedId(row?.id || form.id || null);
  };

  const archiveAnnouncement = async () => {
    if (!selectedAnnouncement) return;
    if (!window.confirm("이 공지를 보관 처리할까요? 일반 회원에게는 더 이상 보이지 않습니다.")) return;
    const row = await directory.archive(selectedAnnouncement.id);
    setSuccessMessage("");
    setSelectedId(row?.id || selectedAnnouncement.id);
  };

  const deleteAnnouncement = async () => {
    if (!selectedAnnouncement) return;
    await directory.remove(selectedAnnouncement.id);
    setDeleteRequested(false);
    setEditingAnnouncement(null);
    setSelectedId(null);
    setSuccessMessage("공지를 삭제했어요.");
  };

  const confirmDelete = () => {
    void deleteAnnouncement().catch((error) => {
      if (error instanceof Error || (error && typeof error === "object")) return;
      throw error;
    });
  };

  return (
    <section aria-labelledby="announcements-title" className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">공식 안내</p>
          <h1 id="announcements-title" className="font-baeruri-display mt-1 text-[24px]">공지사항</h1>
          <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">모임 운영진이 전하는 안내를 나중에도 다시 확인할 수 있어요.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selectedId ? (
            <button type="button" onClick={() => setSelectedId(null)} className="flex min-h-12 items-center gap-2 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary">
              <Icon name="chevronLeft" size={18} />목록
            </button>
          ) : null}
          {canManage ? (
            <button type="button" onClick={() => setCreating(true)} className="flex min-h-12 items-center gap-2 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">
              <Icon name="plus" size={18} />공지 작성
            </button>
          ) : null}
        </div>
      </div>

      {directory.errorMessage || directory.mutationErrorMessage ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          <span className="break-keep">{directory.mutationErrorMessage || directory.errorMessage}</span>
          <button type="button" onClick={directory.refresh} className="min-h-12 rounded-2xl px-3 underline underline-offset-4">다시 시도</button>
        </div>
      ) : null}
      {successMessage ? <p role="status" className="rounded-2xl bg-baeruri-mint px-4 py-3 text-sm font-semibold text-emerald-800">{successMessage}</p> : null}

      {selectedId ? (
        directory.loading ? (
          <section className="baeruri-panel p-6" aria-live="polite">
            <p className="text-sm font-semibold text-baeruri-secondary">공지사항을 불러오고 있어요.</p>
          </section>
        ) : selectedAnnouncement ? (
          <AnnouncementDetail
            announcement={selectedAnnouncement}
            canManage={canManage}
            saving={directory.saving}
            onEdit={() => setEditingAnnouncement(selectedAnnouncement)}
            onArchive={archiveAnnouncement}
            onDelete={() => setDeleteRequested(true)}
            getAuthorName={getAuthorName}
            getMeetingLabel={getMeetingLabel}
          />
        ) : (
          <UnavailableAnnouncement canManage={canManage} onBack={() => setSelectedId(null)} onHome={onBackHome} />
        )
      ) : (
        <AnnouncementList
          announcements={visibleAnnouncements}
          loading={directory.loading}
          canManage={canManage}
          filter={filter}
          onFilterChange={setFilter}
          onOpen={(announcement) => setSelectedId(announcement.id)}
          getAuthorName={getAuthorName}
          getMeetingLabel={getMeetingLabel}
        />
      )}

      {creating ? (
        <AnnouncementFormDialog
          events={meetings}
          saving={directory.saving}
          errorMessage={directory.mutationErrorMessage}
          onClose={() => setCreating(false)}
          onSubmit={createAnnouncement}
        />
      ) : null}
      {editingAnnouncement ? (
        <AnnouncementFormDialog
          announcement={editingAnnouncement}
          events={meetings}
          saving={directory.saving}
          errorMessage={directory.mutationErrorMessage}
          onClose={() => setEditingAnnouncement(null)}
          onSubmit={updateAnnouncement}
        />
      ) : null}
      {deleteRequested && selectedAnnouncement ? (
        <AnnouncementDeleteDialog
          announcement={selectedAnnouncement}
          saving={directory.saving}
          errorMessage={directory.mutationErrorMessage}
          onCancel={() => setDeleteRequested(false)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </section>
  );
}
