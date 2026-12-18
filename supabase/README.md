# Reenvío a Enable Banking (Supabase Edge Function)

Enable Banking no acepta llamadas desde una web (CORS), así que la app pasa por esta función.
**No guarda nada ni tiene secretos**: la clave privada (`.pem`) y el ID de la aplicación se
importan en la app y se quedan en el iPhone. La app firma cada petición y la función solo la
reenvía a `https://api.enablebanking.com`.

## Instalar (desde el panel de Supabase, sin instalar nada)
1. Crea una cuenta y un proyecto gratis en https://supabase.com (región en Europa).
   No hace falta crear tablas: la base de datos no se usa.
2. Edge Functions → **Deploy a new function** → **Via Editor**.
3. Nombre: `enable-banking` (exactamente así). Borra el código de ejemplo, pega
   `functions/enable-banking/index.ts` y pulsa **Deploy function**.
4. En los ajustes de la función, **desactiva "Verify JWT"** (o "Enforce JWT verification") y guarda.
5. Copia la URL de la función en la app: Ajustes → Conexión con el banco. Vale cualquiera de las dos
   formas que enseña Supabase: `https://<tu-proyecto>.supabase.co/functions/v1/enable-banking` o
   `https://<tu-proyecto>.functions.supabase.co/enable-banking`.

Abrir esa URL en el navegador debe responder `No autorizado`: solo atiende a la app.
