import { useEffect, useState } from 'react';
import { Plus, Wifi, WifiOff, Terminal, Copy, Check, Trash2, Key } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import { api } from '../../api';
import { ProviderNode } from '../../types';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

const HEARTBEAT_TIMEOUT = 30_000;

function isNodeOnline(node: ProviderNode): boolean {
  if (!node.lastHeartbeat) return false;
  return Date.now() - node.lastHeartbeat < HEARTBEAT_TIMEOUT;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button variant="secondary" size="sm" onClick={handleCopy}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied!' : label}
    </Button>
  );
}

function ConnectBanner() {
  const token = localStorage.getItem('imcloud_token') || '';
  const command = `im-cloud-provider.exe listen --token ${token}`;

  return (
    <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl p-5 mb-6">
      <div className="flex items-start gap-3">
        <Terminal className="h-5 w-5 text-indigo-600 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-indigo-900">Connect Your Provider Client</h3>
          <p className="text-xs text-indigo-700 mt-1 mb-3">
            Run this command to link your local GPU node to this dashboard account. The node will appear Online once the client is running.
          </p>
          <div className="flex items-center gap-2 mb-2">
            <code className="flex-1 bg-white/80 rounded-lg px-3 py-2 text-xs font-mono text-gray-800 border border-indigo-100 break-all select-all">
              {command}
            </code>
            <CopyButton text={command} label="Copy Cmd" />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Key className="h-3 w-3 text-indigo-400" />
              <span className="text-xs text-indigo-500">Token only:</span>
            </div>
            <code className="bg-white/60 rounded px-2 py-0.5 text-xs font-mono text-gray-600 max-w-[120px] truncate select-all">
              {token ? `${token.slice(0, 8)}...` : '—'}
            </code>
            <CopyButton text={token} label="Copy Token" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProviderNodes() {
  const [nodes, setNodes] = useState<ProviderNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProviderNode | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({ gpuModel: '', vramGb: 12, performanceScore: 10000 });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchNodes = () => {
    api.getProviderNodes()
      .then(setNodes)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchNodes(); }, []);

  useEffect(() => {
    const interval = setInterval(fetchNodes, 10_000);
    return () => clearInterval(interval);
  }, []);

  const handleAddNode = async () => {
    setError('');
    setSubmitting(true);
    try {
      await api.registerNode(form);
      setShowAdd(false);
      setForm({ gpuModel: '', vramGb: 12, performanceScore: 10000 });
      fetchNodes();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteNode(deleteTarget.id);
      setDeleteTarget(null);
      fetchNodes();
    } catch (err: any) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <>
      <PageHeader
        title="My Nodes"
        description="Monitor your GPU provider nodes"
        actions={
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4" /> Add Node
          </Button>
        }
      />

      <ConnectBanner />

      {nodes.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <div className="text-4xl mb-4">🖥️</div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No nodes registered</h3>
          <p className="text-sm text-gray-500 mb-6">Run the provider client with your dashboard token to register a node, or add one manually.</p>
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4" /> Add Node Manually
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {nodes.map((node) => {
            const online = isNodeOnline(node);
            return (
              <div key={node.id} className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-gray-900">{node.gpuModel}</h3>
                    <p className="text-xs text-gray-500 mt-0.5 font-mono truncate">{node.pubkey.slice(0, 8)}...{node.pubkey.slice(-4)}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {online ? (
                      <Wifi className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <WifiOff className="h-4 w-4 text-gray-400" />
                    )}
                    <StatusBadge status={online ? 'Online' : 'Offline'} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">VRAM</p>
                    <p className="text-sm font-semibold text-gray-900">{node.vramGb} GB</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Perf Score</p>
                    <p className="text-sm font-semibold text-gray-900">{node.performanceScore.toLocaleString()}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Reputation</p>
                    <p className="text-sm font-semibold text-gray-900">{node.reputation}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Tasks Done</p>
                    <p className="text-sm font-semibold text-gray-900">{node.tasksCompleted}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                  <p className="text-xs text-gray-500">
                    {online
                      ? 'Provider client running'
                      : node.lastHeartbeat
                        ? `Last seen ${new Date(node.lastHeartbeat).toLocaleTimeString()}`
                        : 'Never connected'}
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeleteTarget(node)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Node Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Register New Node">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}
        <div className="space-y-4">
          <Input
            id="gpuModel"
            label="GPU Model"
            placeholder="e.g., RTX 3060"
            value={form.gpuModel}
            onChange={(e) => setForm({ ...form, gpuModel: e.target.value })}
            required
          />
          <Input
            id="vramGb"
            label="VRAM (GB)"
            type="number"
            min={1}
            max={128}
            value={form.vramGb}
            onChange={(e) => setForm({ ...form, vramGb: parseInt(e.target.value) || 0 })}
            required
          />
          <Input
            id="perfScore"
            label="Performance Score"
            type="number"
            min={1}
            value={form.performanceScore}
            onChange={(e) => setForm({ ...form, performanceScore: parseInt(e.target.value) || 0 })}
            required
          />
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={() => setShowAdd(false)} className="flex-1">
              Cancel
            </Button>
            <Button onClick={handleAddNode} loading={submitting} className="flex-1">
              Register Node
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Node">
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Are you sure you want to delete <span className="font-semibold">{deleteTarget.gpuModel}</span>?
              {isNodeOnline(deleteTarget) && (
                <span className="block mt-2 text-amber-600 text-xs">
                  ⚠ This node is currently online. The provider client will stop receiving heartbeats.
                </span>
              )}
            </p>
            <p className="text-xs text-gray-500 font-mono bg-gray-50 rounded-lg px-3 py-2">
              {deleteTarget.pubkey.slice(0, 12)}...
            </p>
            <div className="flex gap-3 pt-2">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)} className="flex-1">
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDelete} loading={deleting} className="flex-1">
                Delete Node
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}