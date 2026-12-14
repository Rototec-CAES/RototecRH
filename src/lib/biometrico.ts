import type { AreaBiotime, HuellaBiotime } from '@/types'

/**
 * Estado del empleado frente al reloj biométrico, del peor al mejor:
 * - SIN_BIOMETRICO: no tiene código BioTime en RRHH (p. ej. carga masiva). No aparece en el reloj.
 * - NO_EN_BIOTIME: tiene código en RRHH pero ese código no existe (o fue eliminado) en BioTime.
 * - FALTA_HUELLA: está en BioTime pero todavía no se le enroló ninguna huella.
 * - CON_HUELLA: listo para marcar.
 * - NO_APLICA: de baja y sin código.
 * - SIN_DATO: tiene código pero aún no se pudo consultar BioTime (cargando o error).
 */
export type EstadoBiometrico =
  | 'SIN_BIOMETRICO'
  | 'NO_EN_BIOTIME'
  | 'FALTA_HUELLA'
  | 'CON_HUELLA'
  | 'NO_APLICA'
  | 'SIN_DATO'

export interface InfoBiometrico {
  estado: EstadoBiometrico
  codigo: number | null
  huella: HuellaBiotime | null
}

export function infoBiometrico(
  codigo: number | null | undefined,
  activo: boolean,
  huellas: Map<number, HuellaBiotime> | undefined,
): InfoBiometrico {
  if (codigo == null) return { estado: activo ? 'SIN_BIOMETRICO' : 'NO_APLICA', codigo: null, huella: null }
  if (!huellas) return { estado: 'SIN_DATO', codigo, huella: null }
  const h = huellas.get(codigo) ?? null
  if (!h || h.eliminadoEnBiotime) return { estado: 'NO_EN_BIOTIME', codigo, huella: h }
  return { estado: h.huellas > 0 ? 'CON_HUELLA' : 'FALTA_HUELLA', codigo, huella: h }
}

export const ETIQUETA_ESTADO_BIO: Record<EstadoBiometrico, string> = {
  SIN_BIOMETRICO: 'Sin registrar en BioTime',
  NO_EN_BIOTIME: 'Código no existe en BioTime',
  FALTA_HUELLA: 'Falta huella en el reloj',
  CON_HUELLA: 'Con huella',
  NO_APLICA: '',
  SIN_DATO: '',
}

/**
 * Qué significa cada estado, qué falta y quién lo resuelve. Se muestra en la ayuda del listado.
 * El proceso siempre es: 1) registrar en BioTime (RRHH, en este sistema) → 2) huella (encargado, en el reloj).
 */
export const AYUDA_ESTADO_BIO: Record<
  'SIN_BIOMETRICO' | 'FALTA_HUELLA' | 'CON_HUELLA' | 'NO_EN_BIOTIME',
  { paso: string; significa: string; quien: string }
> = {
  SIN_BIOMETRICO: {
    paso: 'Paso 1 pendiente',
    significa: 'El empleado no existe en BioTime y no tiene código. En el reloj no aparece.',
    quien: 'RRHH, en este sistema: botón de huella de la fila o “Registrar pendientes”.',
  },
  FALTA_HUELLA: {
    paso: 'Paso 2 pendiente',
    significa:
      'Ya está en BioTime y tiene código, pero todavía no se le registró ninguna huella. BioTime lo envía solo a los relojes de su área: si no aparece en el reloj, el área no coincide o el reloj está desconectado.',
    quien: 'Encargado del reloj: M/OK → Usuarios → buscar el código → Editar → Huella. Si no aparece: TI revisa el área en BioTime.',
  },
  CON_HUELLA: {
    paso: 'Completo',
    significa: 'Tiene código y al menos una huella. Ya puede marcar.',
    quien: 'Nadie. Se recomiendan 2 dedos (índice derecho e izquierdo).',
  },
  NO_EN_BIOTIME: {
    paso: 'Revisar',
    significa: 'En RRHH tiene un código, pero ese código no existe (o fue eliminado) en BioTime.',
    quien: 'TI: revisar en la web de BioTime.',
  },
}

/** 'AAAA-MM-DDTHH:mm:ss' (hora local del servidor) → 'DD/MM/AAAA HH:mm', sin pasar por Date (no se corre la zona). */
export function formatFechaHuella(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : '—'
}

/** Horas sin contacto tras las que un reloj se considera desconectado del servidor de BioTime. */
const HORAS_RELOJ_DESCONECTADO = 24

/** 'AAAA-MM-DDTHH:mm:ss' (hora local, sin zona) → milisegundos, leído como hora local del navegador. */
function msLocal(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(iso)
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)).getTime() : null
}

export function relojDesconectado(ultimaConexion: string | null, ahora = Date.now()): boolean {
  const ms = ultimaConexion ? msLocal(ultimaConexion) : null
  return ms == null || ahora - ms > HORAS_RELOJ_DESCONECTADO * 3600_000
}

export type ProblemaArea = 'SIN_AREA' | 'SIN_RELOJ' | 'RELOJ_DESCONECTADO'

/**
 * Por qué un empleado que está en BioTime podría no aparecer en el reloj. BioTime solo envía el usuario a
 * los relojes de sus áreas, así que: sin área → a ningún reloj; área sin reloj → a ninguno;
 * todos sus relojes sin contacto reciente → la orden queda en cola. null = no se detecta problema
 * (o no hay datos de áreas).
 */
export function problemaArea(areas: AreaBiotime[] | null | undefined): ProblemaArea | null {
  if (areas == null) return null
  if (areas.length === 0) return 'SIN_AREA'
  const relojes = areas.flatMap((a) => a.relojes)
  if (relojes.length === 0) return 'SIN_RELOJ'
  if (relojes.every((r) => relojDesconectado(r.ultimaConexion))) return 'RELOJ_DESCONECTADO'
  return null
}

export const TEXTO_PROBLEMA_AREA: Record<ProblemaArea, string> = {
  SIN_AREA: 'No tiene área en BioTime: no se envía a ningún reloj.',
  SIN_RELOJ: 'Su área no tiene ningún reloj asignado: no se envía a ningún reloj.',
  RELOJ_DESCONECTADO: `Los relojes de su área no se conectan al servidor hace más de ${HORAS_RELOJ_DESCONECTADO} h: el usuario no les llega.`,
}

/** 'PLANTA (GARITA, BODEGA) · OFICINAS (RECEPCIÓN)' para tooltips. */
export function textoAreas(areas: AreaBiotime[] | null | undefined): string {
  if (!areas?.length) return ''
  return areas
    .map((a) => (a.relojes.length ? `${a.nombre} (${a.relojes.map((r) => r.nombre).join(', ')})` : `${a.nombre} (sin reloj)`))
    .join(' · ')
}

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/**
 * Puesto de BioTime con el MISMO nombre que el puesto de RRHH (sin tildes ni mayúsculas), para preseleccionarlo.
 * No se usa tPuestos.codigo_biotime: está incompleto y en varios puestos apunta a otro cargo.
 */
export function posicionBiotimePorNombre(
  puestoRrhh: string | null | undefined,
  posiciones: { id: number; nombre: string }[] | undefined,
): number | null {
  if (!puestoRrhh || !posiciones) return null
  const n = normalizar(puestoRrhh)
  return posiciones.find((p) => normalizar(p.nombre) === n)?.id ?? null
}
