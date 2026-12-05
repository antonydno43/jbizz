import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(base),
  title: { default: "JBizz — One intelligent platform for your business", template: "%s · JBizz" },
  description: "JBizz Business Suite: CRM, GST invoicing, inventory and JAI, an intelligent assistant that works in English, Hindi and Hinglish.",
  openGraph: { title: "JBizz Business Suite", description: "CRM, GST invoicing, inventory and JAI — one intelligent platform.", type: "website", siteName: "JBizz" },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#4338ca" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
