import { Component, ErrorInfo, ReactNode } from 'react';

import { appLogger } from '../utils/logger';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    appLogger.error('ErrorBoundary', 'Uncaught render error', {
      error,
      componentStack: errorInfo.componentStack?.slice(0, 200),
    });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F9F7] dark:bg-[#121A16] p-6 text-[#202B24] dark:text-[#F4F7F4]">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-6 text-center flex flex-col gap-4">
            <h2 className="text-lg font-bold text-[#16834A] dark:text-[#42B875]">
              Something went wrong · ఏదో లోపం జరిగింది
            </h2>
            <p className="text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
              Your local grocery list data is safe. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] px-5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-semibold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
