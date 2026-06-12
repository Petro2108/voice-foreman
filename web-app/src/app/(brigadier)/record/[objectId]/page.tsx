'use client'

import { useState, use } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import RecordButton from '@/components/brigadier/RecordButton'
import { createClient } from '@/lib/supabase/client'
import type { ReportType } from '@/types'

const REPORT_TYPES: { type: ReportType; label: string; icon: string; color: string }[] = [
  { type: 'done',     label: 'Выполнено', icon: '✅', color: 'bg-green-100 border-green-400 text-green-800' },
  { type: 'purchase', label: 'Закупить',  icon: '🛒', color: 'bg-blue-100 border-blue-400 text-blue-800' },
  { type: 'issue',    label: 'Проблема',  icon: '⚠️', color: 'bg-red-100 border-red-400 text-red-800' },
]

interface RawItem { text: string; quantity?: number | null; unit?: string | null }

interface PageProps { params: Promise<{ objectId: string }> }

export default function RecordPage({ params }: PageProps) {
  const { objectId } = use(params)
  const router = useRouter()
  const searchParams = useSearchParams()
  const typeParam = searchParams.get('type') as ReportType | null
  const [reportType, setReportType] = useState<ReportType>(
    typeParam && ['done', 'purchase', 'issue'].includes(typeParam) ? typeParam : 'purchase'
  )
  const [items, setItems] = useState<RawItem[]>([])
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'record' | 'edit' | 'done'>('record')
  const [saving, setSaving] = useState(false)

  const handleResult = (text: string, rawItems: RawItem[]) => {
    setTranscript(text)
    setItems(rawItems)
    setStep('edit')
  }

  const updateItem = (i: number, field: keyof RawItem, value: string | number) => {
    setItems(prev => prev.map((item, idx) => idx === i ? { ...item, [field]: value } : item))
  }

  const removeItem = (i: number) => setItems(prev => prev.filter((_, idx) => idx !== i))

  const addItem = () => setItems(prev => [...prev, { text: '', quantity: null, unit: reportType === 'purchase' ? 'шт' : undefined }])

  const sendReport = async () => {
    if (items.length === 0) return
    setSaving(true)
    setError('')

    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Не авторизован')

      const { data: report, error: reportError } = await supabase
        .from('reports')
        .insert({ object_id: objectId, author_id: user.id, type: reportType, transcript })
        .select('id')
        .single()

      if (reportError) throw reportError

      const { error: itemsError } = await supabase.from('report_items').insert(
        items
          .filter(item => item.text.trim())
          .map(item => ({
            report_id: report.id,
            text: item.text.trim(),
            quantity: item.quantity ?? null,
            unit: item.unit ?? null,
          }))
      )

      if (itemsError) throw itemsError

      setStep('done')
      setTimeout(() => router.push(`/objects/${objectId}`), 2000)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      setSaving(false)
    }
  }

  const selectedType = REPORT_TYPES.find(t => t.type === reportType)!

  if (step === 'done') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-green-50">
        <div className="text-center p-8">
          <div className="text-6xl mb-4">✅</div>
          <h2 className="text-2xl font-bold text-green-700">Отчёт отправлен</h2>
          <p className="text-gray-500 mt-2">Директор уже видит его в дашборде</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b px-4 py-3 flex items-center gap-3">
        <button onClick={() => router.back()} className="text-2xl p-1">←</button>
        <h1 className="text-lg font-semibold">Новый отчёт</h1>
      </header>

      <div className="flex-1 flex flex-col p-4 gap-6">
        {/* Тип отчёта */}
        {step === 'record' && (
          <>
            <div>
              <p className="text-sm text-gray-500 mb-3 font-medium uppercase tracking-wide">Тип отчёта</p>
              <div className="grid grid-cols-3 gap-2">
                {REPORT_TYPES.map(t => (
                  <button
                    key={t.type}
                    onClick={() => setReportType(t.type)}
                    className={`
                      p-3 rounded-xl border-2 text-center transition-all
                      ${reportType === t.type ? t.color + ' border-2' : 'bg-white border-gray-200 text-gray-600'}
                    `}
                  >
                    <div className="text-2xl mb-1">{t.icon}</div>
                    <div className="text-sm font-medium">{t.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 flex items-center justify-center">
              <RecordButton
                reportType={reportType}
                objectId={objectId}
                onResult={handleResult}
                onError={setError}
              />
            </div>
          </>
        )}

        {/* Редактирование списка */}
        {step === 'edit' && (
          <>
            <div className={`rounded-xl border-2 px-3 py-2 ${selectedType.color}`}>
              <span className="font-medium">{selectedType.icon} {selectedType.label}</span>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-2 font-medium">Проверьте и исправьте если нужно</p>
              <div className="flex flex-col gap-2">
                {items.map((item, i) => (
                  <div key={i} className="bg-white rounded-xl border p-3 flex gap-2 items-start">
                    <div className="flex-1 flex flex-col gap-1">
                      <input
                        value={item.text}
                        onChange={e => updateItem(i, 'text', e.target.value)}
                        className="text-base border-b border-gray-200 focus:border-blue-400 outline-none pb-1 w-full"
                        placeholder="Название"
                      />
                      {reportType === 'purchase' && (
                        <div className="flex gap-2 mt-1">
                          <input
                            type="number"
                            value={item.quantity ?? ''}
                            onChange={e => updateItem(i, 'quantity', parseFloat(e.target.value))}
                            className="w-20 text-sm border rounded px-2 py-1 outline-none focus:border-blue-400"
                            placeholder="Кол-во"
                          />
                          <input
                            value={item.unit ?? ''}
                            onChange={e => updateItem(i, 'unit', e.target.value)}
                            className="w-20 text-sm border rounded px-2 py-1 outline-none focus:border-blue-400"
                            placeholder="Ед."
                          />
                        </div>
                      )}
                    </div>
                    <button onClick={() => removeItem(i)} className="text-red-400 text-xl p-1">✕</button>
                  </div>
                ))}

                <button
                  onClick={addItem}
                  className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 text-sm"
                >
                  + Добавить пункт
                </button>
              </div>
            </div>

            {transcript && (
              <details className="text-xs text-gray-400">
                <summary className="cursor-pointer">Исходный текст</summary>
                <p className="mt-1 italic">{transcript}</p>
              </details>
            )}
          </>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Кнопка отправки */}
      {step === 'edit' && (
        <div className="p-4 bg-white border-t">
          <button
            onClick={sendReport}
            disabled={saving || items.filter(i => i.text.trim()).length === 0}
            className="w-full py-4 bg-blue-600 text-white rounded-xl text-lg font-bold disabled:opacity-50 active:scale-95 transition-transform"
          >
            {saving ? 'Отправляю...' : `Отправить отчёт (${items.filter(i => i.text.trim()).length} пунктов)`}
          </button>
          <button
            onClick={() => setStep('record')}
            className="w-full py-3 text-gray-500 text-sm mt-2"
          >
            ← Записать заново
          </button>
        </div>
      )}
    </div>
  )
}
