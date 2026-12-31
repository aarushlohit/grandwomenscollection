import { Sparkles } from "lucide-react";

/**
 * Refined boutique placeholder displayed whenever an admin has not yet
 * uploaded a Cloudinary image for a section, category, or product slot.
 */
export function EditorialPlaceholder({
  label,
  sublabel = "Photo coming soon",
  tone = "warm",
}: {
  label?: string;
  sublabel?: string;
  tone?: "warm" | "dark";
}) {
  const isDark = tone === "dark";
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-6 text-center ${
        isDark
          ? "bg-[radial-gradient(circle_at_30%_20%,rgba(185,138,61,0.22),transparent_60%),linear-gradient(145deg,#2c211a_0%,#1c140f_100%)] text-[#f7f4ed]"
          : "bg-[radial-gradient(circle_at_25%_20%,rgba(185,138,61,0.18),transparent_58%),linear-gradient(145deg,#efe6d6_0%,#e2d4bc_100%)] text-[#2c2119] dark:bg-[radial-gradient(circle_at_30%_20%,rgba(185,138,61,0.2),transparent_60%),linear-gradient(145deg,#2c211a_0%,#1b140f_100%)] dark:text-[#f7f4ed]"
      }`}
    >
      {/* Subtle diagonal woven linen pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(45deg, currentColor 0, currentColor 1px, transparent 1px, transparent 20px), repeating-linear-gradient(-45deg, currentColor 0, currentColor 1px, transparent 1px, transparent 20px)",
        }}
      />
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full border ${
            isDark
              ? "border-[#e5c27a]/35 bg-[#e5c27a]/10 text-[#e5c27a]"
              : "border-[#9b722f]/30 bg-white/50 text-[#9b722f] dark:border-[#e5c27a]/30 dark:bg-[#e5c27a]/10 dark:text-[#e5c27a]"
          }`}
        >
          <Sparkles className="h-4 w-4" />
        </span>
        {label && (
          <p className="max-w-[20ch] font-serif text-lg font-normal leading-tight opacity-80">
            {label}
          </p>
        )}
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] opacity-55">
          {sublabel}
        </p>
      </div>
    </div>
  );
}
