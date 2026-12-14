import { useEffect } from 'react'
import { useFormContext } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import {
  SEXOS,
  ESTADOS_CIVILES,
  PUEBLOS_GUATEMALA,
  COMUNIDADES_LINGUISTICAS,
  JORNADAS,
  TEMPORALIDAD_CONTRATO,
  TIPOS_CONTRATO,
  TIPOS_DISCAPACIDAD,
  FORMAS_PAGO,
  FRECUENCIAS_PAGO,
  TIPOS_CUENTA,
} from '@/constants/guatemala'
import {
  usePaises,
  useEmpresas,
  useDepartamentos,
  useSubDepartamentos,
  usePuestos,
} from '@/hooks/useCompanyCatalogos'
import { useBiotimeDepartamentos, useBiotimePosiciones, useBiotimeUbicaciones } from '@/hooks/useBiotime'
import { useCrearDepartamento, useCrearPuesto, useCrearSubDepartamento } from '@/hooks/useEstructura'
import { biotimeApi } from '@/api/biotime'
import { posicionBiotimePorNombre } from '@/lib/biometrico'
import type { EmpleadoCreateValues } from '@/lib/validators'
import { CheckboxField, DocumentoIdentidadField, SelectField, TextField, type Opt } from './fields'
import { CatalogoField, type CrearCatalogo } from './CatalogoField'
import { documentoIdentidad } from '@/lib/documentosPais'
import { usePermisos } from '@/hooks/usePermisos'
import { usePerfilBiotime } from '@/hooks/useEmpleados'
import { Icon } from '@iconify/react'
import { PerfilResumen } from './PerfilRelojStep'
import { EnviarBiometricoSwitch } from './EnviarBiometricoSwitch'

/** Pasos del alta. El 0 (perfil del reloj) lo dibuja el wizard; StepContent recibe el índice - 1. */
export const WIZARD_STEPS = [
  { id: 'reloj', title: 'Perfil del reloj' },
  { id: 'pais', title: 'País' },
  { id: 'empresa', title: 'Empresa' },
  { id: 'departamento', title: 'Departamento' },
  { id: 'subdepartamento', title: 'Sub-departamento' },
  { id: 'puesto', title: 'Puesto' },
  { id: 'personales', title: 'Datos personales' },
  { id: 'culturales', title: 'Datos culturales' },
  { id: 'contrato', title: 'Contrato y pago' },
  { id: 'biometrico', title: 'Config. biométrico' },
]

/** Los Select guardan strings; el id real se normaliza al consumirlo (para la cascada). */
export const numOrUndef = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  return Number.isNaN(n) ? undefined : n
}

// MINTRAB / bancos: se envía el identificador string del catálogo (.value/.codigo).
// Si el backend exige el codigoMintrab numérico, cambiar el `value` aquí.
const sexos: Opt[] = SEXOS.map((x) => ({ value: x.value, label: x.label }))
const estadosCiviles: Opt[] = ESTADOS_CIVILES.map((x) => ({ value: x.value, label: x.label }))
const pueblos: Opt[] = PUEBLOS_GUATEMALA.map((x) => ({ value: x.codigo, label: x.label }))
const comunidades: Opt[] = COMUNIDADES_LINGUISTICAS.map((x) => ({ value: x.codigo, label: x.label }))
const jornadas: Opt[] = JORNADAS.map((x) => ({ value: x.value, label: x.label }))
const temporalidades: Opt[] = TEMPORALIDAD_CONTRATO.map((x) => ({ value: x.value, label: x.label }))
const tiposContrato: Opt[] = TIPOS_CONTRATO.map((x) => ({ value: x.value, label: x.label }))
const discapacidades: Opt[] = TIPOS_DISCAPACIDAD.map((x) => ({ value: x.codigo, label: x.label }))
const formasPago: Opt[] = FORMAS_PAGO.map((x) => ({ value: x.value, label: x.label }))
const frecuenciasPago: Opt[] = FRECUENCIAS_PAGO.map((x) => ({ value: x.value, label: x.label }))
const tiposCuenta: Opt[] = TIPOS_CUENTA.map((x) => ({ value: x.value, label: x.label }))

const toOpt = (rows: { id: number; nombre: string }[] | undefined): Opt[] =>
  (rows ?? []).map((r) => ({ value: String(r.id), label: r.nombre }))

const grid = 'grid gap-4 sm:grid-cols-2'

/** Etiquetas de identificación / tributario / seguro social según país (keyName). */
const DOCUMENTOS_POR_PAIS: Record<
  string,
  { identificacion: string; tributario: string; seguroSocial: string }
> = {
  GT: { identificacion: 'DPI', tributario: 'NIT', seguroSocial: 'No. IGSS' },
  HN: { identificacion: 'DNI', tributario: 'RTN', seguroSocial: 'No. IHSS' },
  MX: { identificacion: 'CURP', tributario: 'RFC', seguroSocial: 'No. NSS (IMSS)' },
  SV: { identificacion: 'DUI', tributario: 'NIT', seguroSocial: 'No. ISSS' },
}
const DOCUMENTO_DEFAULT = {
  identificacion: 'Documento de identificación',
  tributario: 'ID tributario',
  seguroSocial: 'No. seguro social',
}

export function StepContent({ index }: { index: number }) {
  const { watch, setValue, getValues, clearErrors } = useFormContext<EmpleadoCreateValues>()
  const paisKey = watch('PAIS')
  const empresaId = numOrUndef(watch('empresa_id'))
  const departamentoId = numOrUndef(watch('id_departamento'))
  const subDepId = numOrUndef(watch('id_sub_departamento'))
  const esTransferencia = watch('forma_pago') === 'TRANSFERENCIA'
  const permisos = usePermisos()
  const verSueldos = permisos.puede('rrhh.empleados', 'ver_salarios')
  // Crear estructura de RRHH (departamento/sub-departamento/puesto) = permiso de Organización.
  const puedeCrearEstructura = permisos.puede('rrhh.organizacion', 'crear')
  // Crear en el reloj: el mismo permiso que registrar a alguien en el biométrico.
  const puedeCrearBiotime = permisos.puede('rrhh.biometrico', 'editar') || permisos.puede('rrhh.empleados', 'crear')
  const qc = useQueryClient()
  /** Recarga una lista y ESPERA a que llegue (para poder seleccionar lo recién creado). */
  const recargar = (queryKey: readonly unknown[]) => () => qc.invalidateQueries({ queryKey, refetchType: 'all' })
  const crearDepto = useCrearDepartamento()
  const crearSubDep = useCrearSubDepartamento()
  const crearPuesto = useCrearPuesto()

  const paises = usePaises()
  const paisId = paises.data?.find((p) => p.codigo === paisKey)?.id
  const empresas = useEmpresas(paisId)
  const departamentos = useDepartamentos(empresaId)
  const subDeps = useSubDepartamentos(departamentoId)
  const puestos = usePuestos(subDepId)
  const bioDeptos = useBiotimeDepartamentos()
  const bioUbic = useBiotimeUbicaciones()
  const bioPos = useBiotimePosiciones()
  // Preselecciona el puesto de BioTime con el mismo nombre que el puesto elegido en RRHH (si está vacío).
  const puestoId = numOrUndef(watch('id_puesto'))
  const puestoRrhh = puestos.data?.find((p) => p.id === puestoId)?.nombre
  const posSugerida = posicionBiotimePorNombre(puestoRrhh, bioPos.data)
  // Alta a partir de un perfil que ya existe en el reloj (paso "Perfil del reloj").
  const origenBio = watch('origen_biometrico')
  const codigoBio = watch('codigo_biotime') as number | undefined
  const enviarBio = watch('enviar_biometrico') !== false
  const switchBio = (
    <EnviarBiometricoSwitch
      checked={enviarBio}
      vincular={origenBio === 'EXISTENTE'}
      onChange={(v) => {
        setValue('enviar_biometrico', v, { shouldDirty: true })
        if (!v) clearErrors(['departamento_biotime', 'ubicacion_biometrico', 'posicion_biotime'])
      }}
    />
  )
  const perfilReloj = usePerfilBiotime(origenBio === 'EXISTENTE' ? codigoBio : undefined)
  useEffect(() => {
    if (posSugerida && !getValues('posicion_biotime'))
      setValue('posicion_biotime', String(posSugerida) as never, { shouldDirty: false })
  }, [posSugerida, getValues, setValue])

  const nombreDe = (rows: { id: number; nombre: string }[] | undefined, id?: number) =>
    rows?.find((r) => r.id === id)?.nombre ?? ''
  const SIN_PERMISO = 'Pida que lo creen en Organización y luego use “Actualizar lista”: lo que lleva no se pierde.'

  const crearDepartamentoRrhh: CrearCatalogo | undefined =
    puedeCrearEstructura && empresaId
      ? {
          etiqueta: 'departamento',
          contexto: <>en la empresa <strong>{nombreDe(empresas.data, empresaId)}</strong></>,
          crear: async (nombre) => ({ ...(await crearDepto.mutateAsync({ departamento: nombre, empresaId })), nombre }),
          refrescar: recargar(['company', 'departamentos', empresaId]),
        }
      : undefined
  const crearSubDepartamentoRrhh: CrearCatalogo | undefined =
    puedeCrearEstructura && departamentoId
      ? {
          etiqueta: 'sub-departamento',
          contexto: <>dentro de <strong>{nombreDe(departamentos.data, departamentoId)}</strong></>,
          crear: async (nombre) => ({
            ...(await crearSubDep.mutateAsync({ nombre, idDepartamento: departamentoId })),
            nombre,
          }),
          refrescar: recargar(['company', 'sub-departamentos', departamentoId]),
        }
      : undefined
  const crearPuestoRrhh: CrearCatalogo | undefined =
    puedeCrearEstructura && subDepId
      ? {
          etiqueta: 'puesto',
          contexto: <>en <strong>{nombreDe(subDeps.data, subDepId)}</strong></>,
          crear: async (nombre) => ({ ...(await crearPuesto.mutateAsync({ nombre, idSubdepartamento: subDepId })), nombre }),
          refrescar: recargar(['company', 'puestos', subDepId]),
        }
      : undefined
  const crearDepartamentoBio: CrearCatalogo | undefined = puedeCrearBiotime
    ? {
        etiqueta: 'departamento del reloj',
        contexto: <>en BioTime (el sistema del reloj)</>,
        crear: (nombre) => biotimeApi.crearDepartamento(nombre),
        refrescar: recargar(['biotime', 'departamentos']),
      }
    : undefined
  const crearPuestoBio: CrearCatalogo | undefined = puedeCrearBiotime
    ? {
        etiqueta: 'puesto del reloj',
        contexto: <>en BioTime (el sistema del reloj)</>,
        crear: (nombre) => biotimeApi.crearPosicion(nombre),
        refrescar: recargar(['biotime', 'posiciones']),
      }
    : undefined

  const docs = DOCUMENTOS_POR_PAIS[paisKey ?? ''] ?? DOCUMENTO_DEFAULT
  const docIdentidad = documentoIdentidad(paisKey)

  switch (index) {
    case 0:
      return (
        <SelectField
          name="PAIS"
          label="País"
          required
          loading={paises.isLoading}
          options={(paises.data ?? []).map((p) => ({ value: p.codigo, label: p.nombre }))}
        />
      )
    case 1:
      return (
        <SelectField
          name="empresa_id"
          label="Empresa"
          required
          loading={empresas.isLoading}
          disabled={!paisKey}
          options={toOpt(empresas.data)}
        />
      )
    case 2:
      return (
        <CatalogoField
          name="id_departamento"
          label="Departamento"
          required
          loading={departamentos.isLoading}
          disabled={!empresaId}
          options={departamentos.data}
          crear={crearDepartamentoRrhh}
          refrescar={recargar(['company', 'departamentos', empresaId])}
          sinPermisoTexto={SIN_PERMISO}
        />
      )
    case 3:
      return (
        <CatalogoField
          name="id_sub_departamento"
          label="Sub-departamento"
          required
          loading={subDeps.isLoading}
          disabled={!departamentoId}
          options={subDeps.data}
          crear={crearSubDepartamentoRrhh}
          refrescar={recargar(['company', 'sub-departamentos', departamentoId])}
          sinPermisoTexto={SIN_PERMISO}
        />
      )
    case 4:
      return (
        <CatalogoField
          name="id_puesto"
          label="Puesto"
          required
          loading={puestos.isLoading}
          disabled={!subDepId}
          options={puestos.data}
          crear={crearPuestoRrhh}
          refrescar={recargar(['company', 'puestos', subDepId])}
          sinPermisoTexto={SIN_PERMISO}
        />
      )
    case 5:
      return (
        <div className={grid}>
          <TextField name="primer_nombre" label="Primer nombre" required />
          <TextField name="segundo_nombre" label="Segundo nombre" />
          <TextField name="tercer_nombre" label="Tercer nombre" />
          <TextField name="primer_apellido" label="Primer apellido" required />
          <TextField name="segundo_apellido" label="Segundo apellido" />
          <TextField name="apellido_casada" label="Apellido de casada" />
          {docIdentidad ? (
            <DocumentoIdentidadField
              key={paisKey}
              name="numero_identificacion_nacional"
              label={docIdentidad.etiqueta}
              required
              doc={docIdentidad}
            />
          ) : (
            <TextField name="numero_identificacion_nacional" label={docs.identificacion} required />
          )}
          <TextField name="id_tributario" label={docs.tributario} required />
          <TextField name="id_seguro_social" label={docs.seguroSocial} required />
          <TextField name="fecha_nacimiento" label="Fecha de nacimiento" required type="date" />
          <SelectField name="sexo" label="Sexo" required options={sexos} />
          <SelectField name="estado_civil" label="Estado civil" required options={estadosCiviles} />
          <TextField name="cantidad_hijos" label="Cantidad de hijos" required type="number" />
          <SelectField name="tipo_discapacidad" label="Tipo de discapacidad" required options={discapacidades} />
          <TextField name="telefono" label="Teléfono" />
          <TextField name="correo" label="Correo" type="email" />
          <TextField name="direccion" label="Dirección" />
          <TextField name="pasaporte" label="Pasaporte" />
        </div>
      )
    case 6:
      return (
        <div className={grid}>
          <SelectField name="pueblo_pertenencia" label="Pueblo de pertenencia" required options={pueblos} />
          <SelectField name="comunidad_linguistica" label="Comunidad lingüística" required options={comunidades} />
          <TextField name="grupo_etnico" label="Grupo étnico" />
          <TextField name="lugar_nacimiento_municipio" label="Lugar de nacimiento (municipio)" />
          <TextField name="permiso_extranjero" label="Permiso/Expediente extranjero" />
        </div>
      )
    case 7:
      return (
        <div className={grid}>
          <SelectField name="jornada" label="Jornada" required options={jornadas} />
          <SelectField name="temporalidad_contrato" label="Temporalidad del contrato" required options={temporalidades} />
          <SelectField name="tipo_contrato" label="Tipo de contrato" required options={tiposContrato} />
          <TextField name="fecha_contratacion" label="Fecha de ingreso" required type="date" />
          <TextField name="fecha_reingreso" label="Fecha de reingreso" type="date" />
          {verSueldos && (
            <TextField name="salario_base_contrato" label="Salario base (Q)" required type="number" step="0.01" />
          )}
          <TextField name="profesion" label="Profesión" />
          <TextField name="titulo" label="Título / diploma" />
          <SelectField name="forma_pago" label="Forma de pago" required options={formasPago} />
          <SelectField name="frecuencia_pago" label="Tipo de nómina" required options={frecuenciasPago} />
          {/* Código único que el banco le da al colaborador para el enrollment; no es un catálogo de bancos. */}
          <TextField
            name="codigo_banco"
            label="Código de banco"
            placeholder="Código del colaborador en el banco"
            required={esTransferencia}
            disabled={!esTransferencia}
          />
          <TextField name="numero_cuenta" label="No. de cuenta" required={esTransferencia} disabled={!esTransferencia} />
          <SelectField
            name="tipo_cuenta"
            label="Tipo de cuenta"
            required={esTransferencia}
            disabled={!esTransferencia}
            options={tiposCuenta}
          />
          <div className="sm:col-span-2">
            <CheckboxField
              name="habilitar_horas_extra"
              label="Habilitar horas extra"
              hint="Calcula horas extra aunque no tenga rol de producción (carga General)"
            />
          </div>
        </div>
      )
    case 8:
      if (origenBio === 'EXISTENTE')
        return (
          <div className="space-y-5">
            {switchBio}
            {enviarBio ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <Icon icon="solar:link-bold" width={18} />
                  Se unirá al perfil que ya existe en el reloj
                </div>
                {perfilReloj.data ? (
                  <PerfilResumen perfil={perfilReloj.data} />
                ) : (
                  <p className="text-sm text-slate-600">Código {codigoBio ?? '—'}</p>
                )}
                <p className="text-xs text-slate-500">
                  No se crea nada nuevo en BioTime: departamento, área y puesto del reloj quedan como los configuró Sistemas.
                </p>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
                <Icon icon="solar:info-circle-bold" width={18} className="mt-0.5 shrink-0" />
                <p>
                  La ficha no se unirá al código {codigoBio ?? ''} del reloj: quedará sin código y sus marcas no
                  aparecerán en Asistencias hasta vincularla desde su ficha.
                </p>
              </div>
            )}
          </div>
        )
      return (
        <div className="space-y-5">
          {switchBio}
          {enviarBio ? (
            <div className={grid}>
              <CatalogoField
                name="departamento_biotime"
                label="Departamento (biométrico)"
                required
                loading={bioDeptos.isLoading}
                options={bioDeptos.data}
                crear={crearDepartamentoBio}
                refrescar={recargar(['biotime', 'departamentos'])}
                sinPermisoTexto="Pida a Sistemas que lo cree en BioTime y luego use “Actualizar lista”."
                ayuda="Cómo se agrupa a la persona en el reloj. Puede ser distinto al departamento de RRHH."
              />
              <CatalogoField
                name="ubicacion_biometrico"
                label="Ubicación / área (biométrico)"
                required
                loading={bioUbic.isLoading}
                options={bioUbic.data}
                refrescar={recargar(['biotime', 'ubicaciones'])}
                ayuda="Los relojes donde podrá marcar. Las ubicaciones están ligadas a relojes físicos: si falta una, la configura Sistemas en BioTime."
              />
              <div className="sm:col-span-2">
                <CatalogoField
                  name="posicion_biotime"
                  label="Puesto (biométrico) · opcional"
                  loading={bioPos.isLoading}
                  options={bioPos.data}
                  crear={crearPuestoBio}
                  refrescar={recargar(['biotime', 'posiciones'])}
                  sugerirCrear={puestoRrhh && bioPos.data && !posSugerida ? puestoRrhh : undefined}
                  ayuda="Solo informativo en el reloj: no impide registrar la huella ni marcar."
                />
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
              <Icon icon="solar:info-circle-bold" width={18} className="mt-0.5 shrink-0" />
              <p>
                No se enviará nada al reloj (BioTime). El empleado quedará en “Pendientes de biométrico” y podrá
                registrarse después desde su ficha.
              </p>
            </div>
          )}
        </div>
      )
    default:
      return null
  }
}
