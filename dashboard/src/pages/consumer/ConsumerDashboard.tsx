import { useEffect, useState, useRef } from 'react';
import { ListTodo, DollarSign, CheckCircle, Clock, Zap, Send, Bot, User, Loader2 } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import StatCard from '../../components/ui/StatCard';
import Button from '../../components/ui/Button';
import { api } from '../../api';
import { DashboardStats, Task } from '../../types';
import StatusBadge from '../../components/ui/StatusBadge';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

/** Works in non-secure contexts (HTTP) where crypto.randomUUID() is unavailable */
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status?: 'sending' | 'pending' | 'assigned' | 'completed' | 'failed';
  taskId?: string;
}

const MODEL_OPTIONS = [
  { id: 'llama3.2:1b', label: 'Llama 3.2 1B', desc: 'Fast & tiny' },
  { id: 'llama3.2:3b', label: 'Llama 3.2 3B', desc: 'Balanced' },
  { id: 'gemma2:2b', label: 'Gemma 2 2B', desc: 'Google small' },
  { id: 'phi3:mini', label: 'Phi-3 Mini', desc: 'Microsoft' },
];

function InferenceChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [modelId, setModelId] = useState('llama3.2:1b');
  const [bounty, setBounty] = useState('0.5');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(scrollToBottom, [messages]);

  const pollForResult = async (taskId: string, msgId: string) => {
    const maxAttempts = 150; // 150 * 2s = 5min max wait
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const res = await api.getTaskResult(taskId);
        if (res.status === 'Completed') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? { ...m, content: res.result_data || 'No result data', status: 'completed', taskId }
                : m
            )
          );
          return;
        }
        if (res.status === 'Failed' || res.status === 'TimedOut') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msgId
                ? { ...m, content: 'Task failed or timed out.', status: 'failed', taskId }
                : m
            )
          );
          return;
        }
        // Update status for intermediate states
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.status !== res.status
              ? { ...m, status: res.status as ChatMessage['status'] }
              : m
          )
        );
      } catch {
        // ignore poll errors
      }
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, content: 'Timed out waiting for result.', status: 'failed' } : m
      )
    );
  };

  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || sending) return;

    const userMsgId = uuid();
    const botMsgId = uuid();

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: prompt },
      { id: botMsgId, role: 'assistant', content: '', status: 'sending' },
    ]);
    setInput('');
    setSending(true);

    try {
      const bountyLamports = Math.round(parseFloat(bounty) * 1e9);
      if (bountyLamports <= 0) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId ? { ...m, content: 'Bounty must be greater than 0', status: 'failed' } : m
          )
        );
        setSending(false);
        return;
      }
      const res = await api.submitInference(modelId, prompt, bountyLamports);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId ? { ...m, status: 'pending', taskId: res.task_id } : m
        )
      );
      pollForResult(res.task_id, botMsgId);
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId ? { ...m, content: `Error: ${err.message}`, status: 'failed' } : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const statusLabel: Record<string, string> = {
    sending: 'Submitting...',
    pending: 'Waiting for provider...',
    assigned: 'Provider is generating...',
    completed: '',
    failed: '',
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 flex flex-col h-[520px]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-brand-600" />
          <h2 className="text-sm font-semibold text-gray-900">Inference Chat</h2>
        </div>
        <select
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          {MODEL_OPTIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} — {m.desc}
            </option>
          ))}
        </select>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-gray-400">
            <Bot className="h-10 w-10 mb-2" />
            <p className="text-sm">Send a prompt to run inference on a provider node</p>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="shrink-0 w-7 h-7 rounded-full bg-brand-100 flex items-center justify-center mt-0.5">
                <Bot className="h-4 w-4 text-brand-600" />
              </div>
            )}
            <div
              className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-900'
              }`}
            >
              {msg.role === 'user' ? (
                <p>{msg.content}</p>
              ) : msg.status === 'completed' ? (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              ) : msg.status === 'failed' ? (
                <p className="text-red-600">{msg.content}</p>
              ) : (
                <div className="flex items-center gap-2 text-gray-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{statusLabel[msg.status || 'sending'] || 'Processing...'}</span>
                </div>
              )}
            </div>
            {msg.role === 'user' && (
              <div className="shrink-0 w-7 h-7 rounded-full bg-brand-600 flex items-center justify-center mt-0.5">
                <User className="h-4 w-4 text-white" />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="px-4 py-3 border-t border-gray-200 shrink-0 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative w-28 shrink-0">
            <DollarSign className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            <input
              type="number"
              min="0.001"
              step="0.1"
              value={bounty}
              onChange={(e) => setBounty(e.target.value)}
              className="w-full rounded-lg border border-gray-300 pl-7 pr-8 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              placeholder="Bounty"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">IMC</span>
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a prompt... (Enter to send)"
            rows={1}
            className="flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
          />
          <Button onClick={handleSend} disabled={!input.trim() || sending || !bounty || parseFloat(bounty) <= 0} size="md">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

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
        description="Run AI inference tasks and monitor spending"
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Total Spent"
          value={`${((stats?.totalSpent || 0) / 1e9).toFixed(6)} IMC`}
          icon={<DollarSign className="h-5 w-5" />}
          color="brand"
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

      {/* Main content: Chat + Recent Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <InferenceChat />

        {/* Recent Tasks */}
        <div className="bg-white rounded-xl border border-gray-200 flex flex-col">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
            <h2 className="text-base font-semibold text-gray-900">Recent Tasks</h2>
            <ListTodo className="h-4 w-4 text-gray-400" />
          </div>
          <div className="flex-1 overflow-y-auto">
            {recentTasks.length === 0 ? (
              <div className="px-6 py-12 text-center text-gray-500">
                <ListTodo className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                <p className="text-sm">No tasks yet. Use the chat to submit inference.</p>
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
                      <span className="text-sm font-medium text-gray-700">{(task.bounty / 1e9).toFixed(6)} IMC</span>
                      <StatusBadge status={task.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
