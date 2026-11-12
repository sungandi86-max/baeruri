import React, { useEffect, useState } from "react";

export function Avatar({
  person = null,
  src = "",
  name = "",
  alt = "",
  width = 44,
  height = 44,
  className = "h-11 w-11 rounded-full",
  fallbackClassName = "bg-baeruri-pink-soft text-baeruri-pink",
}) {
  const imageSrc = resolveAvatarSource(person, src);
  const displayName = name || person?.name || person?.nick || "배";
  const imageAlt = alt || `${displayName} 프로필`;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageSrc]);

  if (imageSrc && !failed) {
    return (
      <img
        src={imageSrc}
        alt={imageAlt}
        width={width}
        height={height}
        onError={() => setFailed(true)}
        className={`${className} block shrink-0 object-cover`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={`${displayName} 기본 프로필`}
      className={`${className} flex shrink-0 items-center justify-center overflow-hidden text-sm font-bold ${fallbackClassName}`}
    >
      {String(displayName).trim().slice(0, 1) || "배"}
    </span>
  );
}

export function resolveAvatarSource(person, src = "") {
  const candidate = src || person?.profileImage || person?.avatarUrl || person?.imageUrl || person?.avatar || "";
  return typeof candidate === "string" ? candidate.trim() : "";
}
