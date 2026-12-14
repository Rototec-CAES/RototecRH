/** Interruptor on/off del alta (primer y último paso, mismo campo): apagado = ni se crea en BioTime ni se une al código del reloj. */
export function EnviarBiometricoSwitch({
  checked,
  vincular,
  onChange,
}: {
  checked: boolean
  /** Ya está en el reloj: encendido = se une a su perfil (no se crea nada allá). */
  vincular?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="space-y-0.5">
        <div id="enviar-biometrico-label" className="text-sm font-semibold text-slate-900">
          ¿Enviar a biométrico?
        </div>
        <p className="text-xs text-slate-500">
          {!checked
            ? 'Al guardar no se enviará al reloj.'
            : vincular
              ? 'Al guardar la ficha se unirá a su perfil del reloj (BioTime).'
              : 'Al guardar se creará el empleado en el reloj (BioTime).'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby="enviar-biometrico-label"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
          checked ? 'bg-sky-500' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  )
}
