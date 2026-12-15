import { DatabaseZap } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Card from '../components/ui/Card.jsx';

export default function ConfigMissing() {
  return (
    <AuthLayout>
      <Card>
        <DatabaseZap className="w-9 h-9 mb-3 text-brand-purple" />
        <h1 className="text-xl font-bold mb-2">Supabase is not configured</h1>
        <p className="text-sm mv-muted mb-3">
          Create a <code>.env</code> file in the project root (copy <code>.env.example</code>) with your project values, then
          restart the dev server:
        </p>
        <pre className="mv-surface-2 rounded-xl p-3 text-xs overflow-x-auto">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}
        </pre>
        <p className="text-xs mv-muted mt-3">Use only the public anon key here. Never put a service-role key in frontend code.</p>
      </Card>
    </AuthLayout>
  );
}
