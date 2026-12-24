import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getAdminSession } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getAdminSession();
  if (!session || (session.role !== "super_admin" && session.role !== "admin")) {
    notFound();
  }
  return <>{children}</>;
}
