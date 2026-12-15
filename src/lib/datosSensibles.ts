import type { CreateEmpleadoInput, EmpleadoBackend } from '@/types'

/** Campo del PUT → dato con el que llegó la ficha. */
const ORIGINAL = {
  numero_identificacion_nacional: 'numeroIdentificacionNacional',
  id_tributario: 'idTributario',
  numero_cuenta: 'numeroCuenta',
} as const satisfies Partial<Record<keyof CreateEmpleadoInput, keyof EmpleadoBackend>>

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

/** true si el servidor mandó el dato tapado (***1234). */
export const estaEnmascarado = (v: string | null | undefined) => /[*•]/.test(v ?? '')

/** true si el valor es el mismo con el que se cargó la ficha (y no está vacío). */
export const sinCambio = (original: unknown, actual: unknown) =>
  texto(original) !== '' && texto(original) === texto(actual)

/**
 * Quita DPI, NIT y cuenta del envío cuando el usuario no los cambió: el PUT solo toca lo que recibe,
 * así un dato enmascarado (***1234) nunca se guarda encima del real.
 */
export function quitarSensiblesSinCambio(
  payload: Partial<CreateEmpleadoInput>,
  empleado: Pick<EmpleadoBackend, (typeof ORIGINAL)[keyof typeof ORIGINAL]>,
): Partial<CreateEmpleadoInput> {
  return Object.fromEntries(
    Object.entries(payload).filter(([campo, valor]) => {
      const original = ORIGINAL[campo as keyof typeof ORIGINAL]
      return !original || !sinCambio(empleado[original], valor)
    }),
  ) as Partial<CreateEmpleadoInput>
}

/**
 * Cuenta que se acepta sin validar si no se toca: la de quien ya cobraba por transferencia o una
 * enmascarada. Si se pasa a transferencia, una cuenta vieja mal escrita sí se debe corregir.
 */
export const cuentaYaAceptada = (e: Pick<EmpleadoBackend, 'formaPago' | 'numeroCuenta'>) =>
  e.formaPago === 'TRANSFERENCIA' || estaEnmascarado(e.numeroCuenta) ? e.numeroCuenta : null
