import { useState, useEffect, useCallback } from 'react'
import { Users, UserPlus, Spinner, Warning, CheckCircle, ShieldCheck, Wrench } from '@phosphor-icons/react'
import { api, ApiError } from '../api/client'
import type { Usuario } from '../types'

export default function TeamView() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [nombreCompleto, setNombreCompleto] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rol, setRol] = useState<'tecnico' | 'admin'>('tecnico')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formOk, setFormOk] = useState(false)

  const loadUsuarios = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await api.listUsuarios()
      setUsuarios(data)
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('Error al cargar el equipo de trabajo.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsuarios()
  }, [loadUsuarios])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    setFormOk(false)
    try {
      await api.createUsuario({
        nombre_completo: nombreCompleto.trim(),
        username: username.trim(),
        password,
        rol,
      })
      setNombreCompleto('')
      setUsername('')
      setPassword('')
      setRol('tecnico')
      setFormOk(true)
      await loadUsuarios()
      setTimeout(() => setFormOk(false), 3000)
    } catch (err) {
      if (err instanceof ApiError) setFormError(err.message)
      else setFormError('No se pudo registrar el trabajador.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
          Equipo y Control de Acceso
        </h1>
        <p className="text-sm text-zinc-400 mt-0.5">
          Registra técnicos y administradores para asignar y transferir órdenes de servicio.
        </p>
      </div>

      {/* Formulario Alta de Trabajador */}
      <form
        onSubmit={handleCreate}
        autoComplete="off"
        className="bg-zinc-900/80 border border-white/10 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus size={16} className="text-emerald-400" />
          <h2 className="text-sm font-medium text-zinc-200">Registrar Nuevo Trabajador</h2>
        </div>

        {formError && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            <Warning size={14} weight="fill" /> {formError}
          </div>
        )}

        {formOk && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs">
            <CheckCircle size={14} weight="fill" /> Trabajador registrado correctamente.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Nombre completo</label>
            <input
              type="text"
              required
              value={nombreCompleto}
              onChange={e => setNombreCompleto(e.target.value)}
              placeholder="Ej. Carlos Méndez"
              className="w-full px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Usuario de acceso</label>
            <input
              type="text"
              required
              autoComplete="off"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Ej. cmendez"
              className="w-full px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Contraseña</label>
            <input
              type="password"
              required
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Mínimo 4 caracteres"
              className="w-full px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Rol</label>
            <select
              value={rol}
              onChange={e => setRol(e.target.value as 'tecnico' | 'admin')}
              className="w-full px-3 py-2 bg-zinc-800/60 border border-white/10 rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-emerald-500/50"
            >
              <option value="tecnico">Técnico de Soporte</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 disabled:opacity-50 transition-colors"
          >
            {saving ? <Spinner size={15} className="animate-spin" /> : <UserPlus size={15} weight="bold" />}
            {saving ? 'Registrando...' : 'Agregar Trabajador'}
          </button>
        </div>
      </form>

      {/* Lista de Personal */}
      <div className="bg-zinc-900/80 border border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center gap-2">
          <Users size={16} className="text-emerald-400" />
          <h2 className="text-sm font-medium text-zinc-200">Personal Activo ({usuarios.length})</h2>
        </div>

        {loading ? (
          <div className="p-8 flex justify-center">
            <Spinner size={24} className="animate-spin text-emerald-500" />
          </div>
        ) : error ? (
          <div className="p-5 text-sm text-red-400">{error}</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/8 bg-zinc-800/40 text-xs text-zinc-500">
                <th className="text-left px-5 py-2.5 font-medium">Nombre</th>
                <th className="text-left px-5 py-2.5 font-medium">Usuario</th>
                <th className="text-left px-5 py-2.5 font-medium">Rol</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map(u => (
                <tr key={u.id} className="border-b border-white/5 last:border-0 hover:bg-zinc-800/30">
                  <td className="px-5 py-3 text-zinc-200 font-medium">{u.nombre_completo}</td>
                  <td className="px-5 py-3 font-mono text-xs text-zinc-400">@{u.username}</td>
                  <td className="px-5 py-3">
                    {u.rol === 'admin' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <ShieldCheck size={12} weight="fill" />
                        Administrador
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-800 text-zinc-300 border border-white/10">
                        <Wrench size={12} />
                        Técnico
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}