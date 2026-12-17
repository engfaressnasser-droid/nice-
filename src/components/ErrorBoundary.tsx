import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'حدث خطأ غير متوقع.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6F0] text-[#1E130D] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5DACB] rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-bold text-[#2B1B12]">
              تعذر إتمام العملية
            </h1>
            <p className="text-sm text-[#5C4538] leading-relaxed">
              حدث خطأ في الاتصال أو الصلاحيات. يمكنك إعادة المحاولة أو تفعيل وضع
              التجربة لاختبار النظام.
            </p>
            <p className="text-xs font-mono bg-[#F3ECE1] text-[#4A2E1B] p-3 rounded-lg break-all text-left dir-ltr">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#2B1B12] text-[#FAF6F0] text-sm font-semibold hover:bg-[#4A2E1B] transition-colors"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
