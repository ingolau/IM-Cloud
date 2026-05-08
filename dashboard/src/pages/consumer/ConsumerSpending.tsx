import { useEffect, useState } from 'react';
import { DollarSign } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/ui/StatCard';
import { api } from '../../api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

export default function ConsumerTasks() {
  const [spending, setSpending] = useState<{ date: string; spent: number }[]>([]);
  const [totalSpent, setTotalSpent] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getConsumerSpending()
      .then((data) => {
        setSpending(data.daily);
        const total = data.daily.reduce((sum, d) => sum + d.spent, 0);
        setTotalSpent(total);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const chartData = spending.map((d) => ({
    ...d,
    spent: d.spent / 1e9,
  }));

  return (
    <>
      <PageHeader title="Spending" description="Track your inference task spending over time" />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatCard title="Total Spent" value={`${(totalSpent / 1e9).toFixed(6)} IMC`} icon={<DollarSign className="h-5 w-5" />} color="brand" />
        <StatCard title="This Week" value={`${chartData.slice(-7).reduce((s, d) => s + d.spent, 0).toFixed(6)} IMC`} icon={<DollarSign className="h-5 w-5" />} color="amber" />
        <StatCard title="Avg Per Day" value={`${(chartData.reduce((s, d) => s + d.spent, 0) / Math.max(chartData.length, 1)).toFixed(6)} IMC`} icon={<DollarSign className="h-5 w-5" />} color="blue" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Spending Over Time</h2>
        {chartData.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            <DollarSign className="h-10 w-10 mx-auto mb-3 text-gray-300" />
            <p className="text-sm">No spending data yet. Submit tasks to see your usage.</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={350}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#94a3b8" />
              <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" />
              <Tooltip
                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                formatter={(value: number) => [`${value.toFixed(6)} IMC`, 'Spent']}
              />
              <Area type="monotone" dataKey="spent" stroke="#f59e0b" strokeWidth={2} fill="url(#spendGradient)" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </>
  );
}
