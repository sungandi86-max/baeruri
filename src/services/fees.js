import { supabase } from "../lib/supabase";

const PAYMENT_SELECT = `
  id, member_id, guest_id, guest_application_id, meeting_id, payment_type, payment_year, payment_month,
  amount, paid, paid_at, confirmed_by_member_id, note, created_at, updated_at,
  member:members!fee_payments_member_id_fkey(id, name, member_type, status, approval_status),
  meeting:saturday_meetings!fee_payments_meeting_id_fkey(id, meeting_date, title)
`;

export async function fetchFeeSetting(year, month) {
  const { data, error } = await supabase
    .from("fee_settings")
    .select("id, year, month, sponsor_monthly_fee, non_sponsor_monthly_fee, guest_fee, created_at, updated_at")
    .eq("year", year)
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function fetchMeetingGuestPayments(meetingId) {
  if (!supabase || !meetingId) return [];
  const { data, error } = await supabase
    .from("fee_payments")
    .select("id, member_id, guest_application_id, meeting_id, payment_type, amount, paid, paid_at, confirmed_by_member_id, note, created_at, updated_at")
    .eq("meeting_id", meetingId)
    .eq("payment_type", "guest")
    .order("created_at");
  if (error) throw error;
  return data || [];
}

export async function fetchFeeWorkspace({ year, month, currentMember, canManage }) {
  const settingsPromise = fetchFeeSetting(year, month).then((data) => ({ data, error: null })).catch((error) => ({ data: null, error }));

  let membersPromise;
  if (canManage) {
    membersPromise = supabase
      .from("members")
      .select("id, name, member_type, status, approval_status")
      .eq("approval_status", "approved")
      .eq("status", "active")
      .in("member_type", ["sponsor", "non_sponsor"])
      .order("name");
  } else {
    const row = currentMember?.supabaseMember;
    membersPromise = Promise.resolve({
      data: row && ["sponsor", "non_sponsor"].includes(row.member_type) ? [row] : [],
      error: null,
    });
  }

  let paymentsQuery = supabase
    .from("fee_payments")
    .select(PAYMENT_SELECT)
    .eq("payment_year", year)
    .eq("payment_month", month);
  if (!canManage) paymentsQuery = paymentsQuery.eq("member_id", currentMember.supabaseMember.id);
  const paymentsPromise = paymentsQuery.order("created_at", { ascending: false });

  const [settingsResult, membersResult, paymentsResult] = await Promise.all([settingsPromise, membersPromise, paymentsPromise]);
  const error = settingsResult.error || membersResult.error || paymentsResult.error;
  if (error) throw error;
  return {
    settings: settingsResult.data || null,
    members: membersResult.data || [],
    payments: paymentsResult.data || [],
  };
}

export async function saveFeeSettings({ id, year, month, sponsor, nonSponsor, guest }) {
  const payload = {
    year,
    month,
    sponsor_monthly_fee: Number(sponsor),
    non_sponsor_monthly_fee: Number(nonSponsor),
    guest_fee: Number(guest),
  };
  const query = id
    ? supabase.from("fee_settings").update(payload).eq("id", id)
    : supabase.from("fee_settings").insert(payload);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function ensureMonthlyFeePayment({ memberId, year, month }) {
  const { data, error } = await requireSupabase().rpc("ensure_monthly_fee_payment", {
    target_member_id: memberId,
    target_year: year,
    target_month: month,
  });
  if (error) throw error;
  return firstRow(data);
}

export async function setMonthlyFeePaid({ memberId, year, month, paid }) {
  const { data, error } = await requireSupabase().rpc("set_monthly_fee_paid", {
    target_member_id: memberId,
    target_year: year,
    target_month: month,
    target_paid: Boolean(paid),
  });
  if (error) throw error;
  return firstRow(data);
}

export async function sendMonthlyFeeNotification({ memberId, year, month, kind }) {
  const { data, error } = await requireSupabase().rpc("send_monthly_fee_notification", {
    target_member_id: memberId,
    target_year: year,
    target_month: month,
    notification_kind: kind,
  });
  if (error) throw error;
  return data;
}

export async function setGuestFeePaid({ guestApplicationId, paid }) {
  const { data, error } = await requireSupabase().rpc("set_guest_fee_paid", {
    target_guest_application_id: guestApplicationId,
    target_paid: Boolean(paid),
  });
  if (error) throw error;
  return firstRow(data);
}

function requireSupabase() {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  return supabase;
}

function firstRow(data) {
  return Array.isArray(data) ? data[0] || null : data;
}
