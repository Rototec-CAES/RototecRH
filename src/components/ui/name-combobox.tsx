import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface NameOption {
  id: number
  nombre: string
}

interface InternalOption {
  id: number | null
  label: string
}

interface NameComboboxProps {
  options: NameOption[]
  value: number | null
  onChange: (id: number | null) => void
  placeholder?: string
  searchPlaceholder?: string
  allowAll?: boolean
  allLabel?: string
  emptyLabel?: string
  disabled?: boolean
  className?: string
  /** Muestra los nombres largos completos (en varias líneas) en vez de cortarlos a una línea. */
  multiline?: boolean
  /**
   * Si se pasa, al pie de la lista aparece "Crear …": recibe lo que se escribió en la búsqueda
   * (vacío si no se escribió nada) para precargar el nombre del nuevo elemento.
   */
  onCreate?: (texto: string) => void
  /** Qué se crea, en minúsculas ("departamento", "puesto"). */
  createLabel?: string
}

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function NameCombobox({
  options,
  value,
  onChange,
  placeholder = 'Seleccionar opción',
  searchPlaceholder = 'Buscar…',
  allowAll = false,
  allLabel = 'Todos',
  emptyLabel = 'Sin resultados',
  disabled = false,
  className,
  multiline = false,
  onCreate,
  createLabel = 'elemento',
}: NameComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const selected = useMemo(
    () => options.find((o) => o.id === value) ?? null,
    [options, value],
  )

  const visibleOptions = useMemo<InternalOption[]>(() => {
    const q = norm(query.trim())
    const base = options
      .filter((o) => !q || norm(o.nombre).includes(q))
      .map((o) => ({ id: o.id as number | null, label: o.nombre }))
    if (allowAll && !q) return [{ id: null, label: allLabel }, ...base]
    return base
  }, [options, query, allowAll, allLabel])

  // Cerrar al hacer click fuera
  useEffect(() => {
    if (!open) return
    function onPointer(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  // Al abrir: limpiar búsqueda y enfocar el input
  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
    const t = setTimeout(() => inputRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => setActiveIndex(0), [query])

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const texto = query.trim()
  const hayExacto = texto !== '' && options.some((o) => norm(o.nombre.trim()) === norm(texto))
  function crear() {
    setOpen(false)
    onCreate?.(texto)
  }

  function commit(id: number | null) {
    onChange(id)
    setOpen(false)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, visibleOptions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const opt = visibleOptions[activeIndex]
      if (opt) commit(opt.id)
      else if (onCreate) crear()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
  }

  const showAllSelected = allowAll && value == null
  const triggerText = selected ? selected.nombre : showAllSelected ? allLabel : placeholder
  const isPlaceholder = !selected && !showAllSelected

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-white px-3 py-2 text-sm text-slate-700 transition-colors duration-150 hover:border-slate-300 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60',
          multiline && 'h-auto min-h-10',
        )}
        title={selected ? selected.nombre : undefined}
      >
        <span className={cn(multiline ? 'break-words text-left' : 'line-clamp-1 text-left', isPlaceholder && 'text-slate-400')}>
          {triggerText}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-700 shadow-lg">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={searchPlaceholder}
              className="h-10 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {visibleOptions.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-slate-400">{emptyLabel}</p>
            ) : (
              visibleOptions.map((opt, i) => {
                const isSelected = opt.id === value
                return (
                  <button
                    key={opt.id ?? '__all__'}
                    type="button"
                    ref={(el) => (itemRefs.current[i] = el)}
                    onMouseEnter={() => setActiveIndex(i)}
                    // Seleccionar en mousedown (con preventDefault) para que la selección
                    // se registre ANTES del handler de cerrar-al-click-fuera (que corre en
                    // mousedown a nivel document) y antes de que el input pierda foco.
                    onMouseDown={(e) => {
                      e.preventDefault()
                      commit(opt.id)
                    }}
                    className={cn(
                      'relative flex w-full cursor-default select-none items-center rounded-md py-1.5 pl-8 pr-2 text-left text-sm outline-none',
                      i === activeIndex && 'bg-sky-50 text-sky-700',
                    )}
                  >
                    {isSelected && (
                      <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                        <Check className="h-4 w-4 text-sky-500" />
                      </span>
                    )}
                    <span className={multiline ? 'break-words' : 'line-clamp-1'} title={opt.label}>
                      {opt.label}
                    </span>
                  </button>
                )
              })
            )}
          </div>
          {onCreate && !hayExacto && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                crear()
              }}
              className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-left text-sm font-medium text-sky-700 hover:bg-sky-50"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-base leading-none">
                +
              </span>
              <span className="line-clamp-1">
                {texto ? (
                  <>
                    Crear {createLabel} “<strong>{texto}</strong>”
                  </>
                ) : (
                  `Crear nuevo ${createLabel}`
                )}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
