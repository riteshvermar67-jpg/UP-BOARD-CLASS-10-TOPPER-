import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let isEn = false;
    try {
      isEn = window.localStorage.getItem('topper_lang') === 'en';
    } catch {
      isEn = false;
    }
    let readable =
      error.message ||
      (isEn ? 'An unexpected error occurred.' : 'अप्रत्याशित त्रुटि उत्पन्न हुई।');
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        readable = isEn
          ? `Database permission or network error (${parsed.operationType}: ${parsed.path || 'firestore'}) — please sign in again or refresh.`
          : `डेटाबेस अनुमति या नेटवर्क त्रुटि (${parsed.operationType}: ${parsed.path || 'firestore'}) — कृपया पुनः लॉगिन या रिफ्रेश करें।`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      let isEn = false;
      try {
        isEn = window.localStorage.getItem('topper_lang') === 'en';
      } catch {
        isEn = false;
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#071124] px-4 text-[#F4F1E8]">
          <div className="max-w-md space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-[#E8BE59]" />
            <h1 className="text-lg font-bold text-[#F6DC8C]">
              UP BOARD CLASS 10 TOPPER
            </h1>
            <p className="text-xs leading-5 text-[#C7C4B8]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              {isEn ? 'Reload App' : 'पृष्ठ पुनः लोड करें (Reload App)'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
