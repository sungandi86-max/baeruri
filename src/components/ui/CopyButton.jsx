import React, { useState } from "react";
import { Button } from "./Button";
import { useToast } from "../../hooks/useToast";

export function CopyButton({ text, children = "복사" }) {
  const [copied, setCopied] = useState(false);
  const showToast = useToast();
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopied(true);
    showToast("복사 완료", "green");
    setTimeout(() => setCopied(false), 1200);
  };
  return <Button onClick={handleCopy} className="rounded-full bg-slate-950 text-white">{copied ? "복사 완료" : children}</Button>;
}
