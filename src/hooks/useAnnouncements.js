import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  archiveAnnouncement,
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncements,
  getPinnedAnnouncement,
  sortAnnouncements,
  updateAnnouncement,
} from "../services/announcements";
import { ANNOUNCEMENT_STATUS } from "../utils/announcements";

const LOAD_ERROR = "공지사항을 불러오지 못했어요. 잠시 후 다시 시도해주세요.";
const SAVE_ERROR = "공지사항을 저장하지 못했어요. 운영진 권한과 연결 상태를 확인해주세요.";
const ARCHIVE_ERROR = "공지사항을 보관 처리하지 못했어요. 운영진 권한을 확인해주세요.";
const DELETE_ERROR = "공지사항을 삭제하지 못했어요. 운영진 권한과 연결 상태를 확인해주세요.";

export function useAnnouncements({ enabled = true, isStaff = false } = {}) {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mutationErrorMessage, setMutationErrorMessage] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!enabled) {
      setAnnouncements([]);
      setLoading(false);
      setErrorMessage("");
      setMutationErrorMessage("");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const rows = await fetchAnnouncements({ includeArchived: isStaff });
      if (currentRequestId === requestId.current) {
        setAnnouncements(rows);
        setMutationErrorMessage("");
      }
      return rows;
    } catch {
      if (currentRequestId === requestId.current) {
        setAnnouncements([]);
        setErrorMessage(LOAD_ERROR);
      }
      return [];
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [enabled, isStaff]);

  const runMutation = useCallback(async (mutation, errorMessage) => {
    setSaving(true);
    setMutationErrorMessage("");
    try {
      const row = await mutation();
      await refresh();
      return row;
    } catch (error) {
      setMutationErrorMessage(errorMessage);
      throw error;
    } finally {
      setSaving(false);
    }
  }, [refresh]);

  const create = useCallback((form) => (
    runMutation(() => createAnnouncement(form), SAVE_ERROR)
  ), [runMutation]);

  const update = useCallback((announcementId, form) => (
    runMutation(() => updateAnnouncement(announcementId, form), SAVE_ERROR)
  ), [runMutation]);

  const archive = useCallback((announcementId) => (
    runMutation(() => archiveAnnouncement(announcementId), ARCHIVE_ERROR)
  ), [runMutation]);

  const remove = useCallback((announcementId) => (
    runMutation(() => deleteAnnouncement(announcementId), DELETE_ERROR)
  ), [runMutation]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    const refreshOnFocus = () => { void refresh(); };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshOnFocus();
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [enabled, refresh]);

  const sortedAnnouncements = useMemo(
    () => sortAnnouncements(announcements),
    [announcements],
  );
  const publishedAnnouncements = useMemo(
    () => sortedAnnouncements.filter((announcement) => announcement.status === ANNOUNCEMENT_STATUS.published),
    [sortedAnnouncements],
  );
  const pinnedAnnouncement = useMemo(
    () => getPinnedAnnouncement(sortedAnnouncements),
    [sortedAnnouncements],
  );

  return {
    announcements: sortedAnnouncements,
    publishedAnnouncements,
    pinnedAnnouncement,
    loading,
    saving,
    errorMessage,
    mutationErrorMessage,
    refresh,
    create,
    update,
    archive,
    remove,
  };
}
