import { useEffect, useState } from 'react';
import { ListTodo, DollarSign, CheckCircle, Clock, Zap } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/ui/StatCard';
import { api } from '../../api';
import { DashboardStats, Task } from '../../types';
import StatusBadge from '../../components/ui/StatusBadge';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

export default function ConsumerDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentTasks, setRecentTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getStats(), api.getRecentTasks(5)])
      .then(([s, t]) => {
        setStats(s);
        setRecentTasks(t);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  return (
    <>
      <PageHeader
        title="Consumer Dashboard"
        description="Monitor your AI inference tasks and spending"
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          title="Total Spent"
          value={`${((stats?.totalSpent || 0) / 1e9).toFixed(2)} IMC`}
          icon={<DollarSign className="h-5 w-5" />}
          color="brand"
          trend={{ value: -5, label: 'vs last week' }}
        />
        <StatCard
          title="Tasks Submitted"
          value={stats?.totalTasks || 0}
          icon={<ListTodo className="h-5 w-5" />}
          color="blue"
        />
        <StatCard
          title="Completed"
          value={stats?.completedTasks || 0}
          icon={<CheckCircle className="h-5 w-5" />}
          color="green"
        />
        <StatCard
          title="Pending"
          value={stats?.pendingTasks || 0}
          icon={<Clock className="h-5 w-5" />}
          color="amber"
        />
      </div>

      {/* Quick Start */}
      <div className="bg-gradient-to-r from-brand-600 to-brand-700 rounded-xl p-6 mb-8 text-white">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-white/20 rounded-lg">
            <Zap className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold">Quick Start</h3>
            <p className="mt-1 text-brand-100 text-sm">
              Use the IM-Cloud SDK to submit your first AI inference task. Check the Usage Guide for step-by-step instructions.
            </p>
            <div className="mt-4 bg-black/20 rounded-lg p-3 font-mono text-sm">
              npm install @im-cloud/sdk
            </div>
          </div>
        </div>
      </div>

      {/* Recent Tasks */}
      <div className="bg-white rounded-xl border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Recent Tasks</h2>
          <ListTodo className="h-4 w-4 text-gray-400" />
        </div>
        {recentTasks.length === 0 ? (
          <div className="px-6 py-12 text-center text-gray-500">
            <ListTodo className="h-10 w-10 mx-auto mb-3 text-gray-300" />
            <p className="text-sm">No tasks yet. Submit your first inference task via the SDK.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {recentTasks.map((task) => (
              <div key={task.id} className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{task.modelId}</p>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{task.prompt || 'No prompt'}</p>
                </div>
                <div className="flex items-center gap-4 ml-4">
                  <span className="text-sm font-medium text-gray-700">{(task.bounty / 1e6).toFixed(1)} IMC</span>
                  <StatusBadge status={task.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
