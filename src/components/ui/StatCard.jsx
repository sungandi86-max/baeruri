import React from "react";
import { Card, CardContent } from "./Card";

export function StatCard({ icon, label, value, sub }) {
  return (
    <Card className="rounded-3xl border-slate-100 shadow-sm">
      <CardContent className="p-5">
        <div className="text-2xl">{icon}</div>
        <p className="mt-3 text-xs font-bold text-slate-400">{label}</p>
        <p className="mt-1 text-2xl font-black text-slate-950">{value}</p>
        <p className="mt-1 text-xs text-slate-400">{sub}</p>
      </CardContent>
    </Card>
  );
}
