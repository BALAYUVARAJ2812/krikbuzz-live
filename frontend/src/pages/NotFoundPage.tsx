import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export function NotFoundPage() {
  return (
    <div className="py-12 animate-fade-up">
      <EmptyState
        icon={<Compass className="h-5 w-5" />}
        title="Page not found"
        description="That route doesn't exist in Krikbuzz Live. Head back to the live match centre or home screen."
        action={
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-xl bg-[#C7F464] px-5 text-sm font-semibold text-[#080B12] hover:bg-[#d4fa7d]"
          >
            Back to Home
          </Link>
        }
      />
    </div>
  );
}
