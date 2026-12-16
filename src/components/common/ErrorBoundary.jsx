import { Component } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

/** Catches render errors so one broken page shows a message instead of a blank screen. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  componentDidCatch(error, info) {
    this.setState({ stack: String(error?.stack || '').split('\n').slice(0, 6).join('\n'), where: String(info?.componentStack || '').split('\n').slice(0, 6).join('\n') });
    // eslint-disable-next-line no-console
    console.error('MINDVERSE page error', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mv-surface rounded-2xl p-6 max-w-md mx-auto text-center">
        <AlertTriangle className="w-8 h-8 mx-auto mb-3 text-rose-500" />
        <h2 className="text-lg font-bold mb-1">Something went wrong on this page</h2>
        <p className="text-sm mv-muted mb-4 break-words">{String(this.state.error?.message || this.state.error).slice(0, 300)}</p>
        {(this.state.stack || this.state.where) && (
          <pre className="text-left text-[10px] mv-muted overflow-auto max-h-48 mb-4 whitespace-pre-wrap break-all">
            {this.state.stack}
            {'\n'}
            {this.state.where}
          </pre>
        )}
        <div className="flex gap-2 justify-center">
          <button type="button" onClick={() => this.setState({ error: null })} className="mv-surface rounded-xl px-4 py-2 text-sm font-medium">
            Try again
          </button>
          <Link to="/" className="rounded-xl px-4 py-2 text-sm font-medium bg-brand-gradient text-white">
            Go home
          </Link>
        </div>
      </div>
    );
  }
}
