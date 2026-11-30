import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Icon } from '@iconify/react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { actualizacionMasivaApi } from '@/api/actualizacionMasiva'
import { extractApiErrorMessage } from '@/api/client'
import type { PerfilRelojSinFicha, SugerenciaFichaBio } from '@/types'
import { EvidenciaUso, NivelCoincidencia } from './biometrico-evidencia'

const nombreFicha = (f: Pick<SugerenciaFichaBio, 'nombre' | 'apellido'>) =>
  [f.nombre, f.apellido].filter(Boolean).join(' ') || '—'

interface Pendiente {
  perfil: PerfilRelojSinFicha
  ficha: SugerenciaFichaBio
}

/**
 * Personas que MARCARON en el reloj en los últimos 30 días pero cuyo perfil del reloj no está unido a
 * ninguna ficha: sus marcas no le llegan a nadie. Para cada una se sugiere la ficha y la acción posible.
 */
export function PerfilesSinFicha() {
  const qc = useQueryClient()
  const lista = useQuery({
    queryKey: ['empleados', 'perfiles-sin-ficha'],
    queryFn: () => actualizacionMasivaApi.perfilesSinFicha(),
    staleTime: 0,
  })
  const [confirmar, setConfirmar] = useState<Pendiente | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function aplicar({ perfil, ficha }: Pendiente) {
    setGuardando(true)
    try {
      await actualizacionMasivaApi.vincularBiometrico(ficha.id, perfil.codigo, ficha.accion === 'REEMPLAZAR')
      toast.success(`${nombreFicha(ficha)} quedó unido al código ${perfil.codigo}: sus marcas ya aparecen en Asistencias`)
      setConfirmar(null)
      qc.invalidateQueries({ queryKey: ['empleados', 'perfiles-sin-ficha'] })
      qc.invalidateQueries({ queryKey: ['empleados', 'sin-biometrico'] })
      qc.invalidateQueries({ queryKey: ['empleados', 'backend'] })
    } catch (err) {
      toast.error(extractApiErrorMessage(err))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-3 text-left" data-testid="rh-biometrico__perfiles-sin-ficha">
      <div>
        <h4 className="flex items-center gap-2 font-semibold text-slate-800">
          <Icon icon="solar:user-cross-rounded-bold" width={18} className="text-rose-600" />
          Marcan en el reloj, pero no tienen ficha
          {lista.data && lista.data.length > 0 && (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
              {lista.data.length}
            </span>
          )}
        </h4>
        <p className="text-sm text-slate-500">
          Estas personas marcaron en los últimos 30 días, pero su perfil del reloj no está unido a ninguna ficha.{' '}
          <strong>Sus marcas no aparecen en Asistencias ni cuentan para horas extra</strong> hasta que se unan.
        </p>
      </div>

      {lista.isLoading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : lista.isError ? (
        <Alert variant="destructive">
          <Icon icon="solar:danger-triangle-bold" width={18} />
          <AlertTitle>No se pudo cargar la lista</AlertTitle>
          <AlertDescription>{extractApiErrorMessage(lista.error)}</AlertDescription>
        </Alert>
      ) : !lista.data?.length ? (
        <Alert variant="info">
          <Icon icon="solar:check-circle-bold" width={18} />
          <AlertTitle>Todo en orden</AlertTitle>
          <AlertDescription>Todas las personas que marcaron este mes están unidas a su ficha.</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-2">
          {lista.data.map((p) => (
            <div key={p.codigo} className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_2fr]">
                <div className="space-y-1">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-400">En el reloj</div>
                  <div className="text-sm">
                    <span className="font-mono font-bold text-slate-900">{p.codigo}</span>
                    <span className="text-slate-700"> · “{p.nombre}”</span>
                  </div>
                  <EvidenciaUso perfil={p} />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Ficha que puede ser</div>
                  {p.sugerencias.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No encontramos una ficha con ese nombre. Si trabaja aquí, búsquelo en{' '}
                      <Link to="/empleados" className="font-medium text-sky-600 hover:underline">
                        Empleados
                      </Link>{' '}
                      (puede estar escrito distinto o inactivo) o consulte a Sistemas.
                    </p>
                  ) : (
                    p.sugerencias.map((f) => (
                      <FichaSugerida
                        key={f.id}
                        perfil={p}
                        ficha={f}
                        deshabilitado={guardando}
                        onAccion={() => setConfirmar({ perfil: p, ficha: f })}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={confirmar != null} onOpenChange={(o) => !o && !guardando && setConfirmar(null)}>
        <DialogContent className="max-w-lg">
          {confirmar && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {confirmar.ficha.accion === 'REEMPLAZAR' ? 'Cambiar al perfil que sí usa' : 'Unir ficha y reloj'}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-sm text-slate-600">
                    <p>
                      La ficha de <strong>{nombreFicha(confirmar.ficha)}</strong> (ID {confirmar.ficha.id}) quedará
                      unida al código del reloj <strong className="font-mono">{confirmar.perfil.codigo}</strong>.
                    </p>
                    {confirmar.ficha.accion === 'REEMPLAZAR' && (
                      <p>
                        Hoy la ficha apunta al código <strong className="font-mono">{confirmar.ficha.codigoActual}</strong>,
                        que nunca se usó (sin huella ni marcas). Pasa a apuntar al{' '}
                        <strong className="font-mono">{confirmar.perfil.codigo}</strong>, que es con el que la persona
                        marca. Avísele a Sistemas para borrar el {confirmar.ficha.codigoActual} del reloj y, si tiene
                        carné con ese código, reimprimirlo.
                      </p>
                    )}
                    <p>Sus marcas, incluidas las de días anteriores, aparecerán en Asistencias.</p>
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setConfirmar(null)} disabled={guardando}>
                  Cancelar
                </Button>
                <Button onClick={() => void aplicar(confirmar)} disabled={guardando}>
                  <Icon icon={guardando ? 'svg-spinners:180-ring' : 'solar:link-bold'} />
                  {confirmar.ficha.accion === 'REEMPLAZAR' ? 'Cambiar código' : 'Unir'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function FichaSugerida({
  perfil,
  ficha,
  deshabilitado,
  onAccion,
}: {
  perfil: PerfilRelojSinFicha
  ficha: SugerenciaFichaBio
  deshabilitado: boolean
  onAccion: () => void
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
      <div className="min-w-0 space-y-1">
        <div className="text-sm">
          <span className="font-medium text-slate-900">{nombreFicha(ficha)}</span>
          <span className="text-xs text-slate-500">
            {' '}
            · ID {ficha.id}
            {ficha.puesto ? ` · ${ficha.puesto}` : ''}
          </span>
        </div>
        <NivelCoincidencia nivel={ficha.nivel} palabras={ficha.palabras} />
        <p className="text-[11px] leading-snug text-slate-600">
          {ficha.accion === 'VINCULAR' && 'La ficha no tiene código del reloj.'}
          {ficha.accion === 'REEMPLAZAR' && (
            <>
              La ficha apunta al código <span className="font-mono font-bold">{ficha.codigoActual}</span>, que nunca
              se usó: se registró en el sistema y en el reloj se creó otro usuario ({perfil.codigo}).
            </>
          )}
          {ficha.accion === 'REVISAR' && (
            <>
              La ficha ya usa el código <span className="font-mono font-bold">{ficha.codigoActual}</span> (
              {ficha.codigoActualHuellas} huella{ficha.codigoActualHuellas === 1 ? '' : 's'},{' '}
              {ficha.codigoActualMarcas} marcas). Puede ser otra persona con el mismo nombre o alguien con dos perfiles:
              consulte a Sistemas.
            </>
          )}
        </p>
      </div>
      {ficha.accion !== 'REVISAR' && (
        <Button size="sm" variant="outline" disabled={deshabilitado} onClick={onAccion}>
          <Icon icon="solar:link-bold" width={14} />
          {ficha.accion === 'REEMPLAZAR' ? 'Cambiar a este código' : 'Unir a esta ficha'}
        </Button>
      )}
    </div>
  )
}
