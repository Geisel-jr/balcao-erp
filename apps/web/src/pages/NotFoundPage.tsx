import { MapPinOff } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/States';

export default function NotFoundPage() {
  return (
    <div className="px-8 py-16">
      <EmptyState
        icon={MapPinOff}
        title="Esta página não existe"
        action={
          <Link to="/">
            <Button variant="primary">Voltar ao início</Button>
          </Link>
        }
      >
        O endereço pode ter mudado ou o registro foi removido.
      </EmptyState>
    </div>
  );
}
