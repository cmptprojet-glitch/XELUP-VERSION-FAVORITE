import React from "react";

export const OpenAILogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5Z" />
  </svg>
);

export const AnthropicLogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-7.258 0h3.767L16.906 20h-3.674l-1.343-3.461H5.017L3.674 20H0L6.57 3.52zm4.132 9.959L8.453 7.687 6.205 13.48H10.7z" />
  </svg>
);

export const XAILogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

export const MistralLogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <rect x="2" y="3" width="4" height="3.6" />
    <rect x="18" y="3" width="4" height="3.6" />
    <rect x="2" y="6.6" width="8" height="3.6" />
    <rect x="14" y="6.6" width="8" height="3.6" />
    <rect x="2" y="10.2" width="20" height="3.6" />
    <rect x="2" y="13.8" width="4" height="3.6" />
    <rect x="10" y="13.8" width="4" height="3.6" />
    <rect x="18" y="13.8" width="4" height="3.6" />
    <rect x="0" y="17.4" width="8" height="3.6" />
    <rect x="16" y="17.4" width="8" height="3.6" />
  </svg>
);

export const DeepSeekLogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12c0 3.74 2.16 6.97 5.3 8.53.45.22.97.02 1.15-.44.2-.53.43-1.26.26-1.91-.37-1.4-1.36-2.29-1.36-4.18 0-2.66 2.15-4.81 4.81-4.81 2.27 0 4.18 1.58 4.68 3.7.27 1.14-.04 2.34-.77 3.24-.38.47-.14 1.17.44 1.33.92.26 1.98.08 2.75-.62C20.89 15.79 21.5 13.97 21.5 12c0-5.25-4.25-9.5-9.5-9.5zm-1.1 7.6a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z" />
  </svg>
);

export const GoogleLogo: React.FC<{ className?: string }> = ({
  className = "size-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 2.2c.45 4.45 2.35 7.45 9.8 9.8-7.45 2.35-9.35 5.35-9.8 9.8-.45-4.45-2.35-7.45-9.8-9.8 7.45-2.35 9.35-5.35 9.8-9.8Z" />
  </svg>
);

