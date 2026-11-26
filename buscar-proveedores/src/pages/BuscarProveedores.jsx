import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { ExternalLink, Search, Pencil, Trash2, Plus, Copy } from 'lucide-react'
import { db } from '../lib/firebase'
import { useProductosCtx } from '../hooks/useProductosContext'

// Busca un artículo en las páginas de los proveedores.
//
// Ningún catálogo deja que otro programa lea sus precios, así que aquí no se
// comparan precios solos: se abre la búsqueda de cada proveedor en su pestaña.
// - Catálogos Kyte nuevos (algo.kyte.site/es): aceptan la búsqueda en el enlace
//   (/es/s/<artículo>) y abren directo con los resultados.
// - Los demás (Kyte antiguo *.catalog.kyte.site, vercatalogo, ecometri…): se
//   abre el catálogo y el artículo queda copiado para pegarlo (Ctrl+V).
//
// La lista de proveedores se guarda en Firestore ('proveedores') y se puede
// editar desde esta misma pantalla.

const PROVEEDORES_INICIALES = [
  { nombre: 'Alaska', url: 'https://jal104.beta.kyte.site/es' },
  { nombre: 'Puerto Rico 171', url: 'https://masko-mas-company.catalog.kyte.site/' },
  { nombre: 'Teclop', url: 'https://teclop.kyte.site/es' },
  { nombre: 'Cima', url: 'https://vercatalogo.com/cimainternacional' },
  { nombre: 'Frente Joma', url: 'https://tienda-mayoristalemman.kyte.site/es' },
  { nombre: 'Weibo', url: 'https://weiboaseso.kyte.site/es' },
  { nombre: 'ALG', url: 'https://distribucionesalg.catalog.kyte.site/' },
  { nombre: 'Joma', url: 'https://catalogomayoristajmtch.kyte.site/es' },
  {
    nombre: 'Container',
    url: 'https://containertechnology.ecometri.shop/573182824747/collections/todo/',
  },
]

function normalizarUrl(url) {
  const texto = String(url || '').trim()
  if (!texto) return ''
  return /^https?:\/\//i.test(texto) ? texto : 'https://' + texto
}

// Devuelve el enlace que hay que abrir y si la búsqueda va incluida en él.
function enlaceBusqueda(urlProveedor, articulo) {
  const url = normalizarUrl(urlProveedor)
  let dominio = ''
  try {
    dominio = new URL(url).hostname
  } catch {
    return { enlace: url, directa: false }
  }
  const termino = articulo.trim()
  const esKyteNuevo = dominio.endsWith('.kyte.site') && !dominio.endsWith('.catalog.kyte.site')
  if (esKyteNuevo && termino) {
    return {
      enlace: `https://${dominio}/es/s/${encodeURIComponent(termino)}`,
      directa: true,
    }
  }
  return { enlace: url, directa: false }
}

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

export default function BuscarProveedores() {
  const { productos } = useProductosCtx()
  const [proveedores, setProveedores] = useState(null) // null = cargando
  const [articulo, setArticulo] = useState('')
  const [aviso, setAviso] = useState(null)
  const [editando, setEditando] = useState(false)
  const [nuevo, setNuevo] = useState({ nombre: '', url: '' })
  const [error, setError] = useState(null)
  const sembradoRef = useRef(false)

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'proveedores'),
      (snapshot) => {
        const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
        lista.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
        setProveedores(lista)
      },
      (err) => {
        setError('No se pudo leer la lista de proveedores: ' + err.message)
        setProveedores([])
      }
    )
    return unsubscribe
  }, [])

  // La primera vez, la lista arranca con los proveedores de la tienda.
  useEffect(() => {
    if (proveedores && proveedores.length === 0 && !error && !sembradoRef.current) {
      sembradoRef.current = true
      const batch = writeBatch(db)
      PROVEEDORES_INICIALES.forEach((p, i) => {
        batch.set(doc(collection(db, 'proveedores')), { ...p, orden: i })
      })
      batch.commit().catch((err) => setError('No se pudo crear la lista: ' + err.message))
    }
  }, [proveedores, error])

  // Nombres del inventario como sugerencias al escribir.
  const sugerencias = useMemo(() => {
    const texto = articulo.trim().toLowerCase()
    if (texto.length < 2) return []
    return [
      ...new Set(
        (productos || [])
          .map((p) => p.nombre)
          .filter((n) => n && n.toLowerCase().includes(texto))
      ),
    ].slice(0, 15)
  }, [productos, articulo])

  async function abrirProveedor(p) {
    const termino = articulo.trim()
    const { enlace, directa } = enlaceBusqueda(p.url, termino)
    window.open(enlace, '_blank', 'noopener')
    if (!directa && termino) {
      const copiado = await copiarTexto(termino)
      setAviso(
        copiado
          ? `En ${p.nombre}: el artículo quedó copiado, pégalo en su buscador (Ctrl+V).`
          : `En ${p.nombre}: escribe "${termino}" en su buscador.`
      )
    } else {
      setAviso(null)
    }
  }

  async function abrirTodos() {
    const termino = articulo.trim()
    if (!termino || !proveedores?.length) return
    for (const p of proveedores) {
      const { enlace } = enlaceBusqueda(p.url, termino)
      window.open(enlace, '_blank', 'noopener')
    }
    const copiado = await copiarTexto(termino)
    setAviso(
      `Se abrieron las búsquedas en ${proveedores.length} pestañas. ` +
        (copiado ? 'En las que no muestran resultados, pega el artículo (Ctrl+V). ' : '') +
        'Si solo se abrió una, permite las ventanas emergentes para esta página (icono en la barra de direcciones) y vuelve a intentar.'
    )
  }

  async function agregarProveedor() {
    const nombre = nuevo.nombre.trim()
    const url = normalizarUrl(nuevo.url)
    if (!nombre || !url) return
    try {
      const orden = Math.max(-1, ...(proveedores || []).map((p) => p.orden ?? 0)) + 1
      await addDoc(collection(db, 'proveedores'), { nombre, url, orden })
      setNuevo({ nombre: '', url: '' })
    } catch (err) {
      setError('No se pudo agregar: ' + err.message)
    }
  }

  async function guardarCampo(p, campo, valor) {
    const limpio = campo === 'url' ? normalizarUrl(valor) : String(valor || '').trim()
    if (!limpio || limpio === p[campo]) return
    try {
      await updateDoc(doc(db, 'proveedores', p.id), { [campo]: limpio })
    } catch (err) {
      setError('No se pudo guardar: ' + err.message)
    }
  }

  async function borrarProveedor(p) {
    if (!confirm(`¿Quitar a ${p.nombre} de la lista?`)) return
    try {
      await deleteDoc(doc(db, 'proveedores', p.id))
    } catch (err) {
      setError('No se pudo quitar: ' + err.message)
    }
  }

  const termino = articulo.trim()

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h1 className="text-2xl font-bold">Buscar en proveedores</h1>
        <button
          onClick={() => setEditando(!editando)}
          className="text-sm border border-line rounded-lg px-3 py-1.5 hover:bg-panel inline-flex items-center gap-1"
        >
          <Pencil size={14} /> {editando ? 'Listo' : 'Editar proveedores'}
        </button>
      </div>
      <p className="text-xs text-muted mb-4">
        Escribe el artículo (o uno parecido) y ábrelo en cada proveedor para comparar quién lo
        tiene más económico.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          abrirTodos()
        }}
        className="flex flex-col sm:flex-row gap-2 mb-3"
      >
        <input
          type="text"
          list="sugerencias-articulo"
          value={articulo}
          onChange={(e) => setArticulo(e.target.value)}
          placeholder="Ej: cable hdmi, control ps4, audífonos bluetooth…"
          className="flex-1 border border-line rounded-lg px-3 py-2"
          autoFocus
        />
        <datalist id="sugerencias-articulo">
          {sugerencias.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={!termino || !proveedores?.length}
          className="bg-brand text-white px-4 py-2 rounded-lg hover:bg-brand-dark disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          <Search size={16} /> Buscar en todos
        </button>
      </form>
      <p className="text-xs text-muted mb-4">
        Tip: busca con pocas palabras (ej. "hdmi 3m" en vez del nombre completo); cada
        proveedor nombra distinto sus productos.
      </p>

      {aviso && (
        <div className="p-3 rounded-lg mb-4 text-sm bg-emerald-950/40 border border-emerald-900 text-emerald-300">
          {aviso}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg mb-4 text-sm bg-red-950/40 border border-red-900 text-red-300">
          {error}
        </div>
      )}

      {proveedores === null ? (
        <p className="text-muted">Cargando proveedores...</p>
      ) : (
        <div className="border border-line rounded-xl bg-card divide-y divide-line">
          {proveedores.map((p) => {
            const { directa } = enlaceBusqueda(p.url, termino || 'x')
            return (
              <div key={p.id} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                {editando ? (
                  <>
                    <input
                      defaultValue={p.nombre}
                      onBlur={(e) => guardarCampo(p, 'nombre', e.target.value)}
                      className="sm:w-44 border border-line rounded-md px-2 py-1 text-sm"
                    />
                    <input
                      defaultValue={p.url}
                      onBlur={(e) => guardarCampo(p, 'url', e.target.value)}
                      className="flex-1 border border-line rounded-md px-2 py-1 text-sm font-mono"
                    />
                    <button
                      onClick={() => borrarProveedor(p)}
                      className="text-red-400 text-sm inline-flex items-center gap-1 hover:underline"
                    >
                      <Trash2 size={14} /> Quitar
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{p.nombre}</p>
                      <p className="text-xs text-muted">
                        {directa
                          ? 'Abre directo con los resultados'
                          : 'Abre el catálogo y copia el artículo para pegarlo (Ctrl+V)'}
                      </p>
                    </div>
                    <button
                      onClick={() => abrirProveedor(p)}
                      className="text-sm border border-line rounded-lg px-3 py-1.5 hover:bg-panel inline-flex items-center justify-center gap-1"
                    >
                      {termino ? (
                        directa ? (
                          <>
                            <ExternalLink size={14} /> Ver resultados
                          </>
                        ) : (
                          <>
                            <Copy size={14} /> Abrir y copiar
                          </>
                        )
                      ) : (
                        <>
                          <ExternalLink size={14} /> Abrir catálogo
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            )
          })}

          {editando && (
            <div className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 bg-panel/40">
              <input
                value={nuevo.nombre}
                onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                placeholder="Nombre"
                className="sm:w-44 border border-line rounded-md px-2 py-1 text-sm"
              />
              <input
                value={nuevo.url}
                onChange={(e) => setNuevo({ ...nuevo, url: e.target.value })}
                placeholder="Enlace del catálogo"
                className="flex-1 border border-line rounded-md px-2 py-1 text-sm font-mono"
              />
              <button
                onClick={agregarProveedor}
                disabled={!nuevo.nombre.trim() || !nuevo.url.trim()}
                className="text-sm bg-brand text-white rounded-lg px-3 py-1.5 disabled:opacity-50 inline-flex items-center gap-1"
              >
                <Plus size={14} /> Agregar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
