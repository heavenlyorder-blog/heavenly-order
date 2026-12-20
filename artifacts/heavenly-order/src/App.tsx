import { type ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SearchOverlay } from '@/components/SearchOverlay';
import { SearchProvider } from '@/lib/search-context';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import PrivacyPage from '@/pages/privacy';
import TermsPage from '@/pages/terms';
import SurahPreviewPage from '@/pages/surah-preview';
import {
  Route,
  Switch,
  useLocation,
  useRoute,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

function PreviewRedirect() {
  const [, params] = useRoute('/preview/:surahNumber');
  const [, setLocation] = useLocation();
  useEffect(() => {
    const num = params?.surahNumber;
    if (!num) {
      setLocation('/', { replace: true });
      return;
    }
    const qs = typeof window !== 'undefined' ? window.location.search : '';
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const target = `/${encodeURIComponent(num)}${qs}${hash}`;
    if (typeof window !== 'undefined') {
      window.location.replace(target);
    } else {
      setLocation(`/${encodeURIComponent(num)}`, { replace: true });
    }
  }, [params?.surahNumber, setLocation]);
  return null;
}

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/preview/:surahNumber" component={PreviewRedirect} />
        <Route path="/:surahNumber" component={SurahPreviewPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <SearchProvider>
            <Router />
            <SearchOverlay />
          </SearchProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
