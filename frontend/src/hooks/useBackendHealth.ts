import { useCallback, useEffect, useState } from 'react';
import { fetchBackendHealth, type HealthResponse } from '../lib/api';

export function useBackendHealth() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    try {
      const data = await fetchBackendHealth(controller.signal);
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Backend offline');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return { health, loading, error, recheck: check };
}
