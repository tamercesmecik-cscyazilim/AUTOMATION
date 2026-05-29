export interface User {
  id: number;
  email: string;
  rol: string;
  tenant_id: number;
}

export interface Lead {
  id: number;
  whatsapp_no: string | null;
  isim: string | null;
  sicaklik: string;
  aciliyet_puani: number;
  kriterler: Record<string, unknown> | null;
  durum: string;
  son_temas: string | null;
  olusturma: string | null;
}

export interface Mesaj {
  id: number;
  lead_id: number;
  yon: string;
  icerik: string | null;
  bot_yanitladi: boolean;
  zaman: string | null;
}

export interface Conversation {
  lead: Lead;
  last_message: Mesaj | null;
  unread_count: number;
}

export interface Daire {
  id: number;
  proje_adi: string | null;
  oda_sayisi: string | null;
  metrekare: number | null;
  fiyat: number | null;
  durum: string;
  konum: string | null;
  ozellikler: Record<string, unknown> | null;
  teslim_tarihi: string | null;
}

export interface BilgiParcasi {
  id: number;
  metin: string | null;
  kaynak: string | null;
}

export interface TenantSettings {
  karsilama_mesaji: string | null;
  calisma_saatleri: Record<string, unknown> | null;
  handoff_rules: Record<string, unknown> | null;
}

export interface DashboardStats {
  total_leads: number;
  hot_leads: number;
  today_conversations: number;
  bot_resolution_rate: number;
}

export interface DailyReport {
  date: string;
  count: number;
}

export interface ResolutionReport {
  date: string;
  rate: number;
}
