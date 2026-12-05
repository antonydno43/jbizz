import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireContext } from "@/server/auth/context";

export const metadata: Metadata = { title: { default: "Workspace", template: "%s · JBizz" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireContext();
  return <AppShell ctx={ctx}>{children}</AppShell>;
}
