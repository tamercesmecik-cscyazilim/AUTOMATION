"use client";

import { useEffect, useState } from "react";
import { get, patch } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TenantSettings } from "@/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [karsilama, setKarsilama] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [urgencyThreshold, setUrgencyThreshold] = useState("80");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    get<TenantSettings>("/api/settings").then((s) => {
      setSettings(s);
      setKarsilama(s.karsilama_mesaji || "");
      if (s.calisma_saatleri) {
        setStartTime((s.calisma_saatleri as Record<string, string>).start || "09:00");
        setEndTime((s.calisma_saatleri as Record<string, string>).end || "18:00");
      }
      if (s.handoff_rules) {
        setUrgencyThreshold(
          String((s.handoff_rules as Record<string, number>).urgency_threshold || 80)
        );
      }
    });
  }, []);

  const handleSave = async () => {
    await patch("/api/settings", {
      karsilama_mesaji: karsilama,
      calisma_saatleri: {
        start: startTime,
        end: endTime,
        timezone: "Europe/Istanbul",
        days: [1, 2, 3, 4, 5],
      },
      handoff_rules: {
        urgency_threshold: Number(urgencyThreshold),
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (!settings) return <p className="text-gray-500">Yukleniyor...</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Bot Ayarlari</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Karsilama Mesaji</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={3}
            value={karsilama}
            onChange={(e) => setKarsilama(e.target.value)}
            placeholder="Merhaba! Size nasil yardimci olabilirim?"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Calisma Saatleri</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <div>
              <Label>Baslangic</Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <Label>Bitis</Label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Hafta ici (Pzt-Cum), Europe/Istanbul saat dilimi
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Insana Devretme Kurallari</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <Label>Aciliyet Esigi (0-100)</Label>
            <Input
              type="number"
              min={0}
              max={100}
              value={urgencyThreshold}
              onChange={(e) => setUrgencyThreshold(e.target.value)}
            />
            <p className="mt-1 text-xs text-gray-500">
              Bu puanin uzerindeki musteriler otomatik olarak insana devredilir
            </p>
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSave}>
        {saved ? "Kaydedildi!" : "Kaydet"}
      </Button>
    </div>
  );
}
