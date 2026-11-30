import { Icon } from '@iconify/react'
import type { NivelCoincidenciaBio, UsoPerfilBio } from '@/types'
import { cn, formatDate } from '@/lib/utils'

/** El perfil tiene huella o alguna vez marcó: alguien lo usa (misma regla que el backend). */
export const perfilEnUso = (p: Pick<UsoPerfilBio, 'huellas' | 'marcas'>) => p.huellas > 0 || p.marcas > 0

/** Textos de la guía de "Pendientes de biométrico": lo que necesita saber quien da de alta. */
export const GUIA_BIOMETRICO = [
  {
    titulo: 'Ficha y perfil del reloj',
    texto:
      'Cada empleado tiene una ficha aquí y un perfil en el reloj, unidos por el código del reloj. Si no están unidos, la persona marca pero sus marcas no salen en Asistencias ni en horas extra.',
  },
  {
    titulo: 'Vincular: ya existe en el reloj',
    texto:
      'Si el sistema encuentra a la persona en el reloj, use Vincular. No crea nada nuevo: une la ficha con el perfil que la persona ya usa para marcar.',
  },
  {
    titulo: 'Registrar: no existe en el reloj',
    texto:
      'Crea un perfil nuevo SIN huella y le da un código. Después, en el reloj, busque ESE código y regístrele la huella. Nunca cree un usuario nuevo directamente en el reloj: quedaría duplicado.',
  },
  {
    titulo: '¿Cuál perfil es el correcto?',
    texto:
      'El que tiene huella y marcas recientes es el que la persona usa. Un perfil sin huella ni marcas casi nunca es el bueno. Si hay duda, compare el puesto y las fechas, o consulte a Sistemas.',
  },
]

/** Qué tanto coincide el nombre, en palabras de RRHH. Muestra qué palabras se encontraron. */
export function NivelCoincidencia({ nivel, palabras }: { nivel: NivelCoincidenciaBio; palabras: string[] }) {
  const alta = nivel === 'ALTA'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        alta ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800',
      )}
      title={`Palabras que coinciden: ${palabras.join(', ')}`}
    >
      <Icon icon={alta ? 'solar:check-circle-bold' : 'solar:question-circle-bold'} width={12} />
      {alta ? 'Coincide nombre y apellidos' : 'Coincide en parte: revisar'}
    </span>
  )
}

/** Huella y marcas de un perfil del reloj: la evidencia para decidir si es la persona. */
export function EvidenciaUso({ perfil, className }: { perfil: UsoPerfilBio; className?: string }) {
  const { huellas, marcas, marcas30d, ultimaMarca } = perfil
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]', className)}>
      <span className={cn('inline-flex items-center gap-1', huellas > 0 ? 'text-emerald-700' : 'text-slate-400')}>
        <Icon icon="solar:fingerprint-bold" width={12} />
        {huellas > 0 ? `${huellas} huella${huellas === 1 ? '' : 's'}` : 'Sin huella'}
      </span>
      <span className={cn('inline-flex items-center gap-1', marcas > 0 ? 'text-slate-700' : 'text-slate-400')}>
        <Icon icon="solar:clock-circle-bold" width={12} />
        {marcas > 0
          ? `${marcas.toLocaleString('es-GT')} marca${marcas === 1 ? '' : 's'}${ultimaMarca ? ` · última ${formatDate(ultimaMarca)}` : ''}`
          : 'Nunca ha marcado'}
      </span>
      {marcas30d > 0 && (
        <span className="rounded bg-sky-100 px-1.5 font-medium text-sky-800">Marcó este mes</span>
      )}
    </div>
  )
}
