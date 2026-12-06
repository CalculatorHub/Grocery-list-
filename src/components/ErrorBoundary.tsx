import { Component, ErrorInfo, ReactNode } from 'react';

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
    console.error('Application error caught by ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0c1410] p-6 text-[#142018] dark:text-[#e7efe9]">
          <div className="max-w-md w-full rounded-2xl border border-[#dce5dd] dark:border-[#23352a] p-6 text-center flex flex-col gap-4">
            <h2 className="text-lg font-bold text-[#146c43] dark:text-[#44c783]">
              Something went wrong · ఏదో లోపం జరిగింది
            </h2>
            <p className="text-sm text-[#526658] dark:text-[#96ab9c]">
              Your local grocery list data is safe. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] px-5 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-semibold"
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
