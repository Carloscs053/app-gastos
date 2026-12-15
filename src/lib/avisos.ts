/**
 * Globo con número en el icono de la app (como el de Mensajes).
 * En iPhone solo funciona con la app añadida a la pantalla de inicio (iOS 16.4+)
 * y con permiso de notificaciones. No necesita servidor.
 */
export const badgeDisponible = () => 'setAppBadge' in navigator

export function ponerGlobo(n: number) {
  if (!badgeDisponible()) return
  const p = n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()
  p.catch(() => {})
}

export const permisoAvisos = (): NotificationPermission | 'no-disponible' =>
  'Notification' in window ? Notification.permission : 'no-disponible'

/** Hay que llamarlo desde un toque del usuario (iOS lo exige). */
export async function pedirPermisoAvisos() {
  if (!('Notification' in window)) return 'no-disponible' as const
  return Notification.requestPermission()
}
