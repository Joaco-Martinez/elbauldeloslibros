# Agente de Instagram

Responde solo los mensajes directos de Instagram del Baúl con Claude, usando los precios y el stock de la web en ese momento.

- Ayuda a elegir el libro: ve las fotos que mandan (una tapa, una captura) y se fija si está en stock y cuánto sale.
- **Arma el pedido por el chat**: pregunta provincia y localidad, calcula el envío con las mismas tarifas de la web, pregunta cómo paga, pide los datos (nombre, email, celular y, si hace falta, la dirección), muestra el resumen con el total y **recién crea el pedido cuando el cliente dice que sí**.
- El pedido queda cargado en el panel igual que uno de la web (con la etiqueta **Instagram**), descuenta stock y le llega el mail al cliente.
- Le pasa al cliente el **código del pedido** (lo ve en `/seguimiento`), el link de seguimiento y:
  - con Mercado Pago, el link para pagar;
  - con transferencia, el alias / CVU y el total, y le pide que mande el comprobante por el chat.
- Si el cliente manda el **comprobante** (foto o PDF) por Instagram, lo guarda en el pedido y te avisa. El pago lo confirmás vos desde el panel: el agente nunca lo da por confirmado.
- Si el cliente pide una persona (o es un reclamo, un cambio, un libro que no hay…), te avisa por mail y push y se calla en ese chat 12 horas.
- Si respondés vos a mano en un chat, el agente se calla en ese chat por 12 horas (`IG_PAUSA_HORAS`).
- **Panel → Instagram**: prender o apagar el agente, ver los últimos chats con sus pedidos y pausar o reactivar el agente en cada chat. También se apaga con `IG_AGENTE_APAGADO=1` en Vercel y Redeploy.

Código: `app/api/instagram/webhook/route.ts` y `lib/instagram/` (las instrucciones del agente están en `lib/instagram/agent.ts` y sus herramientas en `lib/instagram/tools.ts`).

## 1. Clave de Claude

1. Entrá a https://platform.claude.com y creá una cuenta. Es distinta de la de claude.ai.
2. En **Billing**, cargá crédito. Con 5 o 10 dólares alcanza para empezar.
3. En **API keys**, creá una clave.
4. En Vercel, entrá a **Settings → Environment Variables** y agregá `ANTHROPIC_API_KEY` con esa clave, en Production.

## 2. App de Meta e Instagram

La cuenta de Instagram tiene que ser **profesional** (de empresa o de creador).

1. Entrá a https://developers.facebook.com, iniciá sesión y tocá **Mis apps → Crear app**. Elegí el caso de uso **Administrar mensajes y contenido en Instagram**.
2. Dentro de la app, abrí **Configuración de la API con inicio de sesión de Instagram**.
3. **Generar tokens de acceso:** agregá la cuenta del Baúl, iniciá sesión con Instagram y copiá el token. En Vercel va como `IG_ACCESS_TOKEN`.
4. **Secreto de la app de Instagram:** está en la misma pantalla. Copialo. En Vercel va como `IG_APP_SECRET`.
5. Inventá una palabra cualquiera, por ejemplo `baul-2026-libros`. En Vercel va como `IG_VERIFY_TOKEN`.
6. **Configurar webhooks:**
   - URL de devolución de llamada: `https://www.elbauldeloslibros.com.ar/api/instagram/webhook`
   - Token de verificación: la palabra del paso 5.
   - Tocá **Verificar y guardar** y suscribite al campo **messages**.
7. En Vercel, hacé **Redeploy** para que tome las variables nuevas.
8. En la app de Instagram del celular, andá a **Configuración → Mensajes y respuestas a historias → Herramientas conectadas** y activá **Permitir acceso a los mensajes**.

Mientras la app de Meta esté en modo desarrollo, el agente solo funciona con las cuentas que tienen un rol en la app. La del Baúl ya lo tiene.

Si hace falta, Meta pide pasarla a modo publicado y revisar el permiso `instagram_business_manage_messages`.

## 3. Probarlo

Desde otra cuenta de Instagram, mandale un mensaje al Baúl, por ejemplo: "Hola, quiero más información". Después probá un pedido completo: elegí un libro, decí de dónde sos, elegí transferencia, pasá tus datos y confirmá. Tiene que aparecer en Panel → Pedidos con la etiqueta Instagram. Mandá una captura cualquiera como comprobante y fijate que quede en el pedido. Al terminar, cancelá ese pedido de prueba desde el panel (devuelve el stock).

La respuesta tarda unos 10 a 20 segundos, porque espera por si el cliente manda varios mensajes seguidos.

Si no responde, revisá en Vercel → **Logs** si aparecen líneas con `[instagram]`.

## Costos

- **Instagram:** gratis.
- **Claude:** se cobra por uso. Las instrucciones con el catálogo quedan en caché, así que una respuesta común cuesta del orden de 1 a 2 centavos de dólar; las que calculan o crean un pedido hacen 2 o 3 consultas y cuestan un poco más.
- **Control:** el gasto se ve en platform.claude.com → **Usage**. Ahí también se puede poner un límite mensual.

## Datos que guarda

En Upstash, con las claves `ig:*`:

- Los últimos 30 mensajes de cada chat. Se borran solos a los 7 días sin actividad.
- Las marcas de pausa y de aviso. Se borran solas en 1 o 2 días.
- Los pedidos que armó en cada chat (60 días) y el @usuario de cada cliente (30 días).
- La lista de chats del panel y el interruptor de prendido / apagado.

## 4. Avisos en el celular (push)

Te llega una notificación por cada pedido nuevo (de la web o de Instagram), comprobante recibido, pago acreditado en Mercado Pago y cliente de Instagram que pide una persona. Los mails siguen llegando igual.

1. En la compu, en la carpeta del proyecto, corré `npx web-push generate-vapid-keys`. Te da dos claves.
2. En Vercel → **Settings → Environment Variables**, agregá `VAPID_PUBLIC_KEY` (la "Public Key") y `VAPID_PRIVATE_KEY` (la "Private Key"), en Production. Redeploy.
3. Abrí el panel en el celular:
   - **Android (Chrome):** entrá a `/admin` y tocá **🔔 Activar avisos en este dispositivo**. Conviene instalarlo: menú ⋮ → **Agregar a la pantalla principal**.
   - **iPhone:** primero, en Safari, Compartir → **Agregar a pantalla de inicio**. Abrí el panel desde ese ícono y recién ahí tocá **Activar avisos** (iPhone solo manda avisos a apps instaladas).
4. Te llega un aviso de prueba. Repetí en cada celular o compu donde quieras recibirlos.

Para dejar de recibirlos en un dispositivo, tocá **🔔 Avisos activados** en el panel. Si cambiás las claves VAPID, hay que volver a activarlos en cada dispositivo.
