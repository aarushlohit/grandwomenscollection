"use client";

import type { MouseEvent, ReactNode } from "react";
import { ImagePlus, Pencil } from "lucide-react";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";

/**
 * Click-to-change-photo overlay visible ONLY when a verified admin has Edit Mode ON.
 * Prevents parent <Link> navigation so tapping any image opens the simple Photo Sheet.
 */
export function EditableImageOverlay({
  label,
  currentUrl,
  onApply,
  position = "center",
  buttonLabel,
}: {
  label: string;
  currentUrl: string;
  onApply: (url: string) => void;
  position?: "center" | "top-left" | "top-right";
  buttonLabel?: string;
}) {
  const { editing, openModal } = useInlineEdit();
  if (!editing) return null;

  const posClass =
    position === "top-left"
      ? "left-3 top-3"
      : position === "top-right"
        ? "right-3 top-3"
        : "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2";

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    openModal({ kind: "image", label, currentUrl, onApply });
  }

  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] border-2 border-dashed border-[#e5c27a]/80"
      />
      <button
        type="button"
        onClick={handleClick}
        className={`absolute z-20 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#e5c27a]/65 bg-[#1b140e]/88 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#fce9b5] shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-[#9a7230] hover:text-white ${posClass}`}
      >
        <ImagePlus className="h-3.5 w-3.5 shrink-0" />
        <span>{buttonLabel ?? (currentUrl ? "Change Photo" : "Add Photo")}</span>
      </button>
    </>
  );
}

/**
 * Wraps any text node so verified admins in Edit Mode can click directly to edit copy.
 * Normal shoppers receive the raw children with zero wrapper DOM.
 */
export function EditableText({
  label,
  value,
  multiline = false,
  maxLength = 300,
  onApply,
  children,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  maxLength?: number;
  onApply: (next: string) => void;
  children: ReactNode;
}) {
  const { editing, openModal } = useInlineEdit();
  if (!editing) return <>{children}</>;

  function handleClick(event: MouseEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    openModal({ kind: "text", label, value, multiline, maxLength, onApply });
  }

  return (
    <span
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openModal({ kind: "text", label, value, multiline, maxLength, onApply });
        }
      }}
      title={`Click to edit ${label}`}
      className="group/edit relative inline cursor-pointer rounded decoration-[#b98a3d]/70 decoration-dashed underline-offset-4 transition hover:underline hover:outline hover:outline-2 hover:outline-offset-4 hover:outline-[#b98a3d]/45"
    >
      {children}
      <span className="ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#b98a3d] text-white align-middle shadow-sm">
        <Pencil className="h-2.5 w-2.5" />
      </span>
    </span>
  );
}
