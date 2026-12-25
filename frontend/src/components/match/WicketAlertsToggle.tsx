import { Bell, BellOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { buildApiUrl } from '../../lib/api';
import { authorizedFetch } from '../../lib/realtime';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function WicketAlertsToggle({ matchSlug = 'demo' }: { matchSlug?: string }) {
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'denied',
  );

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (active && sub) setEnabled(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [supported]);

  if (!supported) {
    return (
      <span
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#101622] px-3 text-xs text-[#667085]"
        title="Browser push notifications are not supported in this browser"
      >
        <BellOff className="h-3.5 w-3.5" />
        Alerts Unsupported
      </span>
    );
  }

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);

    try {
      const reg = await navigator.serviceWorker.ready;

      if (enabled) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await authorizedFetch('/api/push/unsubscribe', {
            method: 'POST',
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe();
        }
        setEnabled(false);
        toast.info('Wicket push notifications disabled');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setDenied(permission === 'denied');
        toast.error(
          permission === 'denied'
            ? 'Notification permission denied in browser settings.'
            : 'Notification permission dismissed.',
        );
        return;
      }

      const keyRes = await fetch(buildApiUrl('/api/push/vapid-public-key'));
      const keyBody = (await keyRes.json().catch(() => ({}))) as {
        publicKey?: string;
        message?: string;
      };
      if (!keyRes.ok || !keyBody.publicKey) {
        toast.error(keyBody.message || 'Push notifications are not configured on the server.');
        return;
      }

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyBody.publicKey),
      });

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Incomplete browser push subscription.');
      }

      const saveRes = await authorizedFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          matchSlug,
          subscription: {
            endpoint: json.endpoint,
            keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          },
        }),
      });

      if (!saveRes.ok) {
        throw new Error('Failed to save push subscription on server.');
      }

      setEnabled(true);
      setDenied(false);
      toast.success('Wicket alerts enabled!', {
        description: 'You will be notified only when a wicket falls.',
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update wicket alerts.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy || denied}
      title={denied ? 'Notifications blocked in browser settings' : 'Toggle wicket push alerts'}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors disabled:opacity-50 ${
        enabled
          ? 'border-[#C7F464]/50 bg-[#C7F464]/12 text-[#C7F464]'
          : 'border-white/10 bg-[#101622] text-[#F5F7FA] hover:border-white/20 hover:bg-[#151D2B]'
      }`}
    >
      {enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5 text-[#98A2B3]" />}
      <span>{busy ? 'Updating...' : denied ? 'Alerts Blocked' : enabled ? 'Wicket Alerts On' : 'Wicket Alerts'}</span>
    </button>
  );
}
