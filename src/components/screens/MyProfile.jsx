import React, { useEffect, useState } from "react";
import { useMyProfileMonthlySummary } from "../../hooks/useMyProfileMonthlySummary";
import {
  removeMemberAvatar,
  uploadMemberAvatar,
} from "../../lib/memberAvatars";
import { updateMyProfile } from "../../services/profile";
import { deriveAgeFromBirthDate } from "../../services/myProfileSummary";
import { isValidBirthDate } from "../../utils/identity";
import { PushNotificationCard } from "../ui/PushNotificationCard";
import { QaPreviewSwitcher } from "../ui/QaPreviewSwitcher";
import { AttendanceDetails, FeeDetails } from "./myProfile/ProfileDetailViews";
import { ProfileEditForm } from "./myProfile/ProfileEditForm";
import {
  GuestProfileNotice,
  ProfileManagementLinks,
} from "./myProfile/ProfileAccessSections";
import { ProfileOverview } from "./myProfile/ProfileOverview";
import {
  ProfileHeader,
  getGenderLabel,
  getInitialForm,
  getMemberTypeLabel,
  getRoleLabel,
  rejectPhoto,
} from "./myProfile/profilePresentation";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
const EMPTY_MONTHLY_MEETINGS = [];
const EMPTY_MONTHLY_ATTENDANCE_ROWS = [];
const EMPTY_PERMISSIONS = Object.freeze({
  memberManage: false,
  attendanceManage: false,
  feeManage: false,
  guestPaymentManage: false,
});
const VIEW_TITLES = Object.freeze({
  overview: ["내 계정", "마이페이지", "내 정보와 활동을 간단히 확인하세요."],
  profile: [
    "내 정보",
    "내 프로필 수정",
    "팀원에게 보이는 기본 정보를 관리합니다.",
  ],
  attendance: [
    "내 활동",
    "출석·불참 내역",
    "월별 참석 기록과 불참 사유를 확인합니다.",
  ],
  fees: ["내 회비", "회비 내역", "월별 납부 상태를 확인합니다."],
  notifications: [
    "내 설정",
    "알림 설정",
    "게임과 중요 공지 알림을 관리합니다.",
  ],
  guest: ["게스트", "게스트 이용 안내", "모집과 신청 상태를 확인합니다."],
  management: ["운영진", "운영 관리", "현재 권한으로 접근 가능한 업무입니다."],
  qa: [
    "QA 테스트",
    "마이페이지 미리보기",
    "사용자 유형별 마이페이지를 확인합니다.",
  ],
});

export function MyProfile({
  member,
  onSaved,
  onBack,
  onSignOut = null,
  initialBillingMonth = "",
  monthlyMeetings = EMPTY_MONTHLY_MEETINGS,
  monthlyAttendanceRows = EMPTY_MONTHLY_ATTENDANCE_ROWS,
  monthlyFeeWorkspace = null,
  permissions = EMPTY_PERMISSIONS,
  currentRoles = [],
  onNavigate = null,
  qaPreview = null,
}) {
  const [view, setView] = useState("overview");
  const [form, setForm] = useState(() => getInitialForm(member));
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const monthly = useMyProfileMonthlySummary({
    member,
    initialBillingMonth,
    meetings: monthlyMeetings,
    attendanceRows: monthlyAttendanceRows,
    feeWorkspace: monthlyFeeWorkspace,
  });

  useEffect(() => setForm(getInitialForm(member)), [member]);
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const selectPhoto = (event) => {
    const file = event.target.files?.[0] || null;
    setErrorMessage("");
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type))
      return rejectPhoto(
        event,
        "JPG, PNG 또는 WebP 사진을 선택해주세요.",
        setErrorMessage,
      );
    if (file.size > MAX_AVATAR_BYTES)
      return rejectPhoto(
        event,
        "사진은 8MB 이하로 선택해주세요.",
        setErrorMessage,
      );
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhoto(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (
      !name ||
      !isValidBirthDate(form.birthDate) ||
      !["female", "male"].includes(form.gender) ||
      !form.level
    ) {
      setErrorMessage("실명, 생년월일, 성별과 급수를 모두 확인해주세요.");
      return;
    }
    setSaving(true);
    setFeedback("");
    setErrorMessage("");
    let uploadedPath = "";
    try {
      if (photo)
        uploadedPath = await uploadMemberAvatar(member.authUserId, photo);
      await updateMyProfile({
        ...form,
        name,
        avatarPath: uploadedPath || member.avatarPath || null,
      });
      if (
        uploadedPath &&
        member.avatarPath &&
        member.avatarPath !== uploadedPath
      )
        await removeMemberAvatar(member.avatarPath);
      setPhoto(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl("");
      await onSaved?.();
      setFeedback("프로필 정보를 저장했어요.");
    } catch {
      if (uploadedPath) await removeMemberAvatar(uploadedPath);
      setErrorMessage("프로필을 저장하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  const image = previewUrl || member.profileImage || member.avatarUrl || "";
  const memberType = getMemberTypeLabel(member);
  const age = deriveAgeFromBirthDate(
    member?.birthDate || member?.supabaseMember?.birth_date,
  );
  const role = getRoleLabel(member, currentRoles);
  const title = VIEW_TITLES[view] || VIEW_TITLES.overview;
  const closeView = view === "overview" ? onBack : () => setView("overview");
  const openQaProfile = (mode) => {
    qaPreview?.onOpenProfile?.(mode);
    setView("overview");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <ProfileHeader
        eyebrow={title[0]}
        title={title[1]}
        description={title[2]}
        onBack={closeView}
      />
      {view === "overview" ? (
        <ProfileOverview
          member={member}
          image={image}
          memberType={memberType}
          genderLabel={getGenderLabel(member)}
          age={age}
          role={role}
          monthly={monthly}
          currentRoles={currentRoles}
          onOpen={setView}
          onSignOut={onSignOut}
          hasQaPreview={Boolean(qaPreview)}
        />
      ) : null}
      {view === "profile" ? (
        <ProfileEditForm
          member={member}
          image={image}
          photo={photo}
          form={form}
          saving={saving}
          feedback={feedback}
          errorMessage={errorMessage}
          onSelectPhoto={selectPhoto}
          onChange={(field, value) =>
            setForm((current) => ({ ...current, [field]: value }))
          }
          onSubmit={submit}
          onNavigate={onNavigate}
        />
      ) : null}
      {view === "attendance" ? <AttendanceDetails monthly={monthly} /> : null}
      {view === "fees" ? <FeeDetails monthly={monthly} /> : null}
      {view === "notifications" ? (
        <PushNotificationCard memberId={member?.id} />
      ) : null}
      {view === "guest" ? <GuestProfileNotice onNavigate={onNavigate} /> : null}
      {view === "management" ? (
        <ProfileManagementLinks
          member={member}
          permissions={permissions}
          currentRoles={currentRoles}
          onNavigate={onNavigate}
        />
      ) : null}
      {view === "qa" && qaPreview ? (
        <QaPreviewSwitcher
          {...qaPreview}
          onOpenProfile={openQaProfile}
          profileOnly
        />
      ) : null}
    </div>
  );
}
