import { useEffect, useState } from 'react'
import { DIAS } from '../lib/parseExcel'
import { bloquesAFilas } from '../lib/personalizados'

const COMPONENTES = ['TEO', 'LAB', 'TAL', 'AYU']

const filaVacia = () => ({ dia: 'M', inicio: '08:00', fin: '09:20' })

/**
 * Crea un ramo propio o cambia el horario de una sección.
 * - Sección del Excel: solo se editan sus bloques, y se puede volver al horario original.
 * - Ramo propio: se edita todo y se puede eliminar.
 */
export default function EditorRamo({ curso, onGuardar, onRestaurar, onEliminar, onCerrar }) {
  const esNuevo = !curso
  const esPropio = esNuevo || !!curso?.propio

  const [nombre, setNombre] = useState(curso?.nombre ?? '')
  const [componente, setComponente] = useState(curso?.componente ?? 'TEO')
  const [seccion, setSeccion] = useState(curso?.propio ? (curso.seccion === '—' ? '' : curso.seccion) : '')
  const [profesor, setProfesor] = useState(curso?.propio ? curso.profesorDisplay : '')
  const [esCarrera, setEsCarrera] = useState(curso ? !!curso.esInformatica : true)
  const [filas, setFilas] = useState(() => {
    const f = curso ? bloquesAFilas(curso.bloques) : []
    return f.length > 0 ? f : [filaVacia()]
  })
  const [error, setError] = useState('')

  useEffect(() => {
    const alPresionar = (e) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  const cambiarFila = (i, campo, valor) =>
    setFilas((prev) => prev.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))

  const agregarFila = () => setFilas((prev) => {
    const ultima = prev[prev.length - 1]
    return [...prev, ultima ? { ...ultima } : filaVacia()]
  })

  const quitarFila = (i) => setFilas((prev) => prev.filter((_, j) => j !== i))

  const guardar = (e) => {
    e.preventDefault()
    if (esPropio && !nombre.trim()) {
      setError('Ponle un nombre al ramo.')
      return
    }
    if (filas.length === 0) {
      setError('Agrega al menos un bloque de horario.')
      return
    }
    const malas = filas.findIndex((f) => !f.inicio || !f.fin || f.fin <= f.inicio)
    if (malas !== -1) {
      setError(`En el bloque ${malas + 1}, la hora de término debe ser después de la de inicio.`)
      return
    }
    onGuardar({
      nombre: nombre.trim(),
      componente,
      seccion: seccion.trim(),
      profesor: profesor.trim(),
      esCarrera,
      bloques: filas,
    })
  }

  const base = 'rounded-xl border border-linea bg-hoja px-3 py-2 text-[16px] placeholder:text-tenue focus:border-azul focus:outline-none sm:text-[14px]'
  const campo = `w-full ${base}`

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto bg-black/40 p-3 sm:items-center"
      onClick={onCerrar}
      role="presentation"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-titulo"
        onSubmit={guardar}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-linea bg-hoja p-4 shadow-[0_8px_30px_rgba(26,31,28,0.18)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="editor-titulo" className="text-[17px] font-semibold text-tinta">
              {esNuevo ? 'Crear un ramo' : esPropio ? 'Editar ramo propio' : 'Editar horario'}
            </p>
            {!esPropio && (
              <p className="mt-0.5 text-[13px] text-apagado">
                {curso.nombre} · {curso.componente} <span className="tabular">{curso.seccion}</span> · NRC{' '}
                <span className="tabular">{curso.nrc}</span>
              </p>
            )}
          </div>
          <button type="button" onClick={onCerrar} className="text-[14px] leading-none text-tenue hover:text-tinta">
            ✕
          </button>
        </div>

        {esPropio && (
          <div className="mt-3 space-y-2.5">
            <label className="block">
              <span className="rotulo">Nombre del ramo</span>
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej: Ayudantía de Cálculo"
                className={`mt-1 ${campo}`}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="rotulo">Componente</span>
                <select value={componente} onChange={(e) => setComponente(e.target.value)} className={`mt-1 ${campo}`}>
                  {COMPONENTES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="rotulo">Sección (opcional)</span>
                <input value={seccion} onChange={(e) => setSeccion(e.target.value)} placeholder="T01" className={`mt-1 ${campo}`} />
              </label>
            </div>
            <label className="block">
              <span className="rotulo">Profesor (opcional)</span>
              <input value={profesor} onChange={(e) => setProfesor(e.target.value)} className={`mt-1 ${campo}`} />
            </label>
            <fieldset>
              <legend className="rotulo">Tipo de ramo</legend>
              <div className="mt-1 flex gap-2">
                {[[true, 'De carrera'], [false, 'Común / servicio']].map(([valor, texto]) => (
                  <button
                    key={texto}
                    type="button"
                    onClick={() => setEsCarrera(valor)}
                    aria-pressed={esCarrera === valor}
                    className={`flex-1 rounded-full border px-3 py-2 text-[14px] font-medium ${
                      esCarrera === valor
                        ? 'border-azul bg-azul text-white'
                        : 'border-linea bg-hoja text-apagado'
                    }`}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        <div className="mt-4">
          <p className="rotulo">Horario</p>
          <ul className="mt-1.5 space-y-2">
            {filas.map((f, i) => (
              <li key={i} className="rounded-xl border border-linea-suave p-2">
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Día del bloque ${i + 1}`}
                    value={f.dia}
                    onChange={(e) => cambiarFila(i, 'dia', e.target.value)}
                    className={`${base} min-w-0 flex-1 px-2`}
                  >
                    {DIAS.map((d) => <option key={d.letra} value={d.letra}>{d.nombre}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => quitarFila(i)}
                    aria-label={`Quitar bloque ${i + 1}`}
                    className="shrink-0 px-2 text-[16px] text-tenue hover:text-tope"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
                  <input
                    type="time"
                    aria-label={`Inicio del bloque ${i + 1}`}
                    value={f.inicio}
                    onChange={(e) => cambiarFila(i, 'inicio', e.target.value)}
                    className={`${base} tabular w-full min-w-0 px-2`}
                  />
                  <span className="text-tenue">a</span>
                  <input
                    type="time"
                    aria-label={`Término del bloque ${i + 1}`}
                    value={f.fin}
                    onChange={(e) => cambiarFila(i, 'fin', e.target.value)}
                    className={`${base} tabular w-full min-w-0 px-2`}
                  />
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={agregarFila} className="mt-2 text-[14px] font-medium text-azul hover:underline">
            + Agregar bloque
          </button>
        </div>

        {curso?.editado && (
          <p className="mt-3 text-[13px] text-apagado">
            Original del Excel:{' '}
            <span className="tabular">
              {curso.bloquesOriginales.map((b) => `${b.diaNombre} ${b.horaInicio}–${b.horaFin}`).join(', ') || 'sin horario'}
            </span>
          </p>
        )}

        {error && <p className="mt-3 text-[13px] text-tope">{error}</p>}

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
            {esNuevo ? 'Crear y agregar' : 'Guardar'}
          </button>
        </div>

        {curso?.editado && (
          <button
            type="button"
            onClick={onRestaurar}
            className="mt-2 w-full rounded-full px-3 py-2 text-[14px] font-medium text-apagado hover:text-azul"
          >
            Volver al horario del Excel
          </button>
        )}
        {curso?.propio && (
          <button
            type="button"
            onClick={onEliminar}
            className="mt-2 w-full rounded-full px-3 py-2 text-[14px] font-medium text-tope hover:bg-tope-suave"
          >
            Eliminar este ramo
          </button>
        )}
      </form>
    </div>
  )
}
