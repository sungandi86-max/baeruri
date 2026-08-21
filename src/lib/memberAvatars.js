import { supabase } from "./supabase";

const AVATAR_BUCKET = "member-avatars";
const SIGNED_URL_SECONDS = 60 * 30;

export async function createMemberAvatarUrl(path) {
  if (!supabase || !path) return "";
  const { data, error } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data?.signedUrl || "";
}

export async function uploadMemberAvatar(userId, file) {
  if (!supabase) throw new Error("Supabase 연결 정보가 없습니다.");
  const extension = getFileExtension(file);
  const uniqueFileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const path = `${userId}/${uniqueFileName}`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function removeMemberAvatar(path) {
  if (!supabase || !path) return;
  await supabase.storage.from(AVATAR_BUCKET).remove([path]);
}

function getFileExtension(file) {
  const byType = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  return byType[file.type] || "jpg";
}
