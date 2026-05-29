"use client";

import { useEffect, useState } from "react";
import { get, post, patch, del } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import type { Daire } from "@/types";

const emptyForm = {
  proje_adi: "",
  oda_sayisi: "",
  metrekare: "",
  fiyat: "",
  durum: "musait",
  konum: "",
  teslim_tarihi: "",
};

export default function ApartmentsPage() {
  const [apartments, setApartments] = useState<Daire[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  const load = () => get<Daire[]>("/api/apartments").then(setApartments);
  useEffect(() => { load(); }, []);

  const handleSave = async () => {
    const body = {
      ...form,
      metrekare: form.metrekare ? Number(form.metrekare) : null,
      fiyat: form.fiyat ? Number(form.fiyat) : null,
    };
    if (editId) {
      await patch(`/api/apartments/${editId}`, body);
    } else {
      await post("/api/apartments", body);
    }
    setOpen(false);
    setForm(emptyForm);
    setEditId(null);
    load();
  };

  const handleEdit = (d: Daire) => {
    setForm({
      proje_adi: d.proje_adi || "",
      oda_sayisi: d.oda_sayisi || "",
      metrekare: d.metrekare?.toString() || "",
      fiyat: d.fiyat?.toString() || "",
      durum: d.durum,
      konum: d.konum || "",
      teslim_tarihi: d.teslim_tarihi || "",
    });
    setEditId(d.id);
    setOpen(true);
  };

  const handleDelete = async (id: number) => {
    await del(`/api/apartments/${id}`);
    load();
  };

  const durumColor = (d: string) => {
    if (d === "musait") return "default" as const;
    if (d === "satildi") return "destructive" as const;
    return "secondary" as const;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Daireler</h1>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setForm(emptyForm); setEditId(null); } }}>
          <DialogTrigger>
            <Plus className="mr-1 h-4 w-4" /> Yeni Daire
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editId ? "Daire Duzenle" : "Yeni Daire"}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              <div>
                <Label>Proje Adi</Label>
                <Input value={form.proje_adi} onChange={(e) => setForm({ ...form, proje_adi: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Oda Sayisi</Label>
                  <Input placeholder="3+1" value={form.oda_sayisi} onChange={(e) => setForm({ ...form, oda_sayisi: e.target.value })} />
                </div>
                <div>
                  <Label>Metrekare</Label>
                  <Input type="number" value={form.metrekare} onChange={(e) => setForm({ ...form, metrekare: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Fiyat (TL)</Label>
                  <Input type="number" value={form.fiyat} onChange={(e) => setForm({ ...form, fiyat: e.target.value })} />
                </div>
                <div>
                  <Label>Durum</Label>
                  <select className="w-full rounded border px-3 py-2 text-sm" value={form.durum} onChange={(e) => setForm({ ...form, durum: e.target.value })}>
                    <option value="musait">Musait</option>
                    <option value="satildi">Satildi</option>
                    <option value="rezerve">Rezerve</option>
                  </select>
                </div>
              </div>
              <div>
                <Label>Konum</Label>
                <Input value={form.konum} onChange={(e) => setForm({ ...form, konum: e.target.value })} />
              </div>
              <div>
                <Label>Teslim Tarihi</Label>
                <Input placeholder="2026 Q4" value={form.teslim_tarihi} onChange={(e) => setForm({ ...form, teslim_tarihi: e.target.value })} />
              </div>
              <Button onClick={handleSave}>Kaydet</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proje</TableHead>
                <TableHead>Oda</TableHead>
                <TableHead>m2</TableHead>
                <TableHead>Fiyat</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Konum</TableHead>
                <TableHead>Teslim</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apartments.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.proje_adi}</TableCell>
                  <TableCell>{d.oda_sayisi}</TableCell>
                  <TableCell>{d.metrekare}</TableCell>
                  <TableCell>{d.fiyat?.toLocaleString("tr-TR")} TL</TableCell>
                  <TableCell><Badge variant={durumColor(d.durum)}>{d.durum}</Badge></TableCell>
                  <TableCell>{d.konum}</TableCell>
                  <TableCell>{d.teslim_tarihi}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => handleEdit(d)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(d.id)}>
                        <Trash2 className="h-3 w-3 text-red-500" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {apartments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-gray-400">Henuz daire yok</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
