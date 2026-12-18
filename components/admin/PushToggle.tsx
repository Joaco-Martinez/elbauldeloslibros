'use client';

import { useEffect, useState } from 'react';

type State = 'cargando' | 'sin-soporte' | 'instalar-ios' | 'bloqueado' | 'apagado' | 'activo' | 'error';

function keyToBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register('/sw-admin.js', { scope: '/admin/' });
}

/** Botón "Activar avisos": suscribe este celular o compu a los avisos push del panel. */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<State>('cargando');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        // En iPhone las notificaciones solo andan con el panel agregado a la pantalla de inicio.
        setState(ios && !standalone ? 'instalar-ios' : 'sin-soporte');
        return;
      }
      if (Notification.permission === 'denied') return setState('bloqueado');
      try {
        const reg = await registration();
        const sub = await reg.pushManager.getSubscription();
        setState(sub ? 'activo' : 'apagado');
        // Se vuelve a mandar al servidor por si se perdió (cambio de claves, base nueva…).
        if (sub) void fetch('/api/admin/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub }) });
      } catch {
        setState('error');
      }
    })();
  }, []);

  if (!publicKey) return null;

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setState(permission === 'denied' ? 'bloqueado' : 'apagado');
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey!) }));
      const res = await fetch('/api/admin/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub, test: true }),
      });
      setState(res.ok ? 'activo' : 'error');
    } catch {
      setState('error');
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/admin/push', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState('apagado');
    } catch {
      setState('error');
    } finally {
      setBusy(false);
    }
  }

  const pill = 'btn h-9 px-4 text-[13px]';
  switch (state) {
    case 'cargando':
      return null;
    case 'activo':
      return (
        <button type="button" onClick={disable} disabled={busy} className={`${pill} bg-forest text-cream`} title="Tocá para desactivarlos en este dispositivo">
          🔔 Avisos activados
        </button>
      );
    case 'apagado':
    case 'error':
      return (
        <button type="button" onClick={enable} disabled={busy} className={`${pill} bg-mustard text-forest`}>
          {busy ? 'Activando…' : state === 'error' ? 'No se pudo: probá de nuevo' : '🔔 Activar avisos en este dispositivo'}
        </button>
      );
    case 'bloqueado':
      return <p className="text-[12px] font-bold">Avisos bloqueados: habilitá las notificaciones del sitio en el navegador.</p>;
    case 'instalar-ios':
      return (
        <p className="text-[12px] font-bold">
          Para recibir avisos en el iPhone: Compartir → &quot;Agregar a pantalla de inicio&quot; y abrí el panel desde ahí.
        </p>
      );
    case 'sin-soporte':
      return <p className="text-[12px] font-bold">Este navegador no recibe avisos. Probá con Chrome.</p>;
  }
}
