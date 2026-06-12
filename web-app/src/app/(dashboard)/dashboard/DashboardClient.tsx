'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Profile, SiteObject } from '@/types'

interface ObjectWithReports extends SiteObject {
  reports: {
    id: string
    type: string
    created_at: string
    report_items: { id: string; status: string }[]
  }[]
}

interface Props {
  profile: Profile & { organizations: { name: string; subscription_status: string } }
  initialObjects: ObjectWithReports[]
}

function hasOpenIssues(obj: ObjectWithReports) {
  return obj.reports.some(r => r.type === 'issue' && r.report_items.some(i => i.status === 'new'))
}

function pendingPurchases(obj: ObjectWithReports) {
  return obj.reports
    .filter(r => r.type === 'purchase')
    .flatMap(r => r.report_items)
    .filter(i => i.status === 'new' || i.status === 'accepted').length
}

export default function DashboardClient({ profile, initialObjects }: Props) {
  const [objects, setObjects] = useState(initialObjects)
  const router = useRouter()

  // Realtime — слушаем новые отчёты
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('reports-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reports' }, () => {
        router.refresh()
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [router])

  const activeObjects = objects.filter(o => o.status === 'active')
  const completedObjects = objects.filter(o => o.status === 'completed')

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Голосовой Прораб</h1>
            <p className="text-sm text-gray-500">{profile.organizations?.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">{profile.name}</span>
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">
              {profile.name[0]}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
        {/* Статистика */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Объектов" value={activeObjects.length} color="blue" />
          <StatCard
            label="Проблем"
            value={objects.filter(hasOpenIssues).length}
            color={objects.filter(hasOpenIssues).length > 0 ? 'red' : 'gray'}
          />
          <StatCard
            label="Закупок"
            value={objects.reduce((sum, o) => sum + pendingPurchases(o), 0)}
            color="orange"
          />
        </div>

        {/* Активные объекты */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-gray-700">Активные объекты</h2>
            {profile.role === 'director' && (
              <button
                onClick={() => router.push('/objects/new')}
                className="text-blue-600 text-sm font-medium"
              >
                + Добавить
              </button>
            )}
          </div>

          {activeObjects.length === 0 ? (
            <div className="bg-white rounded-xl border p-8 text-center text-gray-400">
              <p className="text-3xl mb-2">🏗️</p>
              <p>Нет активных объектов</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {activeObjects.map(obj => (
                <ObjectCard
                  key={obj.id}
                  obj={obj}
                  onClick={() => router.push(`/objects/${obj.id}`)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Завершённые */}
        {completedObjects.length > 0 && (
          <section>
            <h2 className="font-semibold text-gray-700 mb-3">Завершённые</h2>
            <div className="flex flex-col gap-2">
              {completedObjects.map(obj => (
                <ObjectCard
                  key={obj.id}
                  obj={obj}
                  onClick={() => router.push(`/objects/${obj.id}`)}
                  muted
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700',
    red: 'bg-red-50 text-red-700',
    orange: 'bg-orange-50 text-orange-700',
    gray: 'bg-gray-50 text-gray-500',
  }
  return (
    <div className={`rounded-xl p-3 text-center ${colors[color]}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs mt-0.5">{label}</div>
    </div>
  )
}

function ObjectCard({ obj, onClick, muted = false }: { obj: ObjectWithReports; onClick: () => void; muted?: boolean }) {
  const issues = hasOpenIssues(obj)
  const purchases = pendingPurchases(obj)
  const lastReport = obj.reports[0]

  return (
    <button
      onClick={onClick}
      className={`bg-white rounded-xl border p-4 text-left w-full hover:shadow-sm active:scale-99 transition-all ${muted ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            {issues && <span className="text-red-500 text-lg">🔴</span>}
            <h3 className="font-semibold text-gray-800">{obj.name}</h3>
          </div>
          {obj.address && <p className="text-sm text-gray-400 mt-0.5">{obj.address}</p>}
        </div>
        <span className="text-gray-300 text-xl">›</span>
      </div>

      <div className="flex gap-3 mt-3">
        {issues && (
          <Badge icon="⚠️" label="Есть проблемы" color="red" />
        )}
        {purchases > 0 && (
          <Badge icon="🛒" label={`${purchases} закупок`} color="orange" />
        )}
        {lastReport && (
          <Badge icon="🕐" label={formatDate(lastReport.created_at)} color="gray" />
        )}
      </div>
    </button>
  )
}

function Badge({ icon, label, color }: { icon: string; label: string; color: string }) {
  const colors: Record<string, string> = {
    red: 'bg-red-50 text-red-600',
    orange: 'bg-orange-50 text-orange-600',
    gray: 'bg-gray-50 text-gray-500',
  }
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${colors[color]}`}>
      {icon} {label}
    </span>
  )
}

function formatDate(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return 'только что'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} мин назад`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} ч назад`
  return d.toLocaleDateString('ru', { day: 'numeric', month: 'short' })
}
