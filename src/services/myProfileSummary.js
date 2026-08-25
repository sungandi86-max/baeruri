import { supabase } from "../lib/supabase";
import { fetchMeetingAttendance } from "./attendance";
import { fetchSaturdayMeetings } from "./meetings";

const FORMAL_MEMBER_TYPES = new Set(["sponsor", "non_sponsor", "스폰", "미스폰"]);

export async function loadMyProfileMonthlySummary({ member, billingMonth }) {
  const normalizedMonth = normalizeBillingMonth(billingMonth);
  if (!member?.supabaseMember || !isFormalMember(member) || !normalizedMonth) {
    return buildMemberMonthlySummary({ member, billingMonth: normalizedMonth });
  }

  const [year, month] = normalizedMonth.split("-").map(Number);
  const memberId = member.supabaseMember.id;
  const meetings = (await fetchSaturdayMeetings()).filter((meeting) => isDateInMonth(meeting.date, normalizedMonth));
  const meetingIds = meetings.map((meeting) => String(meeting.id)).filter(Boolean);
  const [meetingAttendanceRows, monthlyPayment] = await Promise.all([
    fetchMeetingAttendance(meetingIds),
    fetchOwnMonthlyFeePayment({ memberId, year, month }),
  ]);
  const attendanceRows = projectOwnAttendanceRows({ rows: meetingAttendanceRows, memberId });

  return buildMemberMonthlySummary({ member, billingMonth: normalizedMonth, meetings, attendanceRows, feeWorkspace: { payments: monthlyPayment ? [monthlyPayment] : [] } });
}

export function projectOwnAttendanceRows({ rows = [], memberId }) {
  const ownMemberId = String(memberId || "");
  if (!ownMemberId) return [];
  return rows.filter((row) => String(row.member_id || row.memberId) === ownMemberId);
}

export function buildMemberMonthlySummary({
  member,
  billingMonth,
  meetings = [],
  attendanceRows = [],
  feeWorkspace = { payments: [], settings: null, members: [] },
}) {
  const normalizedMonth = normalizeBillingMonth(billingMonth);
  const relevant = Boolean(member && isFormalMember(member) && normalizedMonth);
  const memberId = String(member?.supabaseMember?.id || member?.id || "");
  const monthlyMeetings = meetings.filter((meeting) => isDateInMonth(meeting.date || meeting.meeting_date, normalizedMonth));
  const meetingById = new Map(monthlyMeetings.map((meeting) => [String(meeting.id), meeting]));
  const ownRows = attendanceRows
    .filter((row) => String(row.member_id || row.memberId) === memberId)
    .filter((row) => {
      const meetingId = String(row.meeting_id || row.meetingId || "");
      if (meetingById.has(meetingId)) return true;
      const rowDate = row.meeting_date || row.meetingDate || row.date;
      return Boolean(rowDate && isDateInMonth(rowDate, normalizedMonth));
    });
  const attendingRows = ownRows.filter((row) => row.attendance_type === "attending" || row.attendanceType === "attending");
  const checkedInRows = attendingRows.filter((row) => Boolean(row.checked_in || row.checkedIn));
  const absences = ownRows
    .filter((row) => row.attendance_type === "absent" || row.attendanceType === "absent")
    .map((row) => {
      const meeting = meetingById.get(String(row.meeting_id || row.meetingId));
      return {
        id: String(row.id || `${row.meeting_id || row.meetingId}-${memberId}`),
        date: meeting?.date || meeting?.meeting_date || "",
        title: meeting?.title || (meeting?.date ? `${meeting.date} 정모` : "정모"),
        reason: String(row.absence_reason || row.absenceReason || "").trim() || "사유 미기록",
      };
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const monthlyPayment = (feeWorkspace.payments || []).find((payment) => (
    String(payment.member_id || payment.memberId) === memberId
    && payment.payment_type !== "guest"
    && Number(payment.payment_year) === Number(normalizedMonth.slice(0, 4))
    && Number(payment.payment_month) === Number(normalizedMonth.slice(5, 7))
  ));

  return {
    relevant,
    billingMonth: normalizedMonth,
    meetingCount: monthlyMeetings.length,
    attendanceCount: attendingRows.length,
    checkedInCount: checkedInRows.length,
    absenceCount: absences.length,
    absences,
    fee: {
      hasRecord: Boolean(monthlyPayment),
      paid: Boolean(monthlyPayment?.paid),
      amount: Number(monthlyPayment?.amount || 0),
      paidAt: monthlyPayment?.paid_at || "",
    },
  };
}

export function deriveAgeFromBirthDate(birthDate, today = new Date()) {
  const value = String(birthDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const birth = new Date(year, month - 1, day);
  if (
    Number.isNaN(birth.getTime())
    || birth.getFullYear() !== year
    || birth.getMonth() !== month - 1
    || birth.getDate() !== day
    || birth > today
  ) return null;
  let age = today.getFullYear() - year;
  const birthdayThisYear = new Date(today.getFullYear(), month - 1, day);
  if (today < birthdayThisYear) age -= 1;
  return age >= 0 ? age : null;
}

export function normalizeBillingMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || "")) ? String(value) : "";
}

export function isFormalMember(member) {
  return FORMAL_MEMBER_TYPES.has(member?.supabaseMember?.member_type) || FORMAL_MEMBER_TYPES.has(member?.memberType);
}

async function fetchOwnMonthlyFeePayment({ memberId, year, month }) {
  if (!supabase || !memberId) return null;
  const { data, error } = await supabase
    .from("fee_payments")
    .select("id, member_id, payment_type, payment_year, payment_month, amount, paid, paid_at, created_at, updated_at")
    .eq("member_id", memberId)
    .eq("payment_year", year)
    .eq("payment_month", month)
    .neq("payment_type", "guest")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

function isDateInMonth(dateText, billingMonth) {
  return Boolean(normalizeBillingMonth(billingMonth) && String(dateText || "").startsWith(billingMonth));
}
