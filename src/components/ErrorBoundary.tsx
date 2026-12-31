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
        <div className="min-h-screen flex items-center justify-center ios-ambient-bg p-6 text-[#111827] dark:text-[#F5F5F7]">
          <div className="max-w-md w-full rounded-[28px] ios-glass-strong p-6 text-center flex flex-col gap-4">
            <h2 className="text-lg font-bold tracking-tight text-[#157A33] dark:text-[#4ADE80]">
              Something went wrong · ఏదో లోపం జరిగింది
            </h2>
            <p className="text-sm text-[#5A6070] dark:text-[#A1A7B5]">
              Your local grocery list data is safe. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] px-6 rounded-full ios-btn-primary text-white text-sm font-semibold"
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
