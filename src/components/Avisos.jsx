const ESTILOS = {
  ok: 'border-l-azul bg-hoja text-tinta',
  aviso: 'border-l-tolerado bg-hoja text-tinta',
  error: 'border-l-tope bg-hoja text-tinta',
}

export default function Avisos({ avisos }) {
  if (avisos.length === 0) return null
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-5 sm:w-80"
    >
      {avisos.map((a) => (
        <div
          key={a.id}
          className={`rounded border border-linea border-l-[3px] px-3 py-2 text-[14px] shadow-[0_2px_8px_rgba(26,31,28,0.10)] ${
            ESTILOS[a.tono] ?? ESTILOS.ok
          }`}
        >
          {a.texto}
        </div>
      ))}
    </div>
  )
}
