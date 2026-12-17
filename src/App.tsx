import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ConfirmProvider, TableSkeleton, ToastProvider } from '@/components/ui';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage, RegisterPage, VerifyEmailPage } from '@/pages/AuthPages';

// Code-splitting automático por módulo (convidado e cada rota baixam apenas o necessário!)
const HomePage = React.lazy(() => import('@/pages/HomePage').then((m) => ({ default: m.HomePage })));
const TarefasPage = React.lazy(() => import('@/pages/TarefasPage').then((m) => ({ default: m.TarefasPage })));
const EquipamentosPage = React.lazy(() => import('@/pages/EquipamentosPage').then((m) => ({ default: m.EquipamentosPage })));
const AgendaPage = React.lazy(() => import('@/pages/AgendaPage').then((m) => ({ default: m.AgendaPage })));
const InsumosPage = React.lazy(() => import('@/pages/InsumosPage').then((m) => ({ default: m.InsumosPage })));
const PopsPage = React.lazy(() => import('@/pages/PopsPage').then((m) => ({ default: m.PopsPage })));
const ProcessosPage = React.lazy(() => import('@/pages/ProcessosPage').then((m) => ({ default: m.ProcessosPage })));
const PtaPage = React.lazy(() => import('@/pages/PtaPage').then((m) => ({ default: m.PtaPage })));
const LicoesPage = React.lazy(() => import('@/pages/LicoesPage').then((m) => ({ default: m.LicoesPage })));
const ArtigosPage = React.lazy(() => import('@/pages/ArtigosPage').then((m) => ({ default: m.ArtigosPage })));
const RSpacePage = React.lazy(() => import('@/pages/RSpacePage').then((m) => ({ default: m.RSpacePage })));
const AdminPage = React.lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

function LegacyVerifyRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/verificar-email${search}`} replace />;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function MemberOnly({ children }: { children: React.ReactNode }) {
  const { isGuest } = useAuth();
  if (isGuest) return <Navigate to="/equipamentos" replace />;
  return <>{children}</>;
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RouteFallback() {
  return (
    <div className="py-6">
      <TableSkeleton rows={5} cols={4} />
    </div>
  );
}

function AppRoutes() {
  const { user, isGuest } = useAuth();

  return (
    <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Rotas públicas */}
        <Route path="/login" element={user ? <Navigate to={isGuest ? '/equipamentos' : '/'} replace /> : <LoginPage />} />
        <Route path="/registro" element={<RegisterPage />} />
        <Route path="/verificar-email" element={<VerifyEmailPage />} />

        {/* Compatibilidade com links legados de e-mails e favoritos */}
        <Route path="/index.html" element={<Navigate to="/login" replace />} />
        <Route path="/registro.html" element={<Navigate to="/registro" replace />} />
        <Route path="/verificar-email.html" element={<LegacyVerifyRedirect />} />
        <Route path="/dashboard.html" element={<Navigate to="/" replace />} />

        {/* Portal autenticado */}
        <Route
          path="/"
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<MemberOnly><HomePage /></MemberOnly>} />

          <Route path="tarefas" element={<MemberOnly><TarefasPage /></MemberOnly>} />
          <Route path="tarefas/:id" element={<MemberOnly><TarefasPage /></MemberOnly>} />

          <Route path="pta" element={<MemberOnly><PtaPage /></MemberOnly>} />

          <Route path="agenda" element={<AgendaPage />} />
          <Route path="agenda/:equipmentId" element={<AgendaPage />} />

          <Route path="equipamentos" element={<EquipamentosPage />} />
          <Route path="equipamentos/:id" element={<EquipamentosPage />} />

          <Route path="insumos" element={<MemberOnly><InsumosPage /></MemberOnly>} />
          <Route path="insumos/:id" element={<MemberOnly><InsumosPage /></MemberOnly>} />

          <Route path="pops" element={<MemberOnly><PopsPage /></MemberOnly>} />
          <Route path="pops/:codigo" element={<MemberOnly><PopsPage /></MemberOnly>} />

          <Route path="processos" element={<MemberOnly><ProcessosPage /></MemberOnly>} />
          <Route path="processos/:id" element={<MemberOnly><ProcessosPage /></MemberOnly>} />

          <Route path="licoes" element={<MemberOnly><LicoesPage /></MemberOnly>} />
          <Route path="licoes/:id" element={<MemberOnly><LicoesPage /></MemberOnly>} />

          <Route path="artigos" element={<MemberOnly><ArtigosPage /></MemberOnly>} />
          <Route path="rspace" element={<MemberOnly><RSpacePage /></MemberOnly>} />

          <Route path="admin" element={<AdminOnly><AdminPage /></AdminOnly>} />
          <Route path="admin/:modulo" element={<AdminOnly><AdminPage /></AdminOnly>} />
        </Route>

        <Route path="*" element={<Navigate to={user ? (isGuest ? '/equipamentos' : '/') : '/login'} replace />} />
      </Routes>
    </React.Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
