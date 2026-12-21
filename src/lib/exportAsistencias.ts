import { diaSemanaCorto, etiquetaFuente, textoEstado } from '@/components/asistencias/verificacion'
import { descargarExcel, type HojaExcel } from '@/shared/report/report-excel'
import type { AsistenciaNoMarco, VerificacionAsistencia } from '@/types'

function hojaAsistencias(filas: VerificacionAsistencia[]): HojaExcel {
  return {
    nombre: 'Asistencias',
    columnas: [
      { header: 'ID empleado', key: 'id', width: 12 },
      { header: 'Empleado', key: 'nombre', width: 40 },
      { header: 'Fecha', key: 'fecha', width: 12 },
      { header: 'Día', key: 'dia', width: 8 },
      { header: 'Origen', key: 'origen', width: 12 },
      { header: 'Entrada programada', key: 'entradaProg', width: 20 },
      { header: 'Entrada real', key: 'entradaReal', width: 14 },
      { header: 'Salida programada', key: 'salidaProg', width: 20 },
      { header: 'Salida real', key: 'salidaReal', width: 14 },
      { header: 'Horas', key: 'horas', width: 10 },
      { header: 'Estado', key: 'estado', width: 44 },
    ],
    filas: filas.map((v) => ({
      id: v.idEmpleado,
      nombre: v.nombre,
      // ExcelJS escribe las fechas en UTC: medianoche UTC conserva el día.
      fecha: new Date(`${v.fecha.slice(0, 10)}T00:00:00Z`),
      dia: diaSemanaCorto(v.fecha),
      origen: etiquetaFuente(v.tipo),
      entradaProg: v.horaEntradaProgramada ?? '',
      entradaReal: v.horaEntradaReal ?? '',
      salidaProg: v.horaSalidaProgramada ?? '',
      salidaReal: v.horaSalidaReal ?? '',
      horas: v.horasEfectivas,
      estado: textoEstado(v),
    })),
    ajustar: (ws) => {
      ws.getColumn('fecha').numFmt = 'dd-mm-yyyy'
      ws.getColumn('horas').numFmt = '0.00'
      ws.autoFilter = { from: 'A1', to: 'K1' }
    },
  }
}

function hojaNoMarcaron(noMarcaron: AsistenciaNoMarco[]): HojaExcel {
  return {
    nombre: 'No marcaron',
    columnas: [
      { header: 'ID empleado', key: 'id', width: 12 },
      { header: 'Empleado', key: 'nombre', width: 40 },
      { header: 'Origen', key: 'origen', width: 12 },
      { header: 'Días programados', key: 'dias', width: 18 },
    ],
    filas: noMarcaron.map((n) => ({
      id: n.idEmpleado,
      nombre: n.nombre,
      origen: etiquetaFuente(n.tipo),
      dias: n.diasProgramados,
    })),
  }
}

/** La hoja "No marcaron" solo se agrega si hay alguno. */
export function exportarAsistencias(
  nombreArchivo: string,
  filas: VerificacionAsistencia[],
  noMarcaron: AsistenciaNoMarco[] = [],
) {
  return descargarExcel(nombreArchivo, [
    hojaAsistencias(filas),
    ...(noMarcaron.length > 0 ? [hojaNoMarcaron(noMarcaron)] : []),
  ])
}
