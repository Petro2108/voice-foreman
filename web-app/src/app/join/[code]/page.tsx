'use client'

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type State = 'loading' | 'invite' | 'joining' | 'done' | 'error'

export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params)
  const router = useRouter()
  const [state, setState] = useState<State>('loading')
  const [orgName, setOrgName] = useState('')
  const [objectName, setObjectName] = useState('')
  const [objectId, setObjectId] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [yourName, setYourName] = useState('')

  useEffect(() => {
    const init = async () => {
      const supabase = createClient()

      // Находим объект по invite_code
      const { data: obj, error: objErr } = await supabase
        .from('objects')
        .select('id, name, organization_id, organizations(name)')
        .eq('invite_code', code)
        .single()

      if (objErr || !obj) {
        setErrorMsg('Ссылка недействительна или устарела')
        setState('error')
        return
      }

      const rawOrg = obj.organizations
      const org = Array.isArray(rawOrg) ? rawOrg[0] : rawOrg
      setObjectId(obj.id)
      setObjectName(obj.name)
      setOrgName((org as { name: string } | null)?.name ?? '')

      // Проверяем авторизацию
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setState('invite')
        return
      }

      // Уже авторизован — смотрим есть ли профиль
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, organization_id, name')
        .eq('user_id', user.id)
        .single()

      if (profile) {
        if (profile.organization_id !== obj.organization_id) {
          setErrorMsg('Вы уже состоите в другой организации')
          setState('error')
          return
        }
        // Уже в нужной орге — просто добавляем на объект
        await supabase.from('object_assignments')
          .upsert({ object_id: obj.id, user_id: user.id }, { ignoreDuplicates: true })
        router.push(`/objects/${obj.id}`)
        return
      }

      // Нет профиля — нужно имя чтобы создать
      setYourName(user.user_metadata?.full_name ?? '')
      setState('invite')
    }

    init()
  }, [code, router])

  const join = async () => {
    if (!yourName.trim()) return
    setState('joining')

    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Не авторизован')

      // Находим объект снова для org_id
      const { data: obj } = await supabase
        .from('objects')
        .select('id, organization_id')
        .eq('invite_code', code)
        .single()
      if (!obj) throw new Error('Объект не найден')

      // Создаём профиль бригадира
      const { error: profErr } = await supabase.from('profiles').insert({
        user_id: user.id,
        organization_id: obj.organization_id,
        role: 'brigadier',
        name: yourName.trim(),
      })
      if (profErr) throw profErr

      // Назначаем на объект
      await supabase.from('object_assignments').insert({ object_id: obj.id, user_id: user.id })

      setState('done')
      setTimeout(() => router.push(`/objects/${obj.id}`), 1500)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка')
      setState('error')
    }
  }

  const signIn = () => {
    const supabase = createClient()
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}/api/auth/callback?next=/join/${code}` },
    })
  }

  if (state === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400 text-lg animate-pulse">Загрузка...</div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border p-8 max-w-sm w-full text-center shadow-sm">
          <div className="text-4xl mb-4">😕</div>
          <h1 className="text-xl font-bold mb-2">Ошибка</h1>
          <p className="text-gray-500 text-sm">{errorMsg}</p>
        </div>
      </div>
    )
  }

  if (state === 'done') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-green-50">
        <div className="text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold text-green-700">Вы в команде!</h1>
          <p className="text-gray-500 mt-2">Переход к объекту...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-8 w-full max-w-sm shadow-sm">
        <div className="text-4xl mb-4">🏗️</div>
        <p className="text-sm text-gray-400 mb-1">{orgName}</p>
        <h1 className="text-2xl font-black mb-1">Вас пригласили</h1>
        <p className="text-gray-500 text-sm mb-6">
          на объект <span className="font-semibold text-gray-800">{objectName}</span>
        </p>

        <div className="flex flex-col gap-3">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Ваше имя</label>
            <input
              value={yourName}
              onChange={e => setYourName(e.target.value)}
              placeholder="Иван Петров"
              className="w-full border-2 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <button
            onClick={signIn}
            className="w-full flex items-center justify-center gap-3 border-2 border-gray-200 rounded-xl py-3.5 px-4 font-medium hover:border-gray-300 hover:bg-gray-50 transition-all"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Войти через Google
          </button>

          {/* Если уже вошёл, но нет профиля */}
          <button
            onClick={join}
            disabled={state === 'joining' || !yourName.trim()}
            className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-base disabled:opacity-50 hover:bg-blue-700 transition-colors"
          >
            {state === 'joining' ? 'Присоединяюсь...' : 'Присоединиться →'}
          </button>
        </div>

        <p className="text-xs text-gray-400 mt-4 text-center">
          Вы присоединитесь как бригадир
        </p>
      </div>
    </div>
  )
}
