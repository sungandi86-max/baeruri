import React from "react";

export function BrandLogo({ size = "mobile" }) {
  return (
    <span className={`baeruri-logo-crop ${size === "desktop" ? "baeruri-logo-crop-desktop" : ""}`}>
      <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" width="800" height="800" />
    </span>
  );
}
