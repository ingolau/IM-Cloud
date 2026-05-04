interface StatusBadgeProps {
  status: 'Pending' | 'Assigned' | 'Completed' | 'Failed' | 'Active' | 'Inactive' | 'Online' | 'Offline';
}

const statusStyles: Record<string, string> = {
  Pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Assigned: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  Completed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Failed: 'bg-red-50 text-red-700 ring-red-600/20',
  Active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Inactive: 'bg-gray-50 text-gray-600 ring-gray-500/20',
  Online: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Offline: 'bg-gray-50 text-gray-600 ring-gray-500/20',
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${statusStyles[status] || 'bg-gray-50 text-gray-600 ring-gray-500/20'}`}>
      {status}
    </span>
  );
}
