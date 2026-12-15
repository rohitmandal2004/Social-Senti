import { Component, Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { API_BASE_URL, fetchHealth } from "./api";
import ActionButton from "./components/ActionButton";
import DropletPageTransition from "./components/DropletPageTransition";
import Navbar from "./components/Navbar";
import {
  FastApiLogo,
  PythonLogo,
  ReactLogo,
  TensorFlowLogo,
} from "./components/PlatformLogo";
import AnalyzePage from "./pages/AnalyzePage";

const BatchPage = lazy(() => import("./pages/BatchPage"));
const PerformancePage = lazy(() => import("./pages/PerformancePage"));
const HowItWorksPage = lazy(() => import("./pages/HowItWorksPage"));

function RouteLoadingFallback() {
  return (
    <div className="editorial-card p-8 text-center font-mono text-xs uppercase tracking-[0.08em] text-[#94A3B8]">
      Loading view...
    </div>
  );
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "A rendering error occurred.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="editorial-card p-6 sm:p-8 text-center space-y-4">
          <p className="text-xs font-mono uppercase tracking-[0.08em] text-[#E00000]">
            Display Recovery
          </p>
          <p className="text-sm text-[#F1F5F9]">
            {this.state.message}
          </p>
          <ActionButton
            type="button"
            label="Reload Page"
            activeLabel="Reloading..."
            onClick={() => window.location.reload()}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [apiHealthy, setApiHealthy] = useState(null);

  // Ensure any previously persisted dark mode class is cleared
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    localStorage.removeItem("sentiment_theme");
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchHealth()
      .then((res) => {
        if (!cancelled) {
          setApiHealthy(
            res?.service === "social-sentiment-lstm" &&
              Boolean(res?.model_loaded)
          );
        }
      })
      .catch(() => {
        if (!cancelled) setApiHealthy(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BrowserRouter>
      {/* Fixed refractive background pools (#FFECCB, #FFA97B, #9FED72, #E00000) */}
      <div className="glass-ambient-bg" aria-hidden="true" />

      <div className="relative z-10 min-h-screen flex flex-col">
        <Navbar apiHealthy={apiHealthy} />

        <main className="flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 py-6 sm:py-9 lg:py-12">
          <AppErrorBoundary>
            <DropletPageTransition>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route
                    path="/"
                    element={<AnalyzePage onApiStatusChange={setApiHealthy} />}
                  />
                  <Route
                    path="/batch"
                    element={<BatchPage onApiStatusChange={setApiHealthy} />}
                  />
                  <Route
                    path="/performance"
                    element={
                      <PerformancePage onApiStatusChange={setApiHealthy} />
                    }
                  />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </DropletPageTransition>
          </AppErrorBoundary>
        </main>

        <footer className="px-3 sm:px-6 lg:px-8 xl:px-10 pb-24 md:pb-6 pt-2">
          <div className="max-w-[1560px] mx-auto glass-navbar rounded-2xl px-4 sm:px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-[#94A3B8]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[#F1F5F9] font-medium">
                Sentiment Analysis (Social Media Analytics)
              </span>
              <span className="hidden sm:inline opacity-40">|</span>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <TensorFlowLogo className="w-[18px] h-[18px]" />
                  TensorFlow
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <PythonLogo className="w-[18px] h-[18px]" />
                  NLTK
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <FastApiLogo className="w-[18px] h-[18px]" />
                  FastAPI
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <ReactLogo className="w-[18px] h-[18px]" />
                  React
                </span>
              </div>
            </div>
            <span className="font-mono text-[11px] break-all">
              API: {API_BASE_URL}
            </span>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}
