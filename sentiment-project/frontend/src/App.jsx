import { Component, Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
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
import LandingPage from "./pages/LandingPage";

const BatchPage = lazy(() => import("./pages/BatchPage"));
const PerformancePage = lazy(() => import("./pages/PerformancePage"));
const HowItWorksPage = lazy(() => import("./pages/HowItWorksPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function RouteLoadingFallback() {
  return (
    <div className="space-y-6 sm:space-y-8 animate-fade-up" aria-busy="true" aria-label="Loading view">
      {/* Hero Skeleton */}
      <div className="glass-hero p-5 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="h-6 w-48 rounded-full skeleton-pulse" />
            <div className="h-10 sm:h-12 w-3/4 rounded-xl skeleton-pulse" />
            <div className="h-4 w-full max-w-xl rounded-full skeleton-pulse" />
            <div className="h-4 w-2/3 rounded-full skeleton-pulse" />
            <div className="flex gap-2 pt-2">
              <div className="h-7 w-24 rounded-full skeleton-pulse" />
              <div className="h-7 w-24 rounded-full skeleton-pulse" />
              <div className="h-7 w-24 rounded-full skeleton-pulse" />
            </div>
          </div>
          <div className="lg:col-span-5 glass-well rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="h-4 w-32 rounded-full skeleton-pulse" />
            <div className="grid grid-cols-2 gap-2.5">
              <div className="h-16 rounded-xl skeleton-pulse" />
              <div className="h-16 rounded-xl skeleton-pulse" />
              <div className="h-16 rounded-xl skeleton-pulse" />
              <div className="h-16 rounded-xl skeleton-pulse" />
            </div>
          </div>
        </div>
      </div>

      {/* Workbench / Content Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-7 editorial-card p-5 sm:p-6 space-y-4">
          <div className="h-5 w-40 rounded-full skeleton-pulse" />
          <div className="h-36 w-full rounded-2xl skeleton-pulse" />
          <div className="flex justify-between items-center">
            <div className="h-4 w-32 rounded-full skeleton-pulse" />
            <div className="h-10 w-36 rounded-full skeleton-pulse" />
          </div>
        </div>
        <div className="lg:col-span-5 editorial-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-6 w-28 rounded-full skeleton-pulse" />
            <div className="w-16 h-16 rounded-full skeleton-pulse" />
          </div>
          <div className="h-3 w-full rounded-full skeleton-pulse" />
          <div className="h-3 w-4/5 rounded-full skeleton-pulse" />
          <div className="h-14 w-full rounded-xl skeleton-pulse" />
        </div>
      </div>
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

function AppShell({ apiHealthy, setApiHealthy, apiSlow, onRetryHealth }) {
  const location = useLocation();
  const isLanding = location.pathname === "/";
  const fromLandingFlip = Boolean(location.state?.fromLandingFlip);

  if (isLanding) {
    return (
      <div className="relative z-10 min-h-screen">
        <Routes>
          <Route path="/" element={<LandingPage />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      <Navbar apiHealthy={apiHealthy} />

      <main
        className={`flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 py-6 sm:py-9 lg:py-12 ${
          fromLandingFlip ? "page-flip-enter" : ""
        }`}
      >
        {(apiSlow && apiHealthy === null) && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-[#F59E0B]/30 bg-[#1A160B] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FDE68A]"
          >
            <span className="font-mono">
              Waking up the prediction backend — first response can take a few seconds.
            </span>
          </div>
        )}
        {apiHealthy === false && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#EF4444]/35 bg-[#1B0E11] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FCA5A5]"
          >
            <span className="font-mono">
              Backend unreachable at {API_BASE_URL}. Predictions will resume once connected.
            </span>
            <button
              type="button"
              onClick={onRetryHealth}
              className="appearance-none px-3 py-1 rounded-full bg-[#2A1419] hover:bg-[#3A1C23] border border-[#EF4444]/40 text-white font-mono text-[11px] transition-colors"
            >
              Retry
            </button>
          </div>
        )}
        <AppErrorBoundary>
          <DropletPageTransition>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route
                  path="/analyze"
                  element={
                    <AnalyzePage
                      apiHealthy={apiHealthy}
                      onApiStatusChange={setApiHealthy}
                    />
                  }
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
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </DropletPageTransition>
        </AppErrorBoundary>
      </main>

      <footer className="px-3 sm:px-6 lg:px-8 xl:px-10 pb-24 md:pb-6 pt-2">
        <div className="max-w-[1560px] mx-auto editorial-card rounded-2xl px-4 sm:px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs sm:text-[13px] text-[#A3B3C6]">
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
  );
}

export default function App() {
  const [apiHealthy, setApiHealthy] = useState(null);
  const [apiSlow, setApiSlow] = useState(false);

  const checkHealth = () => {
    setApiHealthy(null);
    setApiSlow(false);
    const slowTimer = setTimeout(() => setApiSlow(true), 2200);
    fetchHealth()
      .then((res) => {
        clearTimeout(slowTimer);
        setApiSlow(false);
        setApiHealthy(
          res?.service === "social-sentiment-lstm" &&
            Boolean(res?.model_loaded)
        );
      })
      .catch(() => {
        clearTimeout(slowTimer);
        setApiSlow(false);
        setApiHealthy(false);
      });
  };

  // Prefetch lazy route chunks on idle so tab switching feels instantaneous
  useEffect(() => {
    const timer = setTimeout(() => {
      import("./pages/BatchPage");
      import("./pages/PerformancePage");
      import("./pages/HowItWorksPage");
    }, 900);
    return () => clearTimeout(timer);
  }, []);

  // Ensure any previously persisted dark mode class is cleared
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    localStorage.removeItem("sentiment_theme");
  }, []);

  useEffect(() => {
    let cancelled = false;
    const slowTimer = setTimeout(() => {
      if (!cancelled) setApiSlow(true);
    }, 2200);
    fetchHealth()
      .then((res) => {
        clearTimeout(slowTimer);
        if (!cancelled) {
          setApiSlow(false);
          setApiHealthy(
            res?.service === "social-sentiment-lstm" &&
              Boolean(res?.model_loaded)
          );
        }
      })
      .catch(() => {
        clearTimeout(slowTimer);
        if (!cancelled) {
          setApiSlow(false);
          setApiHealthy(false);
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, []);

  return (
    <BrowserRouter>
      {/* Fixed refractive background pools (#FFECCB, #FFA97B, #9FED72, #E00000) */}
      <div className="glass-ambient-bg" aria-hidden="true" />
      <AppShell
        apiHealthy={apiHealthy}
        setApiHealthy={setApiHealthy}
        apiSlow={apiSlow}
        onRetryHealth={checkHealth}
      />
    </BrowserRouter>
  );
}
