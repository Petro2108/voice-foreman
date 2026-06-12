'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { Profile, SiteObject, ReportItem } from '@/types'

type TabType = 'done' | 'purchase' | 'issue'

const TAB_CFG: Record<TabType, { label: string; icon: string; activeColor: string }> = {
  done:     { label: 'Выполнено', icon: '✅', activeColor: 'border-green-500 text-green-700' },
  purchase: { label: 'Закупки',   icon: '🛒', activeColor: 'border-blue-500 text-blue-700' },
  issue:    { label: 'Проблемы',  icon: '⚠️', activeColor: 'border-red-500 text-red-600' },
}

const ITEM_STATUS: Record<string, { label: string; color: string }> = {
  new:        { label: 'Новое',    color: 'bg-gray-100 text-gray-600' },
  accepted:   { label: 'Принято', color: 'bg-blue-100 text-blue-700' },
  in_transit: { label: 'В пути',  color: 'bg-yellow-100 text-yellow-700' },
  purchased:  { label: 'Куплено', color: 'bg-green-100 text-green-700' },
}

type ReportRow = {
  id: string
  type: TabType
  transcript: string | null
  created_at: string
  author_id: string
  report_items: ReportItem[]
}

interface Props {
  profile: Profile
  object: SiteObject
  initialReports: ReportRow[]
  authorMap: Record<string, string>
}

export default function ObjectClient({ profile, object, initialReports, authorMap }: Props) {
  const [reports, setReports] = useState(initialReports)
  const [activeTab, setActiveTab] = useState<TabType>('purchase')
  const [copied, setCopied] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`object-reports-${object.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'reports',
        filter: `object_id=eq.${object.id}`,
      }, () => { router.refresh() })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [object.id, router])

  const copyInvite = () => {
    navigator.clipboard.writeText(`${window.location.origin}/join/${object.invite_code}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (profile.role === 'brigadier') {
    return <BrigadierView profile={profile} object={object} reports={reports} router={router} />
  }

  const filtered = reports.filter(r => r.type === activeTab)

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => router.push('/dashboard')} className="text-2xl shrink-0">←</button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold truncate">{object.name}</h1>
              {object.address && <p className="text-sm text-gray-400 truncate">{object.address}</p>}
            </div>
          </div>
          <button
            onClick={copyInvite}
            className="shrink-0 flex items-center gap-1.5 text-sm text-blue-600 border border-blue-200 rounded-lg px-3 py-1.5 hover:bg-blue-50 transition-colors"
          >
            {copied ? '✓' : '🔗'} {copied ? 'Скопировано' : 'Пригласить'}
          </button>
        </div>
      </header>

      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-2xl mx-auto flex">
          {(Object.keys(TAB_CFG) as TabType[]).map(tab => {
            const cfg = TAB_CFG[tab]
            const count = reports.filter(r => r.type === tab).length
            const isActive = activeTab === tab
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${
                  isActive ? cfg.activeColor : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {cfg.icon} {cfg.label}
                {count > 0 && (
                  <span className="ml-1.5 text-xs bg-gray-100 rounded-full px-1.5 py-0.5 text-gray-600">{count}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <main className="max-w-2xl mx-auto p-4 flex flex-col gap-3">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border p-10 text-center">
            <p className="text-3xl mb-2">{TAB_CFG[activeTab].icon}</p>
            <p className="text-gray-400">Отчётов пока нет</p>
          </div>
        ) : (
          filtered.map(report => (
            <ReportCard
              key={report.id}
              report={report}
              authorName={authorMap[report.author_id] ?? 'Бригадир'}
            />
          ))
        )}
      </main>
    </div>
  )
}

function BrigadierView({
  object, reports, router,
}: {
  profile: Profile
  object: SiteObject
  reports: ReportRow[]
  router: ReturnType<typeof useRouter>
}) {
  const types: { type: TabType; label: string; icon: string; color: string }[] = [
    { type: 'done',     label: 'Выполнено', icon: '✅', color: 'bg-green-50 border-green-300 text-green-800 active:bg-green-100' },
    { type: 'purchase', label: 'Закупить',  icon: '🛒', color: 'bg-blue-50 border-blue-300 text-blue-800 active:bg-blue-100' },
    { type: 'issue',    label: 'Проблема',  icon: '⚠️', color: 'bg-red-50 border-red-300 text-red-800 active:bg-red-100' },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-4 py-3 flex items-center gap-3">
        <button onClick={() => router.push('/dashboard')} className="text-2xl p-1">←</button>
        <div>
          <h1 className="text-lg font-bold">{object.name}</h1>
          {object.address && <p className="text-sm text-gray-400">{object.address}</p>}
        </div>
      </header>

      <div className="max-w-md mx-auto p-4 flex flex-col gap-4">
        <p className="text-sm text-gray-500 font-medium text-center uppercase tracking-wide mt-2">Что записать?</p>
        <div className="flex flex-col gap-3">
          {types.map(t => (
            <button
              key={t.type}
              onClick={() => router.push(`/record/${object.id}?type=${t.type}`)}
              className={`w-full py-5 rounded-2xl border-2 text-left px-5 transition-all ${t.color}`}
            >
              <span className="text-2xl mr-3">{t.icon}</span>
              <span className="text-lg font-bold">{t.label}</span>
            </button>
          ))}
        </div>

        {reports.length > 0 && (
          <section className="mt-2">
            <p className="text-sm text-gray-500 font-medium mb-2">Последние отчёты</p>
            <div className="flex flex-col gap-2">
              {reports.slice(0, 5).map(r => (
                <div key={r.id} className="bg-white rounded-xl border px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span>{TAB_CFG[r.type].icon}</span>
                    <span className="text-sm text-gray-700">{TAB_CFG[r.type].label}</span>
                    <span className="text-xs text-gray-400">· {r.report_items.length} пунктов</span>
                  </div>
                  <span className="text-xs text-gray-400">{formatDate(r.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

function ReportCard({ report, authorName }: { report: ReportRow; authorName: string }) {
  return (
    <div className="bg-white rounded-xl border overflow-hidden">
      <div className="px-4 py-3 border-b bg-gray-50 flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">{authorName}</span>
        <span className="text-xs text-gray-400">{formatDate(report.created_at)}</span>
      </div>
      <div className="px-4 py-3 flex flex-col gap-2">
        {report.report_items.length === 0 ? (
          <p className="text-sm text-gray-400 italic">Позиции не добавлены</p>
        ) : (
          report.report_items.map(item => (
            <div key={item.id} className="flex items-start gap-2">
              <span className="text-gray-400 mt-0.5">•</span>
              <div className="flex-1 min-w-0">
                <span className="text-sm text-gray-800">{item.text}</span>
                {item.quantity && (
                  <span className="text-sm text-gray-500 ml-1">— {item.quantity} {item.unit}</span>
                )}
              </div>
              {report.type === 'purchase' && (
                <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full ${ITEM_STATUS[item.status]?.color ?? 'bg-gray-100 text-gray-500'}`}>
                  {ITEM_STATUS[item.status]?.label ?? item.status}
                </span>
              )}
            </div>
          ))
        )}
      </div>
      {report.transcript && (
        <details className="px-4 pb-3">
          <summary className="text-xs text-gray-400 cursor-pointer">Исходный текст</summary>
          <p className="text-xs text-gray-500 mt-1 italic">{report.transcript}</p>
        </details>
      )}
    </div>
  )
}

function formatDate(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60000) return 'только что'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} мин назад`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} ч назад`
  return new Date(iso).toLocaleDateString('ru', { day: 'numeric', month: 'short' })
}
