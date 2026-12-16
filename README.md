# Mis gastos

App web instalable (PWA) para llevar los gastos e ingresos de mi cuenta personal desde el iPhone.

- **Sin servidor:** los datos se guardan solo en el móvil (IndexedDB). Hay copia de seguridad en JSON desde Ajustes.
- **Importar del banco:** CSV de imaginBank/CaixaBank (o cualquier banco con columnas Fecha / Concepto / Importe). Reimportar el mismo archivo no duplica.
- **Categorías automáticas** con reglas (por ejemplo, “mercadona” → Supermercado). Puedes crear las tuyas al editar un movimiento.

## Desarrollo

```bash
npm install
npm run dev     # http://localhost:5173/app-gastos/
npm test        # tests del importador y formatos
npm run build
```

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/lib/db.ts` | Base de datos local (Dexie sobre IndexedDB) |
| `src/lib/importar.ts` | Lee el CSV del banco y lo convierte en movimientos |
| `src/lib/categorias.ts` | Categorías y reglas automáticas |
| `src/lib/formato.ts` | Euros, fechas y meses en español |
| `src/components/` | Pantallas: Resumen, Movimientos, Ajustes y el formulario |

## Instalar en el iPhone

1. Abre la URL de GitHub Pages en **Safari**.
2. Botón Compartir → **Añadir a pantalla de inicio**.
3. Ábrela desde el icono: funciona sin conexión.

## Publicación

Cada push a `main` la publica en GitHub Pages (`.github/workflows/deploy.yml`).
Hay que activar una vez: Settings → Pages → Source: **GitHub Actions**.

## Conexión con el banco

Movimientos automáticos (solo lectura) de imaginBank con [Enable Banking](https://enablebanking.com) (PSD2).

- El ID de la aplicación y la clave privada (`.pem`) se importan en la app y se quedan en el iPhone; la clave como
  `CryptoKey` no extraíble (`src/lib/enablebanking.ts`). La app firma cada petición.
- La API de Enable Banking no acepta llamadas desde una web (CORS), así que las peticiones pasan por una Edge Function de Supabase
  (`supabase/functions/enable-banking/index.ts`, instrucciones en `supabase/README.md`) que solo las reenvía: no guarda nada ni tiene secretos.

## Privacidad

Este repositorio es **público**. Nunca se suben extractos, copias de seguridad, importes reales ni claves.
Los tests usan datos inventados. Cualquier configuración privada irá en un archivo ignorado por git (ver `.gitignore`).
