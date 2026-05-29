"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Phone, ExternalLink } from "lucide-react";

export default function WhatsAppPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">WhatsApp Baglantisi</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Phone className="h-4 w-4" />
            WhatsApp Business Hesabini Bagla
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-gray-600">
            Firmanizin WhatsApp Business hesabini bu sisteme baglamak icin
            asagidaki adimlari takip edin:
          </p>

          <div className="rounded-lg bg-blue-50 p-4">
            <h3 className="font-medium text-sm text-blue-900">
              Embedded Signup (Yakin Zamanda)
            </h3>
            <p className="mt-1 text-sm text-blue-700">
              Meta App Review onaylandiginda, bu sayfada tek tikla WhatsApp
              numaranizi baglayabileceksiniz. Meta&apos;nin Embedded Signup penceresi
              acilacak, numaranizi secip onaylayacaksiniz.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-medium text-sm">
              Simdilik Manuel Baglanti:
            </h3>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-600">
              <li>
                Meta Business Manager&apos;a gidin ve isletme dogrulamanizi
                tamamlayin.
              </li>
              <li>
                WhatsApp Business hesabinizi olusturun ve telefon numaranizi
                dogrulayin.
              </li>
              <li>
                Business Manager &gt; Settings &gt; Partner&apos;lardan bizim
                uygulamamiza erisim verin.
              </li>
              <li>
                Bize WABA ID, Phone Number ID ve erisim token&apos;ini iletin.
              </li>
            </ol>
          </div>

          <a
            href="https://business.facebook.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
          >
            Meta Business Manager&apos;a Git
            <ExternalLink className="h-3 w-3" />
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Baglanti Durumu</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-yellow-400" />
            <span className="text-sm text-gray-600">
              Manuel baglanti bekleniyor
            </span>
          </div>
          <p className="mt-2 text-xs text-gray-400">
            Hesabiniz baglandiginda burada yesil durum gorunecektir.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
