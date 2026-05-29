"use client";

import { useEffect, useState } from "react";
import { get, post } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, UserCheck, Bot } from "lucide-react";
import type { Conversation, Mesaj } from "@/types";

export default function InboxPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Mesaj[]>([]);
  const [newMsg, setNewMsg] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    get<Conversation[]>("/api/conversations").then(setConversations);
  }, []);

  useEffect(() => {
    if (selectedLeadId) {
      get<Mesaj[]>(`/api/conversations/${selectedLeadId}`).then(setMessages);
    }
  }, [selectedLeadId]);

  const sendMessage = async () => {
    if (!newMsg.trim() || !selectedLeadId) return;
    setSending(true);
    try {
      await post(`/api/conversations/${selectedLeadId}/send`, { text: newMsg });
      setNewMsg("");
      const updated = await get<Mesaj[]>(`/api/conversations/${selectedLeadId}`);
      setMessages(updated);
    } finally {
      setSending(false);
    }
  };

  const takeover = async (leadId: number) => {
    await post(`/api/conversations/${leadId}/takeover`);
    const updated = await get<Conversation[]>("/api/conversations");
    setConversations(updated);
  };

  const release = async (leadId: number) => {
    await post(`/api/conversations/${leadId}/release`);
    const updated = await get<Conversation[]>("/api/conversations");
    setConversations(updated);
  };

  const selectedConvo = conversations.find((c) => c.lead.id === selectedLeadId);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Gelen Kutusu</h1>
      <div className="grid h-[calc(100vh-12rem)] grid-cols-3 gap-4">
        {/* Conversation list */}
        <Card className="col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Konusmalar</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[calc(100vh-16rem)]">
              {conversations.map((c) => (
                <button
                  key={c.lead.id}
                  onClick={() => setSelectedLeadId(c.lead.id)}
                  className={`w-full border-b p-3 text-left transition-colors hover:bg-gray-50 ${
                    selectedLeadId === c.lead.id ? "bg-gray-100" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">
                      {c.lead.isim || c.lead.whatsapp_no}
                    </span>
                    <Badge
                      variant={
                        c.lead.sicaklik === "sicak"
                          ? "destructive"
                          : c.lead.sicaklik === "ilik"
                          ? "default"
                          : "secondary"
                      }
                    >
                      {c.lead.sicaklik}
                    </Badge>
                  </div>
                  {c.last_message && (
                    <p className="mt-1 truncate text-xs text-gray-500">
                      {c.last_message.icerik}
                    </p>
                  )}
                </button>
              ))}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Messages */}
        <Card className="col-span-2 flex flex-col">
          {selectedLeadId ? (
            <>
              <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                <div>
                  <CardTitle className="text-sm">
                    {selectedConvo?.lead.isim || selectedConvo?.lead.whatsapp_no}
                  </CardTitle>
                  <p className="text-xs text-gray-500">
                    Durum: {selectedConvo?.lead.durum}
                  </p>
                </div>
                <div className="flex gap-2">
                  {selectedConvo?.lead.durum === "insana_devredildi" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => release(selectedLeadId)}
                    >
                      <Bot className="mr-1 h-3 w-3" /> Bota Devret
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => takeover(selectedLeadId)}
                    >
                      <UserCheck className="mr-1 h-3 w-3" /> Ben Devralayim
                    </Button>
                  )}
                </div>
              </CardHeader>
              <ScrollArea className="flex-1 p-4">
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${
                        msg.yon === "gelen" ? "justify-start" : "justify-end"
                      }`}
                    >
                      <div
                        className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                          msg.yon === "gelen"
                            ? "bg-gray-100 text-gray-900"
                            : "bg-blue-600 text-white"
                        }`}
                      >
                        <p>{msg.icerik}</p>
                        <p
                          className={`mt-1 text-xs ${
                            msg.yon === "gelen" ? "text-gray-400" : "text-blue-200"
                          }`}
                        >
                          {msg.zaman
                            ? new Date(msg.zaman).toLocaleTimeString("tr-TR", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : ""}
                          {msg.yon === "giden" && (msg.bot_yanitladi ? " (Bot)" : " (Insan)")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <div className="border-t p-3">
                <div className="flex gap-2">
                  <Input
                    placeholder="Mesaj yaz..."
                    value={newMsg}
                    onChange={(e) => setNewMsg(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                  />
                  <Button onClick={sendMessage} disabled={sending}>
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-gray-400">
              Bir konusma secin
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
