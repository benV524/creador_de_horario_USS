import * as XLSX from 'xlsx'

// Orden de columnas de día tal como aparecen en el Excel, con su nombre en español.
export const DIAS = [
  { col: 'LUNES', letra: 'M', nombre: 'Lunes' },
  { col: 'MARTES', letra: 'T', nombre: 'Martes' },
  { col: 'MIERCOLES', letra: 'W', nombre: 'Miércoles' },
  { col: 'JUEVES', letra: 'R', nombre: 'Jueves' },
  { col: 'VIERNES', letra: 'F', nombre: 'Viernes' },
  { col: 'SABADO', letra: 'S', nombre: 'Sábado' },
]

const DIA_POR_LETRA = Object.fromEntries(DIAS.map((d) => [d.letra, d]))

function hrInicioAHHMM(hrInicioRaw) {
  // Acepta "0930", "930" o "09:30".
  const digits = String(hrInicioRaw ?? '').replace(/\D/g, '').padStart(4, '0').slice(-4)
  const h = digits.slice(0, 2)
  const m = digits.slice(2, 4)
  return `${h}:${m}`
}

export function hhmmAMinutos(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function minutosAHHMM(min) {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// Encabezados alternativos (formato "columnas" del portal USS) mapeados al formato clásico.
// Las claves se comparan sin tildes, mayúsculas ni símbolos.
const ALIAS_COLUMNAS = {
  NRC: 'NRC',
  MATERIA: 'TIPO',
  TIPO: 'TIPO',
  SECCION: 'SECCION',
  COMPONENTE: 'COMPONENTE',
  ASIGNATURA: 'NOMBRE',
  NOMBRE: 'NOMBRE',
  NOMBREASIGNATURA: 'NOMBRE',
  LIGA: 'LIGA',
  CONECTOR: 'CONECTOR',
  HRINICIO: 'HR_INICIO',
  HORAINICIO: 'HR_INICIO',
  HRFIN: 'HR_FIN',
  HORAFIN: 'HR_FIN',
  HORATERMINO: 'HR_FIN',
  LUNES: 'LUNES', LU: 'LUNES',
  MARTES: 'MARTES', MA: 'MARTES',
  MIERCOLES: 'MIERCOLES', MI: 'MIERCOLES',
  JUEVES: 'JUEVES', JU: 'JUEVES',
  VIERNES: 'VIERNES', VI: 'VIERNES',
  SABADO: 'SABADO', SA: 'SABADO',
  NOMBRE_: 'NOMBRE_',
  NOMBREDOCENTE: 'NOMBRE_',
  NOMBREPROFESOR: 'NOMBRE_',
  APELLIDO: 'APELLIDO',
  APELLIDOS: 'APELLIDO',
  APELLIDOSDOCENTE: 'APELLIDO',
  APELLIDODOCENTE: 'APELLIDO',
  APELLIDOSPROFESOR: 'APELLIDO',
  SALA: 'SALA',
  NCURSO: 'CURSO',
  NUMCURSO: 'CURSO',
  NROCURSO: 'CURSO',
  NUMEROCURSO: 'CURSO',
  CURSO: 'CURSO',
}

function claveEncabezado(h) {
  const base = String(h ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
  // "NOMBRE_" del formato clásico (nombre del docente) se conserva tal cual.
  if (base === 'NOMBRE_') return 'NOMBRE_'
  return base.replace(/[^A-Z0-9]/g, '')
}

const VALORES_SIN_DOCENTE = new Set(['SIN DOCENTE', 'SIN DOCENTE/SIN DOCENTE', 'POR DEFINIR'])

// Traduce una fila con cualquier variante de encabezados a las claves del formato clásico.
function normalizarFila(row) {
  const out = {}
  for (const [k, v] of Object.entries(row)) {
    const destino = ALIAS_COLUMNAS[claveEncabezado(k)]
    if (!destino) continue
    // Si dos columnas apuntan al mismo destino, gana la primera con valor.
    if (out[destino] !== undefined && String(out[destino]).trim() !== '') continue
    out[destino] = v
  }
  for (const c of ['NOMBRE_', 'APELLIDO']) {
    if (VALORES_SIN_DOCENTE.has(String(out[c] ?? '').trim().toUpperCase())) out[c] = ''
  }
  return out
}

// Firma estable de una fila cruda, para deduplicar filas idénticas.
function firmaFila(row) {
  return [
    'NRC', 'TIPO', 'CURSO', 'SECCION', 'COMPONENTE', 'NOMBRE', 'LIGA', 'CONECTOR',
    'HR_INICIO', 'HR_FIN', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO',
    'NOMBRE_', 'APELLIDO',
  ].map((c) => String(row[c] ?? '').trim()).join('|')
}

/**
 * Parsea el ArrayBuffer de un .xlsx institucional ICIF a una lista de cursos limpia.
 * @param {ArrayBuffer} arrayBuffer
 * @param {{ duracionBloqueMin?: number, hoja?: string }} opts
 */
export function parseWorkbook(arrayBuffer, opts = {}) {
  const { duracionBloqueMin = 90, hoja } = opts
  const wb = XLSX.read(arrayBuffer, { type: 'array' })
  const sheetName = hoja && wb.SheetNames.includes(hoja) ? hoja : wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false }).map(normalizarFila)

  const warnings = []
  if (rawRows.length === 0) {
    warnings.push(`La hoja "${sheetName}" no tiene filas de datos.`)
  }

  if (rawRows.length > 0 && !rawRows.some((r) => String(r.NRC ?? '').trim())) {
    throw new Error('no se encontró la columna NRC. Revisa que la primera fila tenga los encabezados.')
  }

  // 1. Deduplicar filas exactas.
  const filasVistas = new Set()
  const filasUnicas = []
  for (const row of rawRows) {
    const firma = firmaFila(row)
    if (filasVistas.has(firma)) continue
    filasVistas.add(firma)
    filasUnicas.push(row)
  }

  // 2. Agrupar por NRC, acumulando bloques atómicos (día + hora de inicio).
  const cursosPorNrc = new Map()
  for (const row of filasUnicas) {
    const nrc = String(row.NRC ?? '').trim()
    if (!nrc) continue

    if (!cursosPorNrc.has(nrc)) {
      const apellidoCrudo = String(row.APELLIDO ?? '').trim()
      const apellidos = apellidoCrudo ? apellidoCrudo.split('/').map((s) => s.trim()).filter(Boolean) : []
      cursosPorNrc.set(nrc, {
        nrc,
        tipo: String(row.TIPO ?? '').trim(),
        numCurso: String(row.CURSO ?? '').trim(),
        seccion: String(row.SECCION ?? '').trim(),
        componente: String(row.COMPONENTE ?? '').trim(),
        nombre: String(row.NOMBRE ?? '').trim(),
        liga: String(row.LIGA ?? '').trim(),
        conector: String(row.CONECTOR ?? '').trim(),
        profesorNombre: String(row.NOMBRE_ ?? '').trim(),
        profesorApellidos: apellidos,
        profesorDisplay: [String(row.NOMBRE_ ?? '').trim(), ...apellidos].filter(Boolean).join(' '),
        esInformatica: String(row.TIPO ?? '').trim().toUpperCase() === 'ICIF',
        bloques: [],
        _bloqueSet: new Set(),
      })
    }

    const curso = cursosPorNrc.get(nrc)
    const hrInicioRaw = String(row.HR_INICIO ?? '').trim()
    const horaInicio = hrInicioRaw ? hrInicioAHHMM(hrInicioRaw) : ''
    const hrFinRaw = String(row.HR_FIN ?? '').trim()
    const horaFinReal = hrFinRaw ? hrInicioAHHMM(hrFinRaw) : ''

    for (const dia of DIAS) {
      const valor = String(row[dia.col] ?? '').trim()
      if (!valor) continue
      const claveBloque = `${dia.letra}|${horaInicio}`
      if (curso._bloqueSet.has(claveBloque)) continue
      curso._bloqueSet.add(claveBloque)
      curso.bloques.push({
        dia: dia.letra,
        diaNombre: dia.nombre,
        horaInicio,
        horaInicioMin: horaInicio ? hhmmAMinutos(horaInicio) : null,
        horaFin: horaFinReal,
        horaFinMin: horaFinReal ? hhmmAMinutos(horaFinReal) : null,
      })
    }
  }

  // 2b. Calcular la hora de término. El Excel no la trae, así que se asume una duración
  //     estándar recortada por el inicio del bloque siguiente de la grilla institucional.
  //     Sin esto, un bloque de las 13:11 terminaría 14:41 y chocaría falsamente con uno
  //     de las 14:40 (lo mismo entre 16:10/17:35 y 17:35/19:00).
  const iniciosUnicos = [...new Set(
    [...cursosPorNrc.values()]
      .flatMap((c) => c.bloques)
      .map((b) => b.horaInicioMin)
      .filter((m) => m !== null),
  )].sort((a, b) => a - b)

  const TOLERANCIA_MIN = 10
  function finDeBloque(inicioMin) {
    const finNominal = inicioMin + duracionBloqueMin
    // Solo recorta si el bloque siguiente arranca casi al final del nominal; una diferencia
    // mayor significa que pertenece a otra grilla y sí se solapa de verdad.
    const corte = iniciosUnicos.find(
      (s) => s > inicioMin && s < finNominal && s >= finNominal - TOLERANCIA_MIN,
    )
    return corte ?? finNominal
  }

  for (const curso of cursosPorNrc.values()) {
    for (const bloque of curso.bloques) {
      if (bloque.horaInicioMin === null) continue
      if (bloque.horaFinMin !== null && bloque.horaFinMin > bloque.horaInicioMin) continue
      bloque.horaFinMin = finDeBloque(bloque.horaInicioMin)
      bloque.horaFin = minutosAHHMM(bloque.horaFinMin)
    }
  }

  // 2c. Franjas de la grilla institucional: son las filas del horario.
  //     Los inicios casi iguales (13:10 y 13:11, según el departamento) se funden en uno.
  const canonicos = []
  for (const inicio of iniciosUnicos) {
    const ultimo = canonicos[canonicos.length - 1]
    if (ultimo !== undefined && inicio - ultimo <= TOLERANCIA_MIN) continue
    canonicos.push(inicio)
  }
  const franjas = canonicos.map((inicioMin, i) => {
    const finMin = canonicos[i + 1] ?? finDeBloque(inicioMin)
    return {
      inicioMin,
      finMin,
      etiqueta: `${minutosAHHMM(inicioMin)} – ${minutosAHHMM(finMin)}`,
    }
  })

  const cursos = [...cursosPorNrc.values()].map((c) => {
    const { _bloqueSet, ...resto } = c
    resto.bloques.sort((a, b) => {
      const diaIdxA = DIAS.findIndex((d) => d.letra === a.dia)
      const diaIdxB = DIAS.findIndex((d) => d.letra === b.dia)
      if (diaIdxA !== diaIdxB) return diaIdxA - diaIdxB
      return (a.horaInicioMin ?? 0) - (b.horaInicioMin ?? 0)
    })
    return resto
  })

  // El formato nuevo de la USS no trae LIGA ni CONECTOR: en ese caso la liga se deduce.
  const tieneLigas = rawRows.some((r) => 'LIGA' in r || 'CONECTOR' in r)
  if (!tieneLigas) {
    inferirLigas(cursos)
    return { cursos, warnings, franjas, hoja: sheetName }
  }

  // 3. Resolver conexiones TEO<->LAB/TAL vía LIGA/CONECTOR.
  //    Se agrupa por NOMBRE + TIPO: los códigos de liga ("T1", "L1") se repiten entre las
  //    variantes de un mismo ramo dictadas por departamentos distintos (p.ej. ECUACIONES
  //    DIFERENCIALES existe como DCEX y como INGE), y sin separar por TIPO se cruzarían.
  const cursosPorGrupo = new Map()
  for (const c of cursos) {
    const grupo = `${c.nombre}|${c.tipo}`
    if (!cursosPorGrupo.has(grupo)) cursosPorGrupo.set(grupo, [])
    cursosPorGrupo.get(grupo).push(c)
  }

  for (const c of cursos) {
    if (!c.liga && !c.conector) {
      c.conectados = []
      continue
    }
    const pares = cursosPorGrupo.get(`${c.nombre}|${c.tipo}`) ?? []
    c.conectados = pares
      .filter((o) => o.nrc !== c.nrc && (
        (c.conector && o.liga === c.conector) ||
        (c.liga && o.conector === c.liga)
      ))
      .map((o) => o.nrc)
  }

  return { cursos, warnings, franjas, hoja: sheetName }
}

const ORDEN_PRINCIPAL = ['TEO', 'TAL', 'LAB']

/**
 * Sin columnas de liga, las secciones de un mismo ramo se agrupan por materia y N° de curso
 * (p.ej. DCEX 0006 FISICA). La sección principal (TEO, si hay) queda ligada a todas las
 * secciones de los demás componentes del grupo, y cada una de esas a todas las principales.
 * Así, al agregar la teoría se suma el laboratorio o taller que no tope.
 */
function inferirLigas(cursos) {
  const grupos = new Map()
  for (const c of cursos) {
    c.conectados = []
    const clave = `${c.tipo}|${c.numCurso || c.nombre}|${c.nombre}`
    if (!grupos.has(clave)) grupos.set(clave, [])
    grupos.get(clave).push(c)
  }
  for (const grupo of grupos.values()) {
    const componentes = new Set(grupo.map((c) => c.componente))
    if (componentes.size < 2) continue
    const principal = ORDEN_PRINCIPAL.find((comp) => componentes.has(comp)) ?? grupo[0].componente
    const anclas = grupo.filter((c) => c.componente === principal)
    const resto = grupo.filter((c) => c.componente !== principal)
    for (const a of anclas) {
      a.conectados = resto.map((o) => o.nrc)
      a.ligaInferida = true
    }
    for (const o of resto) {
      o.conectados = anclas.map((a) => a.nrc)
      o.ligaInferida = true
    }
  }
}

export function formatearErrorParseo(err) {
  return err?.message ? `No se pudo leer el Excel: ${err.message}` : 'No se pudo leer el Excel.'
}
