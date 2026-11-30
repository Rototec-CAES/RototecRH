import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useFormContext } from 'react-hook-form'
import { toast } from 'sonner'
import { Icon } from '@iconify/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NameCombobox } from '@/components/ui/name-combobox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { extractApiErrorMessage } from '@/api/client'
import { cn } from '@/lib/utils'
import type { EmpleadoCreateValues } from '@/lib/validators'

type Name = keyof EmpleadoCreateValues
export interface ItemCatalogo {
  id: number
  nombre: string
}

/** Cómo crear un elemento nuevo del catálogo sin salir del formulario. */
export interface CrearCatalogo {
  /** Qué se crea, en minúsculas: "departamento", "puesto del reloj"… */
  etiqueta: string
  /** Dónde queda creado, para que la persona lo confirme ("en la empresa Rototec"). */
  contexto?: ReactNode
  /** Crea y devuelve el id. `existente` = ya había uno igual y se usará ése (no se duplicó). */
  crear: (nombre: string) => Promise<{ id: number; nombre: string; existente?: boolean }>
  /** Vuelve a pedir la lista al servidor; se espera a que llegue para poder seleccionar el nuevo. */
  refrescar: () => Promise<unknown>
}

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Lista de catálogo con buscador. Si `crear` viene (el usuario tiene permiso), se puede crear lo que
 * falte desde la misma lista o con el enlace de abajo: se abre un diálogo encima del formulario, así
 * que todo lo capturado en los pasos sigue ahí. Al crear, la lista se recarga y el nuevo queda elegido.
 * Sin permiso, el enlace "Actualizar lista" trae lo que otra persona haya creado mientras tanto.
 */
export function CatalogoField({
  name,
  label,
  required,
  options,
  loading,
  disabled,
  placeholder = 'Seleccionar',
  crear,
  refrescar,
  sinPermisoTexto,
  ayuda,
  sugerirCrear,
}: {
  name: Name
  label: string
  required?: boolean
  options: ItemCatalogo[] | undefined
  loading?: boolean
  disabled?: boolean
  placeholder?: string
  /** Sin esto (sin permiso) no se ofrece crear. */
  crear?: CrearCatalogo
  /** Recargar la lista (sirve aunque no se pueda crear). */
  refrescar?: () => Promise<unknown>
  /** Qué hacer si falta algo y no se puede crear desde aquí. */
  sinPermisoTexto?: string
  ayuda?: ReactNode
  /** Nombre que convendría crear (p. ej. el puesto de RRHH que no existe en el reloj). */
  sugerirCrear?: string
}) {
  const {
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<EmpleadoCreateValues>()
  const err = errors[name]?.message as string | undefined
  const raw = watch(name)
  const value = raw == null || raw === '' ? null : Number(raw)
  const [dialogo, setDialogo] = useState<string | null>(null)
  const [refrescando, setRefrescando] = useState(false)
  // Lo recién creado se muestra aunque la lista del servidor todavía no lo traiga (caché o réplica lenta):
  // así nunca queda "creado y seleccionado" con el campo en blanco.
  const [recientes, setRecientes] = useState<ItemCatalogo[]>([])

  const lista = useMemo(() => {
    const base = options ?? []
    const faltan = recientes.filter((r) => !base.some((o) => o.id === r.id))
    return faltan.length ? [...base, ...faltan] : base
  }, [options, recientes])
  const vacia = !loading && !disabled && lista.length === 0

  async function actualizarLista() {
    const fn = crear?.refrescar ?? refrescar
    if (!fn) return
    setRefrescando(true)
    try {
      await fn()
    } finally {
      setRefrescando(false)
    }
  }

  function elegir(id: number) {
    setValue(name, String(id) as never, { shouldValidate: true, shouldDirty: true })
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold text-slate-600">
          {label} {required && <span className="text-red-600">*</span>}
        </Label>
        {(crear || refrescar) && (
          <button
            type="button"
            onClick={actualizarLista}
            disabled={refrescando || disabled}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-sky-600 disabled:opacity-50"
            title="Vuelve a cargar la lista, por si alguien creó algo mientras tanto"
          >
            <Icon icon={refrescando ? 'svg-spinners:180-ring' : 'solar:refresh-linear'} width={12} />
            Actualizar lista
          </button>
        )}
      </div>

      <div className={cn(err && '[&>div>button]:border-red-400 [&>div>button]:bg-red-50/40')}>
        <NameCombobox
          options={lista}
          value={value}
          onChange={(id) => id != null && elegir(id)}
          placeholder={loading ? 'Cargando…' : placeholder}
          searchPlaceholder="Buscar…"
          emptyLabel={crear ? 'No está en la lista' : 'Sin resultados'}
          disabled={disabled || loading}
          multiline
          onCreate={crear ? (texto) => setDialogo(texto) : undefined}
          createLabel={crear?.etiqueta}
        />
      </div>

      {err && (
        <p className="flex items-center gap-1 text-xs text-red-600">
          <Icon icon="solar:danger-circle-bold" width={13} className="shrink-0" />
          {err}
        </p>
      )}

      {sugerirCrear && crear && !value && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <span>
            “<strong>{sugerirCrear}</strong>” no existe todavía como {crear.etiqueta}.
          </span>
          <Button type="button" size="sm" variant="outline" className="h-7 bg-white text-xs" onClick={() => setDialogo(sugerirCrear)}>
            <Icon icon="solar:add-circle-linear" width={14} />
            Crearlo
          </Button>
        </div>
      )}

      {vacia ? (
        <p className="text-xs text-amber-700">
          {crear
            ? `Todavía no hay ningún ${crear.etiqueta} aquí. `
            : `No hay opciones. ${sinPermisoTexto ?? ''}`}
          {crear && (
            <button type="button" className="font-semibold text-sky-700 hover:underline" onClick={() => setDialogo('')}>
              Crear el primero
            </button>
          )}
        </p>
      ) : crear ? (
        !disabled && (
          <button
            type="button"
            onClick={() => setDialogo('')}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
          >
            <Icon icon="solar:add-circle-linear" width={14} />
            ¿No está en la lista? Crear {crear.etiqueta}
          </button>
        )
      ) : (
        sinPermisoTexto &&
        !disabled && <p className="text-[11px] text-slate-400">¿No está en la lista? {sinPermisoTexto}</p>
      )}

      {ayuda && <p className="text-[11px] leading-snug text-slate-500">{ayuda}</p>}

      {crear && (
        <CrearCatalogoDialog
          abierto={dialogo != null}
          inicial={dialogo ?? ''}
          crear={crear}
          existentes={lista}
          onCerrar={() => setDialogo(null)}
          onListo={(item) => {
            setRecientes((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item]))
            elegir(item.id)
            setDialogo(null)
          }}
        />
      )}
    </div>
  )
}

/**
 * Diálogo para crear un elemento del catálogo. No usa <form>: los eventos de un portal suben por el
 * árbol de React y un submit aquí dispararía el "Crear empleado" del asistente.
 */
function CrearCatalogoDialog({
  abierto,
  inicial,
  crear,
  existentes,
  onCerrar,
  onListo,
}: {
  abierto: boolean
  inicial: string
  crear: CrearCatalogo
  existentes: ItemCatalogo[]
  onCerrar: () => void
  onListo: (item: ItemCatalogo) => void
}) {
  const [nombre, setNombre] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!abierto) return
    setNombre(inicial)
    setError(null)
    const t = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(t)
  }, [abierto, inicial])

  const limpio = nombre.replace(/\s+/g, ' ').trim()
  // Igual (sin importar mayúsculas ni tildes) → se ofrece usar ése; parecidos → se muestran para evitar duplicados.
  const igual = useMemo(() => existentes.find((e) => norm(e.nombre) === norm(limpio)), [existentes, limpio])
  const parecidos = useMemo(() => {
    const q = norm(limpio)
    if (q.length < 3 || igual) return []
    return existentes.filter((e) => norm(e.nombre).includes(q) || q.includes(norm(e.nombre))).slice(0, 4)
  }, [existentes, limpio, igual])

  async function guardar() {
    if (limpio.length < 2 || guardando) return
    if (igual) {
      onListo(igual)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const r = await crear.crear(limpio)
      await crear.refrescar()
      onListo({ id: r.id, nombre: r.nombre })
      toast.success(
        r.existente
          ? `Ya existía “${r.nombre}”: quedó seleccionado`
          : `${crear.etiqueta[0].toUpperCase()}${crear.etiqueta.slice(1)} “${r.nombre}” creado y seleccionado`,
      )
    } catch (e) {
      setError(extractApiErrorMessage(e))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && !guardando && onCerrar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo {crear.etiqueta}</DialogTitle>
          <DialogDescription>
            {crear.contexto ? <>Se crea {crear.contexto}. </> : null}
            Lo que lleva capturado del empleado no se pierde: al guardar vuelve al formulario con este{' '}
            {crear.etiqueta} ya seleccionado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label className="text-xs font-semibold text-slate-600">Nombre</Label>
          <Input
            ref={inputRef}
            value={nombre}
            maxLength={100}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                void guardar()
              }
            }}
            placeholder={`Nombre del ${crear.etiqueta}`}
          />
          {igual && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900">
              Ya existe “<strong>{igual.nombre}</strong>”. Se usará ése en vez de crear uno repetido.
            </div>
          )}
          {parecidos.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
              <p className="mb-1">Hay nombres parecidos. Si es uno de estos, elíjalo para no duplicarlo:</p>
              <div className="flex flex-wrap gap-1">
                {parecidos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onListo(p)}
                    className="rounded-full border border-amber-300 bg-white px-2 py-0.5 font-medium hover:bg-amber-100"
                  >
                    {p.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && (
            <p className="flex items-start gap-1 text-xs text-red-600">
              <Icon icon="solar:danger-circle-bold" width={13} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void guardar()} disabled={guardando || limpio.length < 2}>
            <Icon icon={guardando ? 'svg-spinners:180-ring' : igual ? 'solar:check-circle-bold' : 'solar:add-circle-bold'} />
            {guardando ? 'Creando…' : igual ? 'Usar el existente' : 'Crear y seleccionar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
