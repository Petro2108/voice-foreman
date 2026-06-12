'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function OnboardingPage() {
  const router = useRouter()
  const [orgName, setOrgName] = useState('')
  const [yourName, setYourName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const createOrg = async () => {
    if (!orgName.trim() || !yourName.trim()) return
    setLoading(true)
    setError('')

    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Не авторизован')

      // Создаём организацию
      const { data: org, error: orgError } = await supabase
        .from('organizations')
        .insert({ name: orgName.trim() })
        .select('id')
        .single()
      if (orgError) throw orgError

      // Создаём профиль директора
      const { error: profileError } = await supabase
        .from('profiles')
        .insert({
          user_id: user.id,
          organization_id: org.id,
          role: 'director',
          name: yourName.trim(),
        })
      if (profileError) throw profileError

      router.push('/dashboard')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка создания')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-8 w-full max-w-sm shadow-sm">
        <div className="text-3xl mb-4">👋</div>
        <h1 className="text-2xl font-black mb-1">Добро пожаловать!</h1>
        <p className="text-gray-500 text-sm mb-8">Создайте вашу организацию. Это займёт минуту.</p>

        <div className="flex flex-col gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Название компании</label>
            <input
              value={orgName}
              onChange={e => setOrgName(e.target.value)}
              placeholder="ООО Строй Плюс"
              className="w-full border-2 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-500 transition-colors"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Ваше имя</label>
            <input
              value={yourName}
              onChange={e => setYourName(e.target.value)}
              placeholder="Иван Петров"
              className="w-full border-2 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <button
            onClick={createOrg}
            disabled={loading || !orgName.trim() || !yourName.trim()}
            className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-base disabled:opacity-50 hover:bg-blue-700 transition-colors mt-2"
          >
            {loading ? 'Создаю...' : 'Создать организацию →'}
          </button>
        </div>

        <p className="text-xs text-gray-400 mt-6 text-center">
          После этого вы сможете добавить объекты и пригласить бригадиров
        </p>
      </div>
    </div>
  )
}
