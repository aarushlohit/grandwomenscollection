"use client";

import { Pencil } from "lucide-react";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import type { Product } from "@/types";

export function InlineProductEditButton({ product }: { product: Product }) {
  const { editing, openModal } = useInlineEdit();
  if (!editing) return null;

  return (
    <button
      type="button"
      onClick={() => openModal({ kind: "saree", existing: product })}
      className="mb-4 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#9a7230]/50 bg-[#faf1df] px-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7d5b22] shadow-sm transition hover:bg-[#9a7230] hover:text-white"
    >
      <Pencil className="h-3.5 w-3.5" /> Edit Saree / Photos / Price
    </button>
  );
}
