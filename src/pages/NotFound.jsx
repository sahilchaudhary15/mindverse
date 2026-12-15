import { Link } from 'react-router-dom';
import { Telescope } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState.jsx';
import Button from '../components/ui/Button.jsx';

export default function NotFound() {
  return (
    <EmptyState
      icon={Telescope}
      title="Lost in the multiverse"
      text="This page doesn't exist in any universe we know of."
      action={
        <Link to="/">
          <Button>Back to Home</Button>
        </Link>
      }
    />
  );
}
