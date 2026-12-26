import React from "react";

export interface ExpandOnHoverButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  label: string;
}

/**
 * Icon-only action button that smoothly reveals its label on hover or keyboard focus.
 */
export const ExpandOnHoverButton: React.FC<ExpandOnHoverButtonProps> = ({
  icon,
  label,
  className = "",
  title,
  "aria-label": ariaLabel,
  ...rest
}) => {
  return (
    <button
      {...rest}
      title={title ?? label}
      aria-label={ariaLabel ?? label}
      className={`group/exp inline-flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap transition-all duration-200 ease-out ${className}`}
    >
      <span className="shrink-0 flex items-center justify-center">{icon}</span>
      <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 ease-out group-hover/exp:ml-1.5 group-hover/exp:max-w-[180px] group-hover/exp:opacity-100 group-focus-visible/exp:ml-1.5 group-focus-visible/exp:max-w-[180px] group-focus-visible/exp:opacity-100">
        {label}
      </span>
    </button>
  );
};

export default ExpandOnHoverButton;
