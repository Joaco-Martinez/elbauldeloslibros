# Agente de Instagram

Responde solo los mensajes directos de Instagram del Baúl con Claude, usando los precios y el stock de la web en ese momento.

- Ayuda a elegir y siempre manda a comprar a la web: no toma pedidos por chat ni pasa el alias.
- Cuando alguien quiere comprar, o necesita una persona, llega un mail a `ORDER_EMAIL` (o a `GMAIL_USER`).
- Si respondés vos a mano en un chat, el agente se calla en ese chat por 12 horas (`IG_PAUSA_HORAS`).
- Si el cliente pide una persona, el agente le avisa, te manda el mail y también se calla 12 horas.
- Para apagarlo del todo: `IG_AGENTE_APAGADO=1` en Vercel y Redeploy.

Código: `app/api/instagram/webhook/route.ts` y `lib/instagram/` (las instrucciones del agente están en `lib/instagram/agent.ts`).

## 1. Clave de Claude

1. Entrá a https://console.anthropic.com y creá una cuenta. Es distinta de la de claude.ai.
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

Desde otra cuenta de Instagram, mandale un mensaje al Baúl, por ejemplo: "Hola, quiero más información".

La respuesta tarda unos 10 a 20 segundos, porque espera por si el cliente manda varios mensajes seguidos.

Si no responde, revisá en Vercel → **Logs** si aparecen líneas con `[instagram]`.

## Costos

- **Instagram:** gratis.
- **Claude:** se cobra por uso. Las instrucciones con el catálogo quedan en caché, así que cada respuesta cuesta del orden de 1 a 2 centavos de dólar.
- **Control:** el gasto se ve en console.anthropic.com → **Usage**. Ahí también se puede poner un límite mensual.

## Datos que guarda

En Upstash, con las claves `ig:*`:

- Los últimos 30 mensajes de cada chat. Se borran solos a los 7 días sin actividad.
- Las marcas de pausa y de aviso. Se borran solas en 1 o 2 días.
