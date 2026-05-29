"use client";

import { useEffect, useState, useCallback } from "react";
import { get, del, uploadFile } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, Trash2, FileText } from "lucide-react";
import { useDropzone } from "react-dropzone";
import type { BilgiParcasi } from "@/types";

export default function KnowledgeBasePage() {
  const [chunks, setChunks] = useState<BilgiParcasi[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<string | null>(null);

  const load = () => get<BilgiParcasi[]>("/api/knowledge").then(setChunks);
  useEffect(() => { load(); }, []);

  const onDrop = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    setUploadResult(null);
    try {
      for (const file of files) {
        const res = await uploadFile<{ chunks: number; source: string }>(
          "/api/knowledge/upload",
          file
        );
        setUploadResult(`${res.source}: ${res.chunks} parca yuklendi`);
      }
      load();
    } catch (err: unknown) {
      setUploadResult("Yukleme hatasi: " + (err instanceof Error ? err.message : "Bilinmeyen hata"));
    } finally {
      setUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
      "text/plain": [".txt"],
    },
  });

  const handleDelete = async (id: number) => {
    await del(`/api/knowledge/${id}`);
    load();
  };

  // Group chunks by source
  const sources = Array.from(new Set(chunks.map((c) => c.kaynak)));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Bilgi Tabani</h1>

      <Card>
        <CardContent className="p-6">
          <div
            {...getRootProps()}
            className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
              isDragActive ? "border-blue-500 bg-blue-50" : "border-gray-300"
            }`}
          >
            <input {...getInputProps()} />
            <Upload className="mx-auto h-8 w-8 text-gray-400" />
            <p className="mt-2 text-sm text-gray-600">
              {uploading
                ? "Yukleniyor..."
                : "PDF, Excel veya metin dosyalarini surukle-birak veya tikla"}
            </p>
          </div>
          {uploadResult && (
            <p className="mt-2 text-sm text-green-600">{uploadResult}</p>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        {sources.map((source) => {
          const sourceChunks = chunks.filter((c) => c.kaynak === source);
          return (
            <Card key={source}>
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-gray-400" />
                  <CardTitle className="text-sm">{source}</CardTitle>
                  <Badge variant="secondary">{sourceChunks.length} parca</Badge>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => sourceChunks.forEach((c) => handleDelete(c.id))}
                >
                  <Trash2 className="h-3 w-3 text-red-500" />
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-gray-500 line-clamp-2">
                  {sourceChunks[0]?.metin?.slice(0, 200)}...
                </p>
              </CardContent>
            </Card>
          );
        })}
        {sources.length === 0 && (
          <p className="text-center text-gray-400">
            Henuz dosya yuklenmemis
          </p>
        )}
      </div>
    </div>
  );
}
