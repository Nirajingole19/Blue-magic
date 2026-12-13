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
        <div className="min-h-screen bg-[#050914] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-6 space-y-4 text-center shadow-2xl">
            <img
              src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
              alt="Magic Blue"
              className="w-14 h-14 rounded-2xl object-cover mx-auto shadow-lg shadow-blue-900/50"
            />
            <div className="space-y-1.5">
              <h2 className="text-xl font-display font-semibold text-white">
                Screening Interrupted
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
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
