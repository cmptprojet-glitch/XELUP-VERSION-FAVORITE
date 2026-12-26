"use client";

import React from "react";

export interface FolderColorPalette {
  b1: string;
  b2: string;
  f1: string;
  f2: string;
  glow: string;
  accent: string;
}

interface ShelfFolderIconProps {
  palette: FolderColorPalette;
  variant?: "subject" | "chapter";
  badgeText?: string;
  size?: "md" | "sm";
}

/**
 * Interactive 3D-tilting Shelf folder icon:
 * back panel with tab, two ruled paper sheets that lift on hover,
 * grained front flap with top highlight that tilts forward (-28deg),
 * and a tinted under-glow.
 */
export const ShelfFolderIcon: React.FC<ShelfFolderIconProps> = ({
  palette,
  variant = "subject",
  badgeText,
  size = "md",
}) => {
  const isSm = size === "sm";

  return (
    <div
      className={`relative select-none ${
        isSm ? "h-10 w-12" : "h-[124px] w-[154px]"
      }`}
      style={{ perspective: "560px" }}
    >
      {/* Tinted under-glow that brightens on parent .group hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-5 -bottom-6 -left-5 h-20 rounded-full opacity-18 transition-opacity duration-300 group-hover:opacity-65"
        style={{
          background: `radial-gradient(closest-side, ${palette.glow}, transparent)`,
        }}
      />

      {/* Contact floor shadow */}
      {!isSm && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-1 -bottom-3 left-1 h-6 rounded-full"
          style={{
            background:
              "radial-gradient(closest-side, rgba(0, 0, 0, 0.72), transparent)",
          }}
        />
      )}

      {/* Folder wrapper lifting smoothly on hover */}
      <div className="relative h-full w-full transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03]">
        {/* Back panel + top-left folder tab */}
        <div
          className={`absolute right-0 bottom-0 left-0 ${
            isSm ? "h-[34px] rounded-[7px]" : "h-[110px] rounded-[15px]"
          }`}
          style={{
            background: `linear-gradient(180deg, ${palette.b1}, ${palette.b2})`,
            boxShadow:
              "inset 0 1px 0 rgba(255, 255, 255, 0.24), inset 0 -14px 20px rgba(0, 0, 0, 0.24)",
          }}
        >
          {/* Folder tab */}
          <div
            className={`absolute left-0 ${
              isSm
                ? "-top-1.5 h-3 w-5 rounded-tl-[5px] rounded-tr-[7px]"
                : "-top-3 h-7 w-[66px] rounded-tl-[13px] rounded-tr-[17px]"
            }`}
            style={{
              background: palette.b1,
              boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.26)",
            }}
          />
        </div>

        {/* Back ruled paper sheet */}
        <div
          aria-hidden="true"
          className={`absolute transition-transform duration-300 ease-out ${
            isSm
              ? "right-1 bottom-2 left-2 h-6 rounded-[2px] group-hover:-translate-y-0.5"
              : "right-[12px] bottom-[22px] left-[22px] h-[90px] rounded-[7px] translate-y-3 rotate-[2deg] group-hover:-translate-y-2 group-hover:rotate-[5deg]"
          }`}
          style={{
            background: "linear-gradient(180deg, #eceef6, #d6d9e6)",
            boxShadow: "0 -1px 4px rgba(0, 0, 0, 0.18)",
          }}
        >
          {!isSm && (
            <div
              className="mx-3 mt-3.5 h-1 rounded-full"
              style={{
                background: "rgba(10, 20, 18, 0.14)",
                boxShadow:
                  "0 9px 0 rgba(10, 20, 18, 0.08), 0 18px 0 rgba(10, 20, 18, 0.08), 0 27px 0 rgba(10, 20, 18, 0.06)",
              }}
            />
          )}
        </div>

        {/* Front ruled paper sheet */}
        <div
          aria-hidden="true"
          className={`absolute transition-transform duration-300 ease-out ${
            isSm
              ? "right-2 bottom-2 left-1.5 h-6 rounded-[2px] group-hover:-translate-y-1"
              : "right-[18px] bottom-[20px] left-[16px] h-[92px] rounded-[7px] translate-y-4 -rotate-[1.5deg] group-hover:-translate-y-3 group-hover:-rotate-[3deg]"
          }`}
          style={{
            background: "linear-gradient(180deg, #fbfbff, #e4e6f0)",
            boxShadow: "0 -1px 4px rgba(0, 0, 0, 0.2)",
          }}
        >
          {!isSm && (
            <div
              className="mr-8 ml-3 mt-3.5 h-1 rounded-full"
              style={{
                background: "rgba(10, 20, 18, 0.16)",
                boxShadow:
                  "0 9px 0 rgba(10, 20, 18, 0.09), 0 18px 0 rgba(10, 20, 18, 0.08), 0 27px 0 rgba(10, 20, 18, 0.06)",
              }}
            />
          )}
        </div>

        {/* Front tilted panel with sheen, subtle grain, and top highlight */}
        <div
          className={`absolute right-0 bottom-0 left-0 origin-bottom transition-transform duration-300 ease-out group-hover:[transform:rotateX(-28deg)] ${
            isSm
              ? "h-[28px] rounded-[5px_5px_7px_7px]"
              : "h-[92px] rounded-[11px_11px_15px_15px]"
          }`}
          style={{
            background: [
              "radial-gradient(120% 90% at 20% 0%, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0) 55%)",
              `linear-gradient(180deg, ${palette.f1}, ${palette.f2})`,
            ].join(", "),
            boxShadow:
              "inset 0 1px 0 rgba(255, 255, 255, 0.82), inset 0 -3px 8px rgba(0, 0, 0, 0.16), 0 -2px 6px rgba(0, 0, 0, 0.12)",
          }}
        >
          {/* Subtle top highlight line */}
          {!isSm && (
            <div
              aria-hidden="true"
              className="absolute top-3 right-3.5 left-3.5 h-[2px] rounded-full"
              style={{
                background: "rgba(255, 255, 255, 0.46)",
                boxShadow: "0 1px 0 rgba(0, 0, 0, 0.08)",
              }}
            />
          )}

          {/* Optional chapter label embossed on front flap for chapters */}
          {!isSm && variant === "chapter" && badgeText && (
            <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-black/65 uppercase">
                {badgeText}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
