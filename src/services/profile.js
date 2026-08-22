import { supabase } from "../lib/supabase";

export async function updateMyProfile({ name, birthDate, gender, level, avatarPath = null }) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("update_my_profile", {
    target_name: name,
    target_birth_date: birthDate,
    target_gender: gender,
    target_level: level,
    target_avatar_path: avatarPath,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
