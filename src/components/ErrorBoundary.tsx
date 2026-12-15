import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed?.error) {
        readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7FF] dark:bg-[#040713] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bobble-surface p-6 space-y-4 text-center">
            <img
              src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
              alt="Magic Blue"
              className="w-14 h-14 rounded-2xl object-cover mx-auto shadow-lg shadow-blue-900/40"
            />
            <div className="space-y-1.5">
              <h2 className="text-xl font-display font-semibold text-slate-900 dark:text-white">
                Screening Interrupted
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bobble-btn neon-cta inline-flex items-center justify-center gap-2 px-5 py-2.5 text-white text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Magic Blue
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
