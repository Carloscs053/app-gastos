# Servidor de conexión con el banco

Cloudflare Worker de un solo archivo (`worker.js`, sin dependencias) que hace de puente entre la app
y [Enable Banking](https://enablebanking.com) (PSD2, solo lectura). No guarda nada.

## Instalarlo (desde el panel de Cloudflare, sin instalar nada)

> Hazlo desde un dispositivo personal, no desde un ordenador del trabajo.

1. Cloudflare → **Workers & Pages → Create → Create Worker**. Nombre: `app-gastos-banco` → **Deploy**.
2. **Edit code** → borra lo que hay, pega el contenido de `worker.js` → **Deploy**.
3. **Settings → Variables and Secrets → Add** (tipo *Secret* en los tres):
   - `EB_APP_ID`: el *Application ID* de tu aplicación en Enable Banking.
   - `EB_PRIVATE_KEY`: el contenido completo del `.pem` (incluidas las líneas `-----BEGIN PRIVATE KEY-----` y `-----END PRIVATE KEY-----`).
   - `APP_TOKEN`: la clave que genera la app en **Ajustes → Conexión con el banco**.
4. Copia la dirección del Worker (`https://app-gastos-banco.<tu-subdominio>.workers.dev`) y pégala en la app.

## Seguridad

- Solo responde a peticiones con `Authorization: Bearer <APP_TOKEN>` y desde `https://carloscs053.github.io`.
- La clave privada y el token solo existen como secretos cifrados en Cloudflare. **Nunca en este repositorio.**
- La sesión del banco (válida 180 días como máximo) la guarda tu móvil, no el servidor.
- Para cortar el acceso: *Desconectar* en la app, revocar el permiso en imaginBank, o borrar la aplicación en Enable Banking.

## Rutas (todas `POST`, JSON)

| Ruta | Cuerpo | Respuesta |
|---|---|---|
| `/bancos` | — | lista de bancos de España |
| `/conectar` | `{ banco, estado }` | `{ url }` de autorización del banco |
| `/sesion` | `{ code }` | `{ sesion, cuentas, validoHasta }` |
| `/movimientos` | `{ cuentas, desde }` | `{ movimientos: [{ fecha, concepto, importe, referencia }] }` |
| `/desconectar` | `{ sesion }` | `{ ok }` |
