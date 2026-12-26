import * as React from "react";
import { cn } from "../../lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variantClasses =
      variant === "outline"
        ? "border border-white/[0.12] bg-[#141416] text-[#ececee] hover:bg-white/[0.08] hover:text-white"
        : variant === "ghost"
          ? "text-[#ececee]/75 hover:bg-white/[0.08] hover:text-white"
          : "bg-white text-black hover:bg-white/90";

    const sizeClasses =
      size === "icon"
        ? "h-8 w-8 p-0"
        : size === "sm"
          ? "h-7 px-3 text-xs"
          : "h-8 px-3.5 text-xs";

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:pointer-events-none disabled:opacity-45",
          variantClasses,
          sizeClasses,
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
