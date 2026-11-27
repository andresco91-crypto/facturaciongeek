import { useState, useEffect } from 'react'
import { Routes, Route, Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  ShoppingCart,
  Truck,
  Package,
  History,
  FileClock,
  Wallet,
  BarChart3,
  StickyNote,
  FileSpreadsheet,
  Download,
  TrendingUp,
  CreditCard,
  LayoutDashboard,
  RotateCcw,
  Clock,
  ShieldCheck,
  Menu,
  LogOut,
  Users,
  UserCircle,
  Store,
} from 'lucide-react'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { CompraDraftProvider } from './hooks/useCompraDraft'
import { ProductosProvider } from './hooks/useProductosContext'
import { RoleProvider, useRole } from './hooks/useRole'
import { useRecordatorioCaja } from './hooks/useRecordatorioCaja'
import { useTurno } from './hooks/useTurno'
import { useConteosCaja } from './hooks/useConteosCaja'
import { useDevoluciones } from './hooks/useDevoluciones'
import { useColaWeb } from './hooks/useColaWeb'
import { iniciarSincronizacionWeb } from './lib/sincronizarWeb'
import Login from './pages/Login'
import SelectorRol from './pages/SelectorRol'
import ImportarExcel from './pages/ImportarExcel'
import Compras from './pages/Compras'
import Ventas from './pages/Ventas'
import Caja from './pages/Caja'
import Reportes from './pages/Reportes'
import Inventario from './pages/Inventario'
import HistorialVentas from './pages/HistorialVentas'
import HistorialCompras from './pages/HistorialCompras'
import HistorialCaja from './pages/HistorialCaja'
import Notas from './pages/Notas'
import Exportar from './pages/Exportar'
import SugerenciaCompra from './pages/SugerenciaCompra'
import VentasCredito from './pages/VentasCredito'
import Dashboard from './pages/Dashboard'
import Devoluciones from './pages/Devoluciones'
import AsignarGarantias from './pages/AsignarGarantias'
import BuscarProveedores from './pages/BuscarProveedores'

const RUTAS_SOLO_ADMIN = [
  '/compras',
  '/proveedores',
  '/inventario',
  '/historial-compras',
  '/reportes',
  '/importar',
  '/exportar',
  '/sugerencia-compra',
  '/ventas-credito',
  '/asignar-garantias',
  '/dashboard',
]

// "Asignar garantías" ya no aparece en el menú (herramienta de un solo uso),
// pero la ruta y el componente siguen activos por si se necesita de nuevo.
const NAV_ITEMS = [
  { to: '/dashboard', label: 'Inicio', icon: LayoutDashboard, admin: true },
  { to: '/caja', label: 'Caja', icon: Wallet, admin: false },
  { to: '/', label: 'Ventas', icon: ShoppingCart, admin: false },
  { to: '/compras', label: 'Compras', icon: Truck, admin: true },
  { to: '/proveedores', label: 'Buscar en proveedores', icon: Store, admin: true },
  { to: '/reportes', label: 'Reportes', icon: BarChart3, admin: true },
  { to: '/historial', label: 'Historial ventas', icon: History, admin: false },
  { to: '/historial-compras', label: 'Historial compras', icon: FileClock, admin: true },
  { to: '/historial-caja', label: 'Historial de caja', icon: Clock, admin: false },
  { to: '/inventario', label: 'Inventario', icon: Package, admin: true },
  { to: '/devoluciones', label: 'Devoluciones y cambios', icon: RotateCcw, admin: false },
  { to: '/notas', label: 'Notas', icon: StickyNote, admin: false },
  { to: '/sugerencia-compra', label: 'Sugerencia de compra', icon: TrendingUp, admin: true },
  { to: '/importar', label: 'Importar Excel', icon: FileSpreadsheet, admin: true, accent: true },
  { to: '/exportar', label: 'Exportar datos', icon: Download, admin: true },
  { to: '/ventas-credito', label: 'Ventas Addi/Sistecrédito', icon: CreditCard, admin: true },
]

function RutaProtegida({ children }) {
  const { rol } = useRole()
  const location = useLocation()
  if (rol === 'trabajador' && RUTAS_SOLO_ADMIN.includes(location.pathname)) {
    return <Navigate to="/" replace />
  }
  return children
}

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center font-display font-bold text-white text-lg shrink-0">
        G
      </div>
      <span className="font-display font-bold text-lg tracking-tight">
        GEEK<span className="text-brand-light">STORE</span>
      </span>
    </div>
  )
}

function Sidebar({ items, location, cerrado, onNavigate }) {
  return (
    <aside
      className={`fixed md:static z-30 top-0 left-0 h-full w-64 bg-panel border-r border-line flex flex-col transition-transform duration-200 ${
        cerrado ? '-translate-x-full md:translate-x-0' : 'translate-x-0'
      }`}
    >
      <div className="h-16 flex items-center px-5 border-b border-line md:hidden">
        <Logo />
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {items.map(({ to, label, icon: Icon, accent }) => {
          const activo = location.pathname === to
          return (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activo
                  ? 'bg-brand/15 text-brand-light border-l-2 border-brand -ml-[2px] pl-[14px]'
                  : accent
                  ? 'text-emerald-400 hover:bg-card'
                  : 'text-slate-300 hover:bg-card hover:text-white'
              }`}
            >
              <Icon size={18} strokeWidth={2} />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-line flex items-center gap-2 text-xs text-muted">
        <Wallet size={16} />
        <div>
          <p className="font-medium text-slate-300">GeekStore POS</p>
          <p>Versión 1.0.0</p>
        </div>
      </div>
    </aside>
  )
}

function AppLayout() {
  const { cerrarSesion } = useAuth()
  const { rol, cambiarUsuario } = useRole()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [perfilAbierto, setPerfilAbierto] = useState(false)
  const esAdmin = rol === 'admin'

  const { turno, obtenerVentasDelTurno } = useTurno()
  // El aviso de conteo depende de la caja abierta y de los conteos guardados
  // en Firestore, así se comporta igual en todos los dispositivos.
  const { recordatorioActivo, posponerRecordatorio, confirmarConteo } =
    useRecordatorioCaja(turno)
  const { registrarConteo } = useConteosCaja()
  const { obtenerDevolucionesDelTurno } = useDevoluciones()
  const [montoConteo, setMontoConteo] = useState('')
  const [guardandoConteo, setGuardandoConteo] = useState(false)
  const [efectivoEsperado, setEfectivoEsperado] = useState(null)
  const [cargandoEsperado, setCargandoEsperado] = useState(false)

  const itemsVisibles = NAV_ITEMS.filter((item) => !item.admin || esAdmin)
  const { pendientes: pendientesWeb } = useColaWeb()

  // Conexión con geekstore.com.co: envía los avisos pendientes, hace la
  // sincronización del día y reintenta cada 5 minutos y al volver internet.
  useEffect(() => iniciarSincronizacionWeb(), [])

  // Cuando se activa la alerta, calcula cuánto efectivo debería haber en
  // caja en este momento (base + ventas en efectivo + devoluciones), para
  // que se pueda comparar contra lo que realmente se cuenta a mano.
  useEffect(() => {
    async function calcularEsperado() {
      if (!turno) {
        setEfectivoEsperado(null)
        return
      }
      setCargandoEsperado(true)
      try {
        const [ventas, devoluciones] = await Promise.all([
          obtenerVentasDelTurno(turno.id),
          obtenerDevolucionesDelTurno(turno.id),
        ])
        let efectivoVentas = 0
        for (const v of ventas) {
          for (const pago of v.pagos || []) {
            if (pago.metodo === 'efectivo') efectivoVentas += pago.monto
          }
        }
        let efectivoDevoluciones = 0
        for (const dev of devoluciones) {
          if (dev.metodoDiferencia === 'efectivo' && dev.diferencia) {
            efectivoDevoluciones += dev.diferencia
          }
        }
        setEfectivoEsperado(Number(turno.montoInicial) + efectivoVentas + efectivoDevoluciones)
      } finally {
        setCargandoEsperado(false)
      }
    }

    if (recordatorioActivo) {
      calcularEsperado()
    } else {
      setEfectivoEsperado(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordatorioActivo])

  async function handleGuardarConteo(irACaja) {
    if (montoConteo === '') return
    setGuardandoConteo(true)
    try {
      await registrarConteo(turno?.id, recordatorioActivo, montoConteo)
      setMontoConteo('')
      confirmarConteo()
      if (irACaja) navigate('/caja')
    } finally {
      setGuardandoConteo(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      {!menuAbierto ? null : (
        <div
          className="fixed inset-0 bg-black/60 z-20 md:hidden"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      <Sidebar
        items={itemsVisibles}
        location={location}
        cerrado={!menuAbierto}
        onNavigate={() => setMenuAbierto(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 shrink-0 border-b border-line bg-ink/80 backdrop-blur flex items-center justify-between px-4 md:px-6 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMenuAbierto(true)}
              className="md:hidden text-slate-300 hover:text-white"
            >
              <Menu size={22} />
            </button>
            <div className="hidden md:block">
              <Logo />
            </div>
          </div>

          <div className="flex items-center gap-3">
          {pendientesWeb > 0 && (
            <span
              title="Se enviarán solos a geekstore.com.co cuando haya conexión"
              className="hidden sm:inline text-xs bg-amber-950/60 text-amber-300 px-2 py-1 rounded"
            >
              {pendientesWeb} cambio(s) sin enviar a la web
            </span>
          )}
          <div className="relative">
            <button
              onClick={() => setPerfilAbierto(!perfilAbierto)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line hover:bg-card text-sm"
            >
              <UserCircle size={20} className="text-brand-light" />
              <span className="hidden sm:inline text-slate-200">
                {esAdmin ? 'Administrador' : 'Trabajador'}
              </span>
            </button>

            {perfilAbierto && (
              <div className="absolute right-0 mt-2 w-52 bg-card border border-line rounded-lg shadow-xl py-1 z-20">
                <button
                  onClick={() => {
                    setPerfilAbierto(false)
                    cambiarUsuario()
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-panel"
                >
                  <Users size={16} /> Cambiar usuario
                </button>
                <button
                  onClick={() => {
                    setPerfilAbierto(false)
                    cerrarSesion()
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-400 hover:bg-panel"
                >
                  <LogOut size={16} /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Ventas />} />
            <Route
              path="/compras"
              element={
                <RutaProtegida>
                  <Compras />
                </RutaProtegida>
              }
            />
            <Route
              path="/inventario"
              element={
                <RutaProtegida>
                  <Inventario />
                </RutaProtegida>
              }
            />
            <Route path="/historial" element={<HistorialVentas />} />
            <Route
              path="/historial-compras"
              element={
                <RutaProtegida>
                  <HistorialCompras />
                </RutaProtegida>
              }
            />
            <Route path="/caja" element={<Caja />} />
            <Route path="/historial-caja" element={<HistorialCaja />} />
            <Route
              path="/reportes"
              element={
                <RutaProtegida>
                  <Reportes />
                </RutaProtegida>
              }
            />
            <Route path="/notas" element={<Notas />} />
            <Route path="/devoluciones" element={<Devoluciones />} />
            <Route
              path="/importar"
              element={
                <RutaProtegida>
                  <ImportarExcel />
                </RutaProtegida>
              }
            />
            <Route
              path="/exportar"
              element={
                <RutaProtegida>
                  <Exportar />
                </RutaProtegida>
              }
            />
            <Route
              path="/sugerencia-compra"
              element={
                <RutaProtegida>
                  <SugerenciaCompra />
                </RutaProtegida>
              }
            />
            <Route
              path="/ventas-credito"
              element={
                <RutaProtegida>
                  <VentasCredito />
                </RutaProtegida>
              }
            />
            <Route
              path="/asignar-garantias"
              element={
                <RutaProtegida>
                  <AsignarGarantias />
                </RutaProtegida>
              }
            />
            <Route
              path="/proveedores"
              element={
                <RutaProtegida>
                  <BuscarProveedores />
                </RutaProtegida>
              }
            />
            <Route
              path="/dashboard"
              element={
                <RutaProtegida>
                  <Dashboard />
                </RutaProtegida>
              }
            />
          </Routes>
        </main>
      </div>

      {recordatorioActivo && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-amber-700 rounded-2xl p-8 max-w-sm text-center shadow-2xl">
            <p className="text-5xl mb-3">⏰</p>
            <h2 className="text-xl font-display font-bold text-amber-400 mb-2">
              Hora de hacer caja
            </h2>
            <p className="text-slate-300 mb-3">
              Son las {recordatorioActivo}. Escribe cuánto efectivo hay ahora mismo en caja.
              Si no confirmas, este aviso vuelve a aparecer cada 5 minutos.
            </p>

            <div className="bg-panel border border-line rounded-lg p-3 mb-4 text-sm">
              {!turno ? (
                <span className="text-muted">No hay un turno abierto ahora mismo.</span>
              ) : cargandoEsperado || efectivoEsperado === null ? (
                <span className="text-muted">Calculando cuánto debería haber...</span>
              ) : (
                <span className="text-slate-300">
                  Debería haber aproximadamente{' '}
                  <strong className="text-brand-light">
                    ${efectivoEsperado.toLocaleString()}
                  </strong>{' '}
                  en caja
                </span>
              )}
            </div>

            <input
              type="number"
              min="0"
              value={montoConteo}
              onChange={(e) => setMontoConteo(e.target.value)}
              placeholder="Efectivo contado ahora"
              autoFocus
              className="w-full border border-line rounded-lg px-3 py-2 mb-4 text-center text-lg bg-panel"
            />

            <div className="flex flex-col gap-2">
              <button
                onClick={() => handleGuardarConteo(false)}
                disabled={montoConteo === '' || guardandoConteo}
                className="bg-emerald-600 text-white px-5 py-2.5 rounded-lg hover:bg-emerald-700 font-medium disabled:opacity-50"
              >
                {guardandoConteo ? 'Guardando...' : '✓ Guardar conteo'}
              </button>
              <button
                onClick={() => handleGuardarConteo(true)}
                disabled={montoConteo === '' || guardandoConteo}
                className="bg-brand text-white px-5 py-2.5 rounded-lg hover:bg-brand-dark font-medium disabled:opacity-50"
              >
                Guardar e ir a Caja
              </button>
              <button
                onClick={posponerRecordatorio}
                className="bg-panel border border-line text-slate-300 px-5 py-2.5 rounded-lg hover:bg-line font-medium"
              >
                Posponer 5 minutos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SeleccionDeRol() {
  const { rol } = useRole()
  if (!rol) return <SelectorRol />
  return (
    <ProductosProvider>
      <CompraDraftProvider>
        <AppLayout />
      </CompraDraftProvider>
    </ProductosProvider>
  )
}

function AppContent() {
  const { user, cargando } = useAuth()

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink text-muted">
        Cargando...
      </div>
    )
  }

  if (!user) {
    return <Login />
  }

  return (
    <RoleProvider>
      <SeleccionDeRol />
    </RoleProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
