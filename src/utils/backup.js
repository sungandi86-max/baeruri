import { STORAGE_KEYS } from "../constants/storage";

export function exportLocalPrototype() {
  const backup = {};
  STORAGE_KEYS.forEach((key) => {
    try {
      backup[key] = JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      backup[key] = null;
    }
  });

  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `baeruri-backup-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importLocalPrototype(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const backup = JSON.parse(event.target.result);
      Object.entries(backup).forEach(([key, value]) => {
        if (STORAGE_KEYS.includes(key) && value !== null && value !== undefined) {
          localStorage.setItem(key, JSON.stringify(value));
        }
      });
      window.location.reload();
    } catch {
      alert("백업 파일을 불러오지 못했어요. JSON 파일인지 확인해주세요.");
    }
  };
  reader.readAsText(file);
}
