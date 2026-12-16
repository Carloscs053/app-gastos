# Reenvío a Enable Banking (Cloudflare Worker)

Enable Banking no acepta llamadas desde una web (CORS), así que la app pasa por este Worker.
**No guarda nada ni tiene secretos**: la clave privada (`.pem`) y el ID de la aplicación se
importan en la app y se quedan en el iPhone. La app firma cada petición y el Worker solo la
reenvía a `https://api.enablebanking.com`.

## Instalar
1. Cloudflare → Workers & Pages → Create application → Start with Hello World! → nombre `app-gastos-banco` → Deploy.
2. Edit code → pega `worker.js` → Deploy.
3. Si tenías secretos de la versión anterior (`EB_APP_ID`, `EB_PRIVATE_KEY`, `APP_TOKEN`), bórralos: ya no se usan.
4. Copia la dirección (`https://app-gastos-banco.<tu-subdominio>.workers.dev`) en la app: Ajustes → Conexión con el banco.

Abrir esa dirección en el navegador debe responder `No autorizado`: solo atiende a la app.
