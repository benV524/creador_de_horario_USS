import { DIAS, hhmmAMinutos, minutosAHHMM } from './parseExcel.js'

// Cambios que hace el usuario sobre los datos del Excel, guardados en el navegador:
// - `ediciones`: horario reemplazado de una sección existente, por NRC.
// - `creados`: ramos propios que no vienen en el Excel (un ayudantía, un ramo de otra sede…).
// Se guardan aparte del Excel para poder restaurar el original en cualquier momento.

const CLAVE = 'horario-uss:personalizados'
const VERSION = 1

const VACIO = { ediciones: {}, creados: [] }

export function leerPersonalizados() {
  try {
    const texto = window.localStorage.getItem(CLAVE)
    if (!texto) return VACIO
    const datos = JSON.parse(texto)
    if (!datos || datos.version !== VERSION) return VACIO
    return {
      ediciones: datos.ediciones && typeof datos.ediciones === 'object' ? datos.ediciones : {},
      creados: Array.isArray(datos.creados) ? datos.creados : [],
    }
  } catch {
    return VACIO
  }
}

export function escribirPersonalizados(pers) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify({ version: VERSION, ...pers }))
    return true
  } catch {
    return false
  }
}

export function nuevoNrcPropio() {
  return `P${Date.now().toString(36).slice(-5).toUpperCase()}`
}

/** [{dia:'M', inicio:'08:00', fin:'09:20'}] → bloques con la forma que produce parseExcel. */
export function construirBloques(lista) {
  return lista
    .filter((b) => b.dia && b.inicio && b.fin)
    .map((b) => {
      const dia = DIAS.find((d) => d.letra === b.dia)
      const inicioMin = hhmmAMinutos(b.inicio)
      const finMin = hhmmAMinutos(b.fin)
      return {
        dia: b.dia,
        diaNombre: dia?.nombre ?? b.dia,
        horaInicio: minutosAHHMM(inicioMin),
        horaInicioMin: inicioMin,
        horaFin: minutosAHHMM(finMin),
        horaFinMin: finMin,
      }
    })
    .sort((a, b) => {
      const da = DIAS.findIndex((d) => d.letra === a.dia)
      const db = DIAS.findIndex((d) => d.letra === b.dia)
      return da !== db ? da - db : a.horaInicioMin - b.horaInicioMin
    })
}

/** Bloques de un curso → filas editables del formulario. */
export function bloquesAFilas(bloques) {
  return bloques
    .filter((b) => b.horaInicioMin !== null)
    .map((b) => ({ dia: b.dia, inicio: b.horaInicio, fin: b.horaFin }))
}

/** Aplica ediciones y ramos propios sobre los cursos del Excel. No modifica los originales. */
export function aplicarPersonalizados(cursos, pers) {
  const resultado = cursos.map((c) => {
    const edicion = pers.ediciones[c.nrc]
    if (!edicion) return c
    return {
      ...c,
      bloques: construirBloques(edicion.bloques ?? []),
      bloquesOriginales: c.bloques,
      editado: true,
    }
  })

  for (const p of pers.creados) {
    const profesor = String(p.profesor ?? '').trim()
    resultado.push({
      nrc: p.nrc,
      tipo: 'PROPIO',
      numCurso: '',
      seccion: String(p.seccion ?? '').trim() || '—',
      componente: p.componente || 'TEO',
      nombre: String(p.nombre ?? '').trim().toUpperCase() || 'RAMO PROPIO',
      liga: '',
      conector: '',
      profesorNombre: profesor,
      profesorApellidos: [],
      profesorDisplay: profesor,
      esInformatica: !!p.esCarrera,
      bloques: construirBloques(p.bloques ?? []),
      conectados: [],
      propio: true,
    })
  }
  return resultado
}

/**
 * Las filas de la grilla vienen del Excel; si un horario editado cae fuera de ellas
 * (p.ej. un bloque a las 21:00), se agrega una fila para que se vea.
 */
export function extenderFranjas(franjas, cursos) {
  if (franjas.length === 0) return franjas
  const bloques = cursos.flatMap((c) => c.bloques).filter((b) => b.horaInicioMin !== null)
  const min = Math.min(...bloques.map((b) => b.horaInicioMin))
  const max = Math.max(...bloques.map((b) => b.horaFinMin ?? b.horaInicioMin + 90))
  const resultado = [...franjas]
  const primera = resultado[0]
  if (min < primera.inicioMin) {
    resultado.unshift({ inicioMin: min, finMin: primera.inicioMin, etiqueta: `${minutosAHHMM(min)} – ${minutosAHHMM(primera.inicioMin)}` })
  }
  const ultima = resultado[resultado.length - 1]
  if (max > ultima.finMin) {
    resultado.push({ inicioMin: ultima.finMin, finMin: max, etiqueta: `${minutosAHHMM(ultima.finMin)} – ${minutosAHHMM(max)}` })
  }
  return resultado
}
