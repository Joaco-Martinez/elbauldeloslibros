'use client';

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import type { FinState } from '@/app/admin/numeros/actions';

/** Formulario del panel de números: muestra el error o el "listo" y se limpia al guardar. */
export function FinForm({
  action,
  children,
  submit,
  className = '',
  resetOnOk = true,
}: {
  action: (prev: FinState, form: FormData) => Promise<FinState>;
  children: ReactNode;
  submit: string;
  className?: string;
  resetOnOk?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FinState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (state.ok && resetOnOk) {
      ref.current?.reset();
      setKey((k) => k + 1); // reinicia también las líneas de libros
    }
  }, [state, resetOnOk]);

  return (
    <form ref={ref} action={formAction} className={className}>
      <div key={key} className="contents">
        {children}
      </div>
      <div className="col-span-full flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn h-11 bg-brick px-6 text-[14px] text-cream disabled:opacity-60">
          {pending ? 'Guardando…' : submit}
        </button>
        {(state.error || state.message) && (
          <p role={state.error ? 'alert' : 'status'} className={`text-[13px] font-bold ${state.error ? 'text-brick' : 'text-forest'}`}>
            {state.error ?? state.message}
          </p>
        )}
      </div>
    </form>
  );
}
