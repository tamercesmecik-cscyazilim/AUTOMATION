"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquare,
  Users,
  Building2,
  BookOpen,
  Settings,
  BarChart3,
  Phone,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Gelen Kutusu", icon: MessageSquare },
  { href: "/leads", label: "Musteriler", icon: Users },
  { href: "/apartments", label: "Daireler", icon: Building2 },
  { href: "/knowledge-base", label: "Bilgi Tabani", icon: BookOpen },
  { href: "/settings", label: "Ayarlar", icon: Settings },
  { href: "/reports", label: "Raporlar", icon: BarChart3 },
  { href: "/whatsapp", label: "WhatsApp", icon: Phone },
];

export function Sidebar() {
  const pathname = usePathname();
  const { logout } = useAuth();

  return (
    <aside className="flex h-screen w-64 flex-col border-r bg-white">
      <div className="flex h-16 items-center border-b px-6">
        <h1 className="text-lg font-bold">WhatsApp AI</h1>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {links.map((link) => {
          const Icon = link.icon;
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-gray-100 font-medium text-gray-900"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              )}
            >
              <Icon className="h-4 w-4" />
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-3">
        <Button
          variant="ghost"
          className="w-full justify-start gap-3 text-gray-600"
          onClick={logout}
        >
          <LogOut className="h-4 w-4" />
          Cikis Yap
        </Button>
      </div>
    </aside>
  );
}
