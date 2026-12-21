import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { DetailAction, DetailChip, DetailHeader } from '@/components/shared/DetailHeader'
import { FilterCard } from '@/shared/report/report-ui'
import { useEmpleadosBackendList } from '@/hooks/useEmpleados'
import { useVerificacionAsistencias } from '@/hooks/useAsistencias'
import { exportarAsistencias } from '@/lib/exportAsistencias'
import { nombreEmpleado } from '@/lib/utils'
import type { EmpleadoBackend } from '@/types'
import { VerificacionResumen, VerificacionTable } from '@/components/asistencias/verificacion'
import {
  BotonExcelAsistencias,
  FiltroFechas,
  TextoRango,
  useRangoAsistencias,
} from '@/components/asistencias/controles'

const TID = 'rh-asistencias-empleado'

/**
 * Detalle de asistencia de UN empleado. Es de solo lectura a propósito: la fuente es el biométrico
 * y la corrección de un día se hace registrando la ausencia que corresponda, no editando la marca.
 */
export default function AsistenciaEmpleadoPage() {
  const { id } = useParams<{ id: string }>()
  const idEmpleado = Number(id)
  const navigate = useNavigate()

  // Si se llega desde la lista, se conserva el rango que estaba consultando.
  const [params] = useSearchParams()
  const { desde, hasta, setRango, rangoValido } = useRangoAsistencias({
    desde: params.get('desde'),
    hasta: params.get('hasta'),
  })

  const { data: empleados } = useEmpleadosBackendList()
  const verifQ = useVerificacionAsistencias(desde, hasta, rangoValido)

  const empleado = useMemo(
    () => ((empleados ?? []) as EmpleadoBackend[]).find((e) => e.id === idEmpleado),
    [empleados, idEmpleado],
  )

  const filas = useMemo(() => {
    return (verifQ.data ?? [])
      .filter((v) => v.idEmpleado === idEmpleado)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
  }, [verifQ.data, idEmpleado])

  // El catálogo de empleados manda sobre el nombre que viene del biométrico.
  const onExportar = () =>
    exportarAsistencias(
      `asistencias-${idEmpleado}-${desde}_a_${hasta}.xlsx`,
      empleado ? filas.map((f) => ({ ...f, nombre: nombreEmpleado(empleado) })) : filas,
    )

  return (
    <div className="space-y-5">
      <DetailHeader
        backLabel="Volver a asistencias"
        onBack={() => navigate('/asistencias')}
        eyebrow="Asistencia del empleado"
        title={empleado ? nombreEmpleado(empleado) : `Empleado #${idEmpleado}`}
        subtitle={
          <>
            Asistencia día a día, de solo lectura. Para corregir un día,{' '}
            <Link to="/ausencias" className="font-medium text-sky-400 hover:text-sky-300 hover:underline">
              registra la ausencia
            </Link>{' '}
            correspondiente.
          </>
        }
        actions={
          <DetailAction
            icon="solar:calendar-minimalistic-bold"
            label="Registrar ausencia"
            onClick={() => navigate('/ausencias')}
          />
        }
        footer={
          <div className="flex flex-wrap items-center gap-2">
            <DetailChip icon="solar:hashtag-bold">Código {idEmpleado}</DetailChip>
            <DetailChip icon="solar:calendar-bold">
              <TextoRango desde={desde} hasta={hasta} />
            </DetailChip>
          </div>
        }
      />

      <FilterCard>
        <div className="flex flex-wrap items-end gap-3">
          <FiltroFechas desde={desde} hasta={hasta} onChange={setRango} testId={TID} />
          <div className="ml-auto">
            <BotonExcelAsistencias
              onExportar={onExportar}
              disabled={verifQ.isLoading || filas.length === 0}
              testId={TID}
            />
          </div>
        </div>
      </FilterCard>

      <VerificacionResumen rows={filas} loading={verifQ.isLoading} />

      <VerificacionTable
        rows={filas}
        isLoading={verifQ.isLoading}
        mostrarEmpleado={false}
        emptyText={rangoValido ? 'Sin registros de asistencia en el período' : 'Elige un rango de fechas válido'}
        emptyDescription={
          rangoValido
            ? 'Prueba con otro rango de fechas.'
            : 'La fecha fin debe ser igual o posterior a la fecha inicio.'
        }
      />
    </div>
  )
}
