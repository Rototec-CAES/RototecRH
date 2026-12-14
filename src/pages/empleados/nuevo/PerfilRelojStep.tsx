import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFormContext } from 'react-hook-form'
import { Icon } from '@iconify/react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { extractApiErrorMessage } from '@/api/client'
import { usePerfilBiotime } from '@/hooks/useEmpleados'
import type { EmpleadoCreateValues } from '@/lib/validators'
import type { PerfilBiotime } from '@/types'
import { EnviarBiometricoSwitch } from './EnviarBiometricoSwitch'

type Origen = 'EXISTENTE' | 'NUEVO'

const CAMPOS_NOMBRE = ['primer_nombre', 'segundo_nombre', 'tercer_nombre', 'primer_apellido', 'segundo_apellido'] as const

/** "JUAN CARLOS" / "PÉREZ LÓPEZ" → primer/segundo/tercer nombre y primer/segundo apellido. */
function nombresDelReloj(p: PerfilBiotime) {
  const n = p.nombre.split(' ').filter(Boolean)
  const a = p.apellido.split(' ').filter(Boolean)
  return {
    primer_nombre: n[0] ?? '',
    segundo_nombre: n[1] ?? '',
    tercer_nombre: n.slice(2).join(' '),
    primer_apellido: a[0] ?? '',
    segundo_apellido: a.slice(1).join(' '),
  }
}

/**
 * Primer paso del alta: la persona se crea PRIMERO en el reloj (BioTime, lo hace Sistemas) y aquí se
 * busca por su código. Así la ficha queda unida a ese perfil y no se crea otro usuario en el reloj.
 * Solo si todavía no existe en el reloj se puede crear desde el alta (opción secundaria).
 */
export function PerfilRelojStep() {
  const {
    watch,
    setValue,
    getValues,
    clearErrors,
    formState: { errors },
  } = useFormContext<EmpleadoCreateValues>()
  const origen = (watch('origen_biometrico') ?? 'EXISTENTE') as Origen
  const codigoElegido = watch('codigo_biotime') as number | undefined
  const enviar = watch('enviar_biometrico') !== false

  const [texto, setTexto] = useState(codigoElegido != null ? String(codigoElegido) : '')
  const [buscado, setBuscado] = useState<number | undefined>(codigoElegido)
  const perfil = usePerfilBiotime(buscado)

  const err = (errors.codigo_biotime?.message ?? errors.origen_biometrico?.message) as string | undefined

  function elegirOrigen(o: Origen) {
    setValue('origen_biometrico', o, { shouldDirty: true })
    if (o === 'NUEVO') setValue('codigo_biotime', undefined as never)
    clearErrors(['origen_biometrico', 'codigo_biotime'])
  }

  function usarNombre(p: PerfilBiotime) {
    for (const [campo, valor] of Object.entries(nombresDelReloj(p)))
      setValue(campo as (typeof CAMPOS_NOMBRE)[number], valor, { shouldDirty: true })
  }

  function buscar() {
    const codigo = Number(texto.trim())
    if (!Number.isInteger(codigo) || codigo <= 0) return
    // Mismo código otra vez (p. ej. Sistemas lo acaba de crear): se vuelve a consultar.
    if (codigo === buscado) void perfil.refetch()
    else setBuscado(codigo)
  }

  // Cuando llega el perfil buscado y nadie más lo tiene, queda elegido (y trae el nombre si la ficha no tiene).
  const p = perfil.data && perfil.data.codigo === buscado ? perfil.data : undefined
  const elegible = p && !p.ficha ? p : undefined
  useEffect(() => {
    if (!elegible || getValues('codigo_biotime') === elegible.codigo) return
    setValue('codigo_biotime', elegible.codigo as never, { shouldDirty: true })
    clearErrors('codigo_biotime')
    if (CAMPOS_NOMBRE.every((c) => !String(getValues(c) ?? '').trim())) usarNombre(elegible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegible])

  const nombreFormulario = CAMPOS_NOMBRE.map((c) => String(watch(c) ?? '').trim())
    .filter(Boolean)
    .join(' ')
  const nombreReloj = p ? `${p.nombre} ${p.apellido}`.trim() : ''

  return (
    <div className="space-y-5">
      <EnviarBiometricoSwitch
        checked={enviar}
        vincular={origen === 'EXISTENTE'}
        onChange={(v) => {
          setValue('enviar_biometrico', v, { shouldDirty: true })
          if (!v) clearErrors(['origen_biometrico', 'codigo_biotime'])
        }}
      />

      {!enviar ? (
        <Alert variant="warning">
          <Icon icon="solar:info-circle-bold" width={18} />
          <AlertTitle>No se enviará al biométrico</AlertTitle>
          <AlertDescription>
            No se pide el código del reloj y en BioTime no se crea nada. La ficha quedará sin código y podrá
            registrarse o vincularse después desde su ficha.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <OpcionOrigen
              activa={origen === 'EXISTENTE'}
              onClick={() => elegirOrigen('EXISTENTE')}
              icono="solar:fingerprint-bold"
              titulo="Ya está en el reloj"
              etiqueta="Recomendado"
              texto="Sistemas ya lo creó en BioTime. Busque su código y se trae el perfil, sin duplicarlo."
            />
            <OpcionOrigen
              activa={origen === 'NUEVO'}
              onClick={() => elegirOrigen('NUEVO')}
              icono="solar:user-plus-linear"
              titulo="Todavía no está en el reloj"
              texto="Se crea en BioTime al guardar la ficha. Úselo solo si Sistemas aún no lo registró."
            />
          </div>

          {origen === 'EXISTENTE' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="codigo-reloj" className="text-xs font-semibold text-slate-600">
                  Código en el reloj (BioTime) <span className="text-red-600">*</span>
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="codigo-reloj"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Ej. 1234"
                    value={texto}
                    aria-invalid={!!err}
                    className={cn('max-w-xs font-mono tabular-nums', err && 'border-red-400 bg-red-50/40')}
                    onChange={(e) => {
                      // Cambiar el código descarta el perfil anterior: hay que volver a buscar.
                      setTexto(e.target.value.replace(/\D/g, ''))
                      setBuscado(undefined)
                      if (codigoElegido != null) setValue('codigo_biotime', undefined as never)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        buscar()
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={() => buscar()} disabled={!texto || perfil.isFetching}>
                    <Icon icon={perfil.isFetching ? 'svg-spinners:180-ring' : 'solar:magnifer-linear'} />
                    Buscar
                  </Button>
                </div>
                {err && (
                  <p className="flex items-center gap-1 text-xs text-red-600">
                    <Icon icon="solar:danger-circle-bold" width={13} className="shrink-0" />
                    {err}
                  </p>
                )}
              </div>

              {buscado != null && perfil.isError && !perfil.isFetching && (
                <Alert variant="destructive">
                  <Icon icon="solar:danger-triangle-bold" width={18} />
                  <AlertTitle>No se encontró</AlertTitle>
                  <AlertDescription>{extractApiErrorMessage(perfil.error)}</AlertDescription>
                </Alert>
              )}

              {p && p.ficha && (
                <Alert variant="destructive">
                  <Icon icon="solar:danger-triangle-bold" width={18} />
                  <AlertTitle>Este código ya tiene ficha</AlertTitle>
                  <AlertDescription>
                    Pertenece a <strong>{p.ficha.nombre}</strong> (ID {p.ficha.id}
                    {p.ficha.activo ? '' : ', de baja'}). No se puede usar para otra persona.{' '}
                    <Link to={`/empleados/${p.ficha.id}`} className="font-medium underline">
                      Ver ficha
                    </Link>
                    {!p.ficha.activo && ' — si regresa a la empresa, reactívela en vez de crear otra.'}
                  </AlertDescription>
                </Alert>
              )}

              {p && !p.ficha && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <Icon icon="solar:check-circle-bold" width={18} />
                    Perfil encontrado: la ficha quedará unida a este código
                  </div>
                  <PerfilResumen perfil={p} />
                  {nombreFormulario && nombreFormulario.toUpperCase() !== nombreReloj.toUpperCase() && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs text-slate-600">
                      <span>
                        En la ficha va escrito <strong>{nombreFormulario}</strong>.
                      </span>
                      <Button type="button" size="sm" variant="outline" onClick={() => usarNombre(p)}>
                        Usar el nombre del reloj
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-slate-500">
                    El nombre se puede corregir en “Datos personales”. En el reloj no se cambia nada.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <Alert variant="warning">
              <Icon icon="solar:danger-triangle-bold" width={18} />
              <AlertTitle>Se creará un usuario nuevo en el reloj</AlertTitle>
              <AlertDescription>
                Si Sistemas ya lo había registrado, quedará duplicado y sus marcas no aparecerán en Asistencias. Ante la
                duda, pida el código y use “Ya está en el reloj”. El departamento y la ubicación del reloj se piden en el
                último paso.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  )
}

export function PerfilResumen({ perfil: p }: { perfil: PerfilBiotime }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-slate-500">Código</dt>
      <dd className="font-mono font-bold tabular-nums text-slate-900">{p.codigo}</dd>
      <dt className="text-slate-500">Nombre</dt>
      <dd className="font-medium text-slate-900">{`${p.nombre} ${p.apellido}`.trim() || '—'}</dd>
      <dt className="text-slate-500">Departamento</dt>
      <dd>{p.departamento?.nombre || '—'}</dd>
      {p.posicion && (
        <>
          <dt className="text-slate-500">Puesto</dt>
          <dd>{p.posicion.nombre}</dd>
        </>
      )}
      {p.areas.length > 0 && (
        <>
          <dt className="text-slate-500">Áreas</dt>
          <dd>{p.areas.join(', ')}</dd>
        </>
      )}
      <dt className="text-slate-500">Huellas</dt>
      <dd className={cn(p.huellas === 0 && 'text-amber-700')}>
        {p.huellas === 0 ? 'Sin huella todavía' : p.huellas}
        {p.marcas > 0 && ` · ${p.marcas} marcas${p.ultimaMarca ? ` (última ${p.ultimaMarca})` : ''}`}
      </dd>
    </dl>
  )
}

function OpcionOrigen({
  activa,
  onClick,
  icono,
  titulo,
  texto,
  etiqueta,
}: {
  activa: boolean
  onClick: () => void
  icono: string
  titulo: string
  texto: string
  etiqueta?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={cn(
        'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
        activa ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-500' : 'border-slate-200 bg-white hover:bg-slate-50',
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
          activa ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-500',
        )}
      >
        <Icon icon={icono} width={18} />
      </span>
      <span className="space-y-0.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {titulo}
          {etiqueta && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              {etiqueta}
            </span>
          )}
        </span>
        <span className="block text-xs text-slate-500">{texto}</span>
      </span>
    </button>
  )
}
