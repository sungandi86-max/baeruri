import { supabase } from "../lib/supabase";

const PAYMENT_SELECT = `
  id, member_id, guest_id, meeting_id, payment_type, payment_year, payment_month,
  amount, paid, paid_at, note, created_at, updated_at,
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
    .select("id, member_id, meeting_id, payment_type, amount, paid, paid_at, note, created_at, updated_at")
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

  const paymentsPromise = supabase
    .from("fee_payments")
    .select(PAYMENT_SELECT)
    .eq("payment_year", year)
    .eq("payment_month", month)
    .order("created_at", { ascending: false });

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

export async function saveFeePayment({ payment, member, year, month, amount, paid, note = "" }) {
  const payload = {
    member_id: member.id,
    payment_type: member.member_type === "sponsor" ? "sponsor_monthly" : "non_sponsor_monthly",
    payment_year: year,
    payment_month: month,
    amount: Number(amount),
    paid: Boolean(paid),
    paid_at: paid ? new Date().toISOString() : null,
    note: note.trim() || null,
  };
  const query = payment?.id
    ? supabase.from("fee_payments").update(payload).eq("id", payment.id)
    : supabase.from("fee_payments").insert(payload);
  const { data, error } = await query.select(PAYMENT_SELECT).single();
  if (error) throw error;
  return data;
}
