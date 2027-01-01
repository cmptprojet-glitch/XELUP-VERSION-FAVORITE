import React from "react";

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "Erreur inattendue lors du chargement.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("Application runtime error:", error, info.componentStack);
    window.dispatchEvent(new CustomEvent("xelup-app-crash", { detail: error }));
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: "" });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isLight =
      typeof document !== "undefined" &&
      !document.documentElement.classList.contains("dark");

    return (
      <div
        className={`flex min-h-screen w-full items-center justify-center p-6 ${
          isLight ? "bg-[#f5f5f2] text-[#12141a]" : "bg-[#000000] text-[#fbfaf8]"
        }`}
      >
        <div
          className={`w-full max-w-md rounded-3xl border p-6 text-center shadow-2xl ${
            isLight
              ? "border-black/10 bg-white"
              : "border-white/12 bg-[#121216]"
          }`}
        >
          <h1 className="text-lg font-bold tracking-tight">
            Un problème d&apos;affichage est survenu
          </h1>
          <p
            className={`mt-2 text-sm leading-relaxed ${
              isLight ? "text-slate-600" : "text-white/65"
            }`}
          >
            L&apos;interface a été interrompue avant son affichage complet.
            Rechargez la page pour reprendre normalement.
          </p>
          {this.state.errorMessage && (
            <p
              className={`mt-3 rounded-xl border px-3 py-2 text-left font-mono text-xs break-words ${
                isLight
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-rose-500/25 bg-rose-500/10 text-rose-200"
              }`}
            >
              {this.state.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-[#ff8a4c] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Recharger la page
          </button>
        </div>
      </div>
    );
  }
}
