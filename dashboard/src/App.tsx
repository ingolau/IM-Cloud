import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardLayout from './components/layout/DashboardLayout';
import ProviderDashboard from './pages/provider/ProviderDashboard';
import ProviderNodes from './pages/provider/ProviderNodes';
import ProviderEarnings from './pages/provider/ProviderEarnings';
import ConsumerDashboard from './pages/consumer/ConsumerDashboard';
import ConsumerTasks from './pages/consumer/ConsumerTasks';
import ConsumerSpending from './pages/consumer/ConsumerSpending';
import ConsumerGuide from './pages/consumer/ConsumerGuide';
import LoadingSpinner from './components/ui/LoadingSpinner';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner fullScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingSpinner fullScreen />;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <RegisterPage />} />

      <Route path="/" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={user?.role === 'provider' ? <ProviderDashboard /> : <ConsumerDashboard />} />
        <Route path="nodes" element={<ProviderNodes />} />
        <Route path="earnings" element={<ProviderEarnings />} />
        <Route path="tasks" element={<ConsumerTasks />} />
        <Route path="spending" element={<ConsumerSpending />} />
        <Route path="guide" element={<ConsumerGuide />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
