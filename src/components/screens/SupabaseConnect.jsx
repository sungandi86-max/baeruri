import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { CopyButton } from "../ui/CopyButton";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function SupabaseConnect() {
  const showToast = useToast();
  const [settings, setSettings] = useLocalStorageState("funcock-supabase-settings", {
    url: "",
    anonKey: "",
    connected: false,
  });
  const [form, setForm] = useState({ url: settings.url || "", anonKey: settings.anonKey || "" });

  const save = () => {
    if (!form.url.trim() || !form.anonKey.trim()) {
      showToast("URL과 publishable key를 입력해주세요", "amber");
      return;
    }
    setSettings({ url: form.url.trim(), anonKey: form.anonKey.trim(), connected: true });
    showToast("Supabase 설정 저장 완료", "green");
  };

  const clear = () => {
    setSettings({ url: "", anonKey: "", connected: false });
    setForm({ url: "", anonKey: "" });
    showToast("Supabase 설정을 삭제했습니다", "amber");
  };

  const envText = [`VITE_SUPABASE_URL=${settings.url || "https://your-project.supabase.co"}`, `VITE_SUPABASE_PUBLISHABLE_KEY=${settings.anonKey || "your-publishable-key"}`].join(String.fromCharCode(10));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon="🔗" label="연결 상태" value={settings.connected ? "저장됨" : "미설정"} sub="로컬 설정 기준" />
        <StatCard icon="🗄️" label="DB 방식" value="Supabase" sub="Postgres 기반" />
        <StatCard icon="🛡️" label="Key 유형" value="publishable" sub="브라우저용 공개 키" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">Supabase 연결</p>
              <h3 className="text-xl font-black">외부 DB 연결 설정</h3>
              <p className="mt-2 text-sm text-slate-500">실제 배포 시 로컬 저장 데이터를 Supabase DB로 옮기기 위한 설정 화면입니다.</p>
            </div>
            <Badge tone={settings.connected ? "green" : "amber"}>{settings.connected ? "설정 저장됨" : "미설정"}</Badge>
          </div>

          <div className="mt-6 space-y-3">
            <input value={form.url} onChange={(e) => setForm((p) => ({ ...p, url: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="Supabase Project URL" />
            <input value={form.anonKey} onChange={(e) => setForm((p) => ({ ...p, anonKey: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="Supabase publishable key" />
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} className="rounded-full bg-slate-950 text-white">저장</Button>
              <Button onClick={clear} variant="outline" className="rounded-full">삭제</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-black">환경변수 예시</h3>
            <CopyButton text={envText}>복사</CopyButton>
          </div>
          <pre className="whitespace-pre-wrap rounded-2xl bg-slate-950 p-5 text-sm leading-7 text-white">{envText}</pre>
        </CardContent>
      </Card>
    </div>
  );
}
