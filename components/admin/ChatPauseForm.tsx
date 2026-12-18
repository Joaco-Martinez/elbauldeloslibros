import { pauseChat, resumeChat } from '@/app/admin/instagram/actions';

/** Pausar / reactivar el agente de Instagram en un chat. `pedido`: para refrescar la página del pedido. */
export function ChatPauseForm({ chatId, paused, orderId }: { chatId: string; paused: string | null; orderId?: string }) {
  return paused ? (
    <form action={resumeChat} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="chat" value={chatId} />
      {orderId && <input type="hidden" name="pedido" value={orderId} />}
      <span className="rounded-full bg-mustard px-3 py-1 text-[12px] font-bold text-forest">Agente en pausa · {paused}</span>
      <button type="submit" className="btn h-9 border-[1.5px] border-ink px-4 text-[13px]">
        Que vuelva a contestar
      </button>
    </form>
  ) : (
    <form action={pauseChat} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="chat" value={chatId} />
      {orderId && <input type="hidden" name="pedido" value={orderId} />}
      <span className="rounded-full bg-forest px-3 py-1 text-[12px] font-bold text-cream">Agente contestando</span>
      <select name="horas" defaultValue="24" aria-label="Por cuánto tiempo" className="h-9 rounded-[10px] border-[1.5px] border-ink bg-cream px-2 text-[13px] font-medium">
        <option value="3">3 horas</option>
        <option value="24">1 día</option>
        <option value="168">1 semana</option>
      </select>
      <button type="submit" className="btn h-9 border-[1.5px] border-ink px-4 text-[13px]">
        Pausar (contesto yo)
      </button>
    </form>
  );
}
