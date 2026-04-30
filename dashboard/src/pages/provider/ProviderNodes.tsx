import { useEffect, useState } from 'react';
import { Plus, Power, PowerOff } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import { api } from '../../api';
import { ProviderNode } from '../../types';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

export default function ProviderNodes() {
  const [nodes, setNodes] = useState<ProviderNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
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

  const handleToggle = async (nodeId: string, active: boolean) => {
    try {
      await api.toggleNode(nodeId, !active);
      fetchNodes();
    } catch (err: any) {
      console.error(err);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <>
      <PageHeader
        title="My Nodes"
        description="Manage your GPU provider nodes"
        actions={
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4" /> Add Node
          </Button>
        }
      />

      {nodes.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <div className="text-4xl mb-4">🖥️</div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No nodes registered</h3>
          <p className="text-sm text-gray-500 mb-6">Add your first GPU node to start earning tokens.</p>
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4" /> Add Your First Node
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {nodes.map((node) => (
            <div key={node.id} className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">{node.gpuModel}</h3>
                  <p className="text-xs text-gray-500 mt-0.5 font-mono">{node.pubkey.slice(0, 8)}...{node.pubkey.slice(-4)}</p>
                </div>
                <StatusBadge status={node.isActive ? 'Active' : 'Inactive'} />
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
                <p className="text-xs text-gray-500">Last seen: {new Date(node.lastSeen).toLocaleString()}</p>
                <Button
                  variant={node.isActive ? 'danger' : 'primary'}
                  size="sm"
                  onClick={() => handleToggle(node.id, node.isActive)}
                >
                  {node.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                  {node.isActive ? 'Stop' : 'Start'}
                </Button>
              </div>
            </div>
          ))}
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
    </>
  );
}
