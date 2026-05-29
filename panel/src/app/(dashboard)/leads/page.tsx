"use client";

import { useEffect, useState } from "react";
import { get, patch } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Lead } from "@/types";

// Inline Select - shadcn select may not be installed, use native if needed
function NativeSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { label: string; value: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded border px-2 py-1 text-xs"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [filter, setFilter] = useState("");

  const loadLeads = () => {
    const q = filter ? `?sicaklik=${filter}` : "";
    get<Lead[]>(`/api/leads${q}`).then(setLeads);
  };

  useEffect(() => {
    loadLeads();
  }, [filter]);

  const updateLead = async (id: number, field: string, value: string) => {
    await patch(`/api/leads/${id}`, { [field]: value });
    loadLeads();
  };

  const sicaklikColor = (s: string) => {
    if (s === "sicak") return "destructive" as const;
    if (s === "ilik") return "default" as const;
    return "secondary" as const;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Musteriler</h1>
        <div className="flex gap-2">
          {["", "sicak", "ilik", "soguk"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1 text-xs ${
                filter === f ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700"
              }`}
            >
              {f || "Tumu"}
            </button>
          ))}
        </div>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Telefon</TableHead>
                <TableHead>Isim</TableHead>
                <TableHead>Sicaklik</TableHead>
                <TableHead>Aciliyet</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Son Temas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leads.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="font-mono text-sm">
                    {lead.whatsapp_no}
                  </TableCell>
                  <TableCell>{lead.isim || "-"}</TableCell>
                  <TableCell>
                    <Badge variant={sicaklikColor(lead.sicaklik)}>
                      {lead.sicaklik}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-bold">{lead.aciliyet_puani}</span>/100
                  </TableCell>
                  <TableCell>
                    <NativeSelect
                      value={lead.durum}
                      onChange={(v) => updateLead(lead.id, "durum", v)}
                      options={[
                        { label: "Yeni", value: "yeni" },
                        { label: "Aktif", value: "aktif" },
                        { label: "Insana Devredildi", value: "insana_devredildi" },
                        { label: "Kapandi", value: "kapandi" },
                      ]}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-gray-500">
                    {lead.son_temas
                      ? new Date(lead.son_temas).toLocaleString("tr-TR")
                      : "-"}
                  </TableCell>
                </TableRow>
              ))}
              {leads.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-400">
                    Henuz musteri yok
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
