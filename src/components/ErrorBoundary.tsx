import { Component, type ErrorInfo, type ReactNode } from 'react';
import { formatReadableError } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatReadableError(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E7E0D3] rounded-lg p-8 text-center">
            <h1 className="font-display text-3xl text-[#1C1B19] mb-2">Something went wrong</h1>
            <p className="text-sm text-[#6B655B] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
