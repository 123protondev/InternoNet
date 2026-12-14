import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthLandingView } from './components/AuthLandingView.tsx';
import { PortalShell } from './components/PortalShell.tsx';

function PortalRouter() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">
          Initializing InternoNet Fiber Portal...
        </div>
      </div>
    );
  }

  return user ? <PortalShell /> : <AuthLandingView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PortalRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
