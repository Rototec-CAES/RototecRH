import { useNavigate } from 'react-router-dom'
import { Icon } from '@iconify/react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/PageHeader'
import { FilterCard } from '@/shared/report/report-ui'
import { SinBiometricoMasiva } from './SinBiometricoMasiva'
import { PerfilesSinFicha } from './PerfilesSinFicha'

/**
 * Une fichas de RRHH con perfiles del reloj (BioTime):
 * - arriba, quienes marcan en el reloj sin ficha unida (sus marcas no salen en Asistencias);
 * - abajo, fichas activas sin código del reloj, para vincularlas o registrarlas.
 */
export default function BiometricoPendientesPage() {
  const navigate = useNavigate()
  return (
    <div className="space-y-5">
      <FilterCard>
        <PageHeader
          titulo="Pendientes de biométrico"
          icono="solar:fingerprint-bold"
          descripcion="Une cada ficha con su perfil del reloj. Sin esa unión, la persona no puede registrar su huella o, si ya marca, sus marcas no aparecen en Asistencias."
        >
          <Button variant="outline" onClick={() => navigate('/empleados')}>
            <Icon icon="solar:arrow-left-linear" />
            Volver a empleados
          </Button>
        </PageHeader>
      </FilterCard>
      <FilterCard>
        <PerfilesSinFicha />
      </FilterCard>
      <FilterCard>
        <SinBiometricoMasiva idsCreados={[]} />
      </FilterCard>
    </div>
  )
}
