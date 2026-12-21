import { useEffect, useRef, useState } from 'react'

/**
 * Ventana para confirmar el guardado. Muestra los topes que siguen sin resolver para que
 * guardar un horario con cruces sea una decisión explícita, y confirma el resultado en la
 * misma ventana: en el celular, un aviso flotante se pierde detrás del teclado.
 */
export default function GuardarDialogo({
  modo, nombreActual, nombreSugerido, cantidadRamos, topesPendientes,
  onConfirmar, onVerGuardados, onCerrar,
}) {
  const esActualizar = modo === 'actualizar'
  const [nombre, setNombre] = useState(esActualizar ? nombreActual : nombreSugerido)
  const [estado, setEstado] = useState('editando') // 'editando' | 'listo' | 'error'
  const [nombreGuardado, setNombreGuardado] = useState('')
  const [topesGuardados, setTopesGuardados] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    const alPresionar = (e) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  const confirmar = (e) => {
    e.preventDefault()
    const limpio = (esActualizar ? nombreActual : nombre.trim()) || nombreSugerido
    inputRef.current?.blur()
    const ok = onConfirmar(limpio)
    setNombreGuardado(limpio)
    setTopesGuardados(topesPendientes.length)
    setEstado(ok === false ? 'error' : 'listo')
  }

  const toleradosPend = topesPendientes.filter((c) => c.permitido)
  const prohibidosPend = topesPendientes.filter((c) => !c.permitido)

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-3 sm:items-center"
      onClick={onCerrar}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guardar-titulo"
        className="w-full max-w-md rounded-2xl border border-linea bg-hoja p-4 shadow-[0_8px_30px_rgba(26,31,28,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        {estado === 'listo' ? (
          <div className="text-center">
            <p id="guardar-titulo" className="text-[17px] font-semibold text-tinta">
              ✓ Horario guardado
            </p>
            <p className="mt-1 text-[14px] text-apagado">
              «{nombreGuardado}» quedó guardado en este navegador
              {topesGuardados > 0 ? ', con sus topes aceptados.' : '.'}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onVerGuardados}
                className="flex-1 rounded-full border border-linea px-3 py-2 text-[14px] font-medium text-tinta hover:border-azul-borde hover:bg-azul-suave hover:text-azul"
              >
                Ver guardados
              </button>
              <button
                type="button"
                onClick={onCerrar}
                className="flex-1 rounded-full bg-azul px-3 py-2 text-[14px] font-medium text-white hover:bg-azul-fuerte"
              >
                Listo
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={confirmar}>
            <p id="guardar-titulo" className="text-[17px] font-semibold text-tinta">
              {esActualizar ? `¿Guardar los cambios en «${nombreActual}»?` : '¿Guardar este horario?'}
            </p>
            <p className="mt-1 text-[14px] text-apagado">
              {cantidadRamos} {cantidadRamos === 1 ? 'ramo' : 'ramos'}.
            </p>

            {!esActualizar && (
              <label className="mt-3 block">
                <span className="rotulo">Nombre</span>
                <input
                  ref={inputRef}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder={nombreSugerido}
                  className="mt-1 w-full rounded-xl border border-linea bg-hoja px-3 py-2 text-[16px] placeholder:text-tenue focus:border-azul focus:outline-none"
                />
              </label>
            )}

            {toleradosPend.length > 0 && (
              <div className="mt-3 rounded border-l-2 border-tolerado bg-tolerado-suave px-3 py-2 text-[13px] text-tolerado">
                <p>
                  Tiene {toleradosPend.length === 1 ? 'un tope' : `${toleradosPend.length} topes`} entre
                  un ramo de carrera y uno de servicio:
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {toleradosPend.map((c) => <li key={c.clave}><strong>{c.etiqueta}</strong></li>)}
                </ul>
                <p className="mt-1">Si lo guardas, quedan aceptados.</p>
              </div>
            )}

            {prohibidosPend.length > 0 && (
              <div className="mt-3 rounded border-l-2 border-tope bg-tope-suave px-3 py-2 text-[13px] text-tope">
                <p>
                  Ojo: {prohibidosPend.length === 1 ? 'hay un tope' : `hay ${prohibidosPend.length} topes`} entre
                  ramos del mismo tipo, que normalmente no se permiten:
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {prohibidosPend.map((c) => <li key={c.clave}><strong>{c.etiqueta}</strong></li>)}
                </ul>
              </div>
            )}

            {estado === 'error' && (
              <p className="mt-3 text-[13px] text-tope">
                No se pudo guardar. Si estás en modo incógnito, el navegador no guarda datos.
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onCerrar}
                className="flex-1 rounded-full border border-linea px-3 py-2 text-[14px] font-medium text-apagado hover:text-tinta"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 rounded-full bg-azul px-3 py-2 text-[14px] font-medium text-white hover:bg-azul-fuerte"
              >
                {topesPendientes.length > 0 ? 'Guardar igual' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
