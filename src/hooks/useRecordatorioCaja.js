import { useState, useEffect, useRef } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

// Horas del día (formato 24h) en las que debe aparecer el recordatorio
// de contar el efectivo y verificar que todo esté en orden.
const HORAS_RECORDATORIO = ['15:30', '17:30', '19:30']
const INTERVALO_REVISION_MS = 20000 // cada 20 segundos
const POSPONER_MINUTOS = 5
const CLAVE_POSPUESTO = 'recordatorioCajaPospuesto'

// Reglas del recordatorio:
// - Solo aparece si hay una caja ABIERTA. Al cerrar la caja desaparece.
// - Solo cuentan las horas que llegan DESPUÉS de abrir la caja.
// - Si ya pasaron varias horas, solo se pide la más reciente.
// - Una hora queda resuelta cuando hay un conteo guardado en Firestore para
//   ese turno y esa hora. Como es Firestore (no el navegador), al confirmarlo
//   en un dispositivo deja de aparecer en todos los demás.
// - "Posponer 5 min" sí es solo de este dispositivo.

function leerPospuesto() {
  try {
    const raw = localStorage.getItem(CLAVE_POSPUESTO)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function guardarPospuesto(valor) {
  try {
    if (valor) localStorage.setItem(CLAVE_POSPUESTO, JSON.stringify(valor))
    else localStorage.removeItem(CLAVE_POSPUESTO)
  } catch {
    // sin localStorage, posponer solo dura mientras no se recargue la página
  }
}

// Limpia las claves que usaba la versión anterior (una por día).
function limpiarClavesViejas() {
  try {
    for (const clave of Object.keys(localStorage)) {
      if (clave.startsWith('recordatorioCaja_')) localStorage.removeItem(clave)
    }
  } catch {
    // nada que limpiar
  }
}

function aFecha(valor) {
  if (!valor) return null
  if (typeof valor.toDate === 'function') return valor.toDate()
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

function fechaDeHora(hora, base) {
  const [h, m] = hora.split(':').map(Number)
  const fecha = new Date(base)
  fecha.setHours(h, m, 0, 0)
  return fecha
}

export function useRecordatorioCaja(turno) {
  const turnoId = turno?.id || null
  const [recordatorioActivo, setRecordatorioActivo] = useState(null) // null | 'HH:MM'
  const [horasContadas, setHorasContadas] = useState(null) // null = cargando
  const pospuestoRef = useRef(leerPospuesto())
  // Si la apertura todavía no tiene hora del servidor (recién abierta o sin
  // internet), se toma el momento en que este dispositivo vio la caja abierta.
  const aperturaLocalRef = useRef({ turnoId: null, fecha: null })

  useEffect(() => {
    limpiarClavesViejas()
  }, [])

  // Conteos ya guardados para este turno, en tiempo real.
  useEffect(() => {
    setHorasContadas(null)
    if (!turnoId) return undefined
    const q = query(collection(db, 'conteosCaja'), where('turnoId', '==', turnoId))
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setHorasContadas(new Set(snapshot.docs.map((d) => d.data().hora)))
      },
      (err) => {
        console.error('No se pudieron leer los conteos de caja:', err.message)
        setHorasContadas(new Set())
      }
    )
    return unsubscribe
  }, [turnoId])

  const fechaApertura = aFecha(turno?.fechaApertura)
  if (turnoId && aperturaLocalRef.current.turnoId !== turnoId) {
    aperturaLocalRef.current = { turnoId, fecha: new Date() }
  }
  const aperturaMs = (fechaApertura || aperturaLocalRef.current.fecha || new Date()).getTime()

  useEffect(() => {
    function verificar() {
      // Sin caja abierta, o mientras se cargan los conteos: no hay aviso.
      if (!turnoId || horasContadas === null) {
        setRecordatorioActivo(null)
        return
      }

      const ahora = new Date()
      // La hora más reciente que ya llegó y que es posterior a la apertura.
      let horaVencida = null
      for (const hora of HORAS_RECORDATORIO) {
        const programada = fechaDeHora(hora, ahora).getTime()
        if (programada <= ahora.getTime() && programada >= aperturaMs) horaVencida = hora
      }

      if (!horaVencida || horasContadas.has(horaVencida)) {
        setRecordatorioActivo(null)
        return
      }

      const pospuesto = pospuestoRef.current
      if (
        pospuesto &&
        pospuesto.turnoId === turnoId &&
        pospuesto.hora === horaVencida &&
        ahora.getTime() < pospuesto.hasta
      ) {
        setRecordatorioActivo(null)
        return
      }

      setRecordatorioActivo(horaVencida)
    }

    verificar()
    const intervalo = setInterval(verificar, INTERVALO_REVISION_MS)
    return () => clearInterval(intervalo)
  }, [turnoId, horasContadas, aperturaMs])

  // Cierra el aviso por ahora; vuelve en 5 minutos si sigue sin contarse.
  function posponerRecordatorio() {
    if (recordatorioActivo && turnoId) {
      pospuestoRef.current = {
        turnoId,
        hora: recordatorioActivo,
        hasta: Date.now() + POSPONER_MINUTOS * 60 * 1000,
      }
      guardarPospuesto(pospuestoRef.current)
    }
    setRecordatorioActivo(null)
  }

  // Se llama después de guardar el conteo en Firestore. Lo oculta de una vez
  // (el listener de conteos también lo confirma, aquí y en otros dispositivos).
  function confirmarConteo() {
    if (recordatorioActivo) {
      setHorasContadas((prev) => new Set([...(prev || []), recordatorioActivo]))
    }
    pospuestoRef.current = null
    guardarPospuesto(null)
    setRecordatorioActivo(null)
  }

  return { recordatorioActivo, posponerRecordatorio, confirmarConteo }
}
