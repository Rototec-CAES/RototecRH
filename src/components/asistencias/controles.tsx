import { useState } from 'react'
import { Icon } from '@iconify/react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { usePermisos } from '@/hooks/usePermisos'
import { quincenaDeHoy, rangoQuincena } from '@/lib/ausencias'
import { formatDate } from '@/lib/utils'
import { FieldLabel } from '@/shared/report/report-ui'

// Al teclear el año, el input emite valores intermedios como "0002-01-01": con el piso en 2000
// no se consulta el backend hasta que la fecha esté completa.
function esRangoValido(desde: string, hasta: string): boolean {
  return desde >= '2000-01-01' && hasta >= desde
}

/** Rango de fechas de la pantalla. Arranca en `inicial` si es válido; si no, en la quincena actual. */
export function useRangoAsistencias(inicial?: { desde: string | null; hasta: string | null }) {
  const [rango, setRango] = useState(() => {
    if (inicial?.desde && inicial.hasta && esRangoValido(inicial.desde, inicial.hasta)) {
      return { desde: inicial.desde, hasta: inicial.hasta }
    }
    const q = quincenaDeHoy()
    return rangoQuincena(q.year, q.monthIndex, q.num)
  })
  return { ...rango, setRango, rangoValido: esRangoValido(rango.desde, rango.hasta) }
}

export function FiltroFechas({
  desde,
  hasta,
  onChange,
  testId,
}: {
  desde: string
  hasta: string
  onChange: (rango: { desde: string; hasta: string }) => void
  testId: string
}) {
  return (
    <>
      <div>
        <FieldLabel htmlFor={`${testId}-desde`}>Fecha inicio</FieldLabel>
        <Input
          id={`${testId}-desde`}
          type="date"
          value={desde}
          max={hasta || undefined}
          onChange={(e) => onChange({ desde: e.target.value, hasta })}
          className="w-40"
          data-testid={`${testId}__filtro-desde`}
        />
      </div>
      <div>
        <FieldLabel htmlFor={`${testId}-hasta`}>Fecha fin</FieldLabel>
        <Input
          id={`${testId}-hasta`}
          type="date"
          value={hasta}
          min={desde || undefined}
          onChange={(e) => onChange({ desde, hasta: e.target.value })}
          className="w-40"
          data-testid={`${testId}__filtro-hasta`}
        />
      </div>
    </>
  )
}

export function TextoRango({ desde, hasta }: { desde: string; hasta: string }) {
  return esRangoValido(desde, hasta) ? (
    <span className="tabular-nums">{formatDate(desde)} – {formatDate(hasta)}</span>
  ) : (
    <span className="text-rose-600">Elige un rango de fechas válido</span>
  )
}

/** Botón de Excel. Solo aparece con el permiso rrhh.asistencias:exportar. */
export function BotonExcelAsistencias({
  onExportar,
  disabled,
  testId,
}: {
  onExportar: () => Promise<void>
  disabled?: boolean
  testId: string
}) {
  const { puede } = usePermisos()
  const [exportando, setExportando] = useState(false)
  if (!puede('rrhh.asistencias', 'exportar')) return null

  async function exportar() {
    setExportando(true)
    try {
      await onExportar()
    } catch {
      toast.error('No se pudo generar el Excel. Intenta de nuevo.')
    } finally {
      setExportando(false)
    }
  }

  return (
    <Button
      onClick={exportar}
      disabled={disabled || exportando}
      className="bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
      title="Descargar en Excel lo que se muestra en pantalla"
      data-testid={`${testId}__btn-excel`}
    >
      <Icon icon={exportando ? 'svg-spinners:180-ring' : 'solar:file-download-linear'} width={16} />
      {exportando ? 'Generando…' : 'Exportar a Excel'}
    </Button>
  )
}
