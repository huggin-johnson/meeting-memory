import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { logger } from '@meeting-memory/shared';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    logger.error('UI component crashed in ErrorBoundary', error, {
      componentStack: errorInfo.componentStack,
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: undefined });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="p-4 bg-slate-900 text-slate-100 rounded-lg border border-red-500/30 flex flex-col items-center justify-center space-y-2 text-center h-full">
          <AlertTriangle className="w-6 h-6 text-red-400" />
          <h2 className="text-xs font-bold text-red-200">HUD Encountered an Issue</h2>
          <p className="text-[10px] text-slate-400 max-w-[200px] truncate">
            {this.state.error?.message || 'Unexpected render error'}
          </p>
          <button
            onClick={this.handleReset}
            className="flex items-center space-x-1 text-xs py-1 px-2.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Recover</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
