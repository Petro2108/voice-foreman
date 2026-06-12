'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function NewObjectPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const create = async () => {
    if (!name.trim()) return
    setLoading(true)
    setError('')

    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Не авторизован')

      const { data: profile } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('user_id', user.id)
        .single()
      if (!profile) throw new Error('Профиль не найден')

      const { data: obj, error: objError } = await supabase
        .from('objects')
        .insert({ organization_id: profile.organization_id, name: name.trim(), address: address.trim() || null })
        .select('id')
        .single()
      if (objError) throw objError

      router.push(`/objects/${obj.id}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка создания')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-4 py-3 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-2xl p-1">←</button>
        <h1 className="text-lg font-semibold">Новый объект</h1>
      </header>

      <div className="max-w-md mx-auto p-4 flex flex-col gap-4 mt-4">
        <div className="bg-white rounded-2xl border p-6 flex flex-col gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Название объекта *</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && create()}
              placeholder="Стенд А12, Квартира 47, Склад №3"
              className="w-full border-2 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-500 transition-colors"
              autoFocus
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Адрес (необязательно)</label>
            <input
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="ул. Строителей 5, павильон 3"
              className="w-full border-2 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <button
            onClick={create}
            disabled={loading || !name.trim()}
            className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-base disabled:opacity-50 hover:bg-blue-700 transition-colors"
          >
            {loading ? 'Создаю...' : 'Создать объект →'}
          </button>
        </div>
      </div>
    </div>
  )
}
