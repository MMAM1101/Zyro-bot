import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#08070F] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#12101E] border border-purple-950/80 rounded-lg p-6 space-y-4">
            <h2 className="text-lg font-semibold text-red-400">تعذر إتمام العملية</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              واجهت الواجهة خطأً أثناء القراءة أو الحفظ. تأكد من صلاحيات الاتصال أو أعد تحميل الصفحة.
            </p>
            <pre className="text-xs font-mono bg-[#08070F] border border-purple-950/80 p-3 rounded text-slate-400 overflow-x-auto">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-medium bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-md transition-colors"
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
