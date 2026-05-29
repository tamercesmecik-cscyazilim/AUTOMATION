"use client";

import { useEffect, useState } from "react";
import { get } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Flame, MessageSquare, Bot } from "lucide-react";
import type { DashboardStats } from "@/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    get<DashboardStats>("/api/dashboard/stats").then(setStats);
  }, []);

  if (!stats) {
    return <p className="text-gray-500">Yukleniyor...</p>;
  }

  const cards = [
    { title: "Toplam Musteri", value: stats.total_leads, icon: Users },
    { title: "Sicak Musteriler", value: stats.hot_leads, icon: Flame },
    { title: "Bugunun Konusmalari", value: stats.today_conversations, icon: MessageSquare },
    { title: "Bot Cozum Orani", value: `%${stats.bot_resolution_rate}`, icon: Bot },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-500">
                  {card.title}
                </CardTitle>
                <Icon className="h-4 w-4 text-gray-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{card.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
