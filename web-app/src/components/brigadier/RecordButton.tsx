'use client'

import { useState, useRef, useCallback } from 'react'

type RecordState = 'idle' | 'recording' | 'processing'

interface RecordButtonProps {
  onResult: (transcript: string, items: RawItem[]) => void
  onError: (msg: string) => void
  reportType: 'done' | 'purchase' | 'issue'
  objectId: string
}

interface RawItem {
  text: string
  quantity?: number | null
  unit?: string | null
}

export default function RecordButton({ onResult, onError, reportType, objectId }: RecordButtonProps) {
  const [state, setState] = useState<RecordState>('idle')
  const [seconds, setSeconds] = useState(0)
  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' })
      mediaRecorder.current = recorder
      chunks.current = []

      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.current.push(e.data) }
      recorder.start(250)

      setState('recording')
      setSeconds(0)
      timer.current = setInterval(() => setSeconds(s => s + 1), 1000)

      // Вибрация — старт записи
      navigator.vibrate?.(100)
    } catch {
      onError('Нет доступа к микрофону. Разрешите доступ в настройках браузера.')
    }
  }, [onError])

  const stopRecording = useCallback(async () => {
    if (!mediaRecorder.current) return
    clearInterval(timer.current!)
    setState('processing')
    navigator.vibrate?.([50, 50, 50])

    mediaRecorder.current.stop()
    mediaRecorder.current.stream.getTracks().forEach(t => t.stop())

    await new Promise<void>(resolve => {
      mediaRecorder.current!.onstop = () => resolve()
    })

    const blob = new Blob(chunks.current, { type: 'audio/webm' })

    try {
      // Загружаем аудио в Supabase Storage
      const { createClient } = await import('@/lib/supabase/client')
      const supabase = createClient()

      const filename = `${objectId}/${Date.now()}.webm`
      const { error: uploadError } = await supabase.storage
        .from('audio')
        .upload(filename, blob, { contentType: 'audio/webm' })

      if (uploadError) throw uploadError

      // Вызываем Edge Function
      const { data, error } = await supabase.functions.invoke('transcribe', {
        body: { audioPath: filename, reportType, objectId },
      })

      if (error) throw error
      onResult(data.transcript, data.items)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ошибка обработки'
      onError(msg)
    } finally {
      setState('idle')
      setSeconds(0)
    }
  }, [objectId, reportType, onResult, onError])

  const label = {
    idle: 'Нажмите и говорите',
    recording: `Запись: ${seconds}с`,
    processing: 'Обрабатываю...',
  }[state]

  const bgColor = {
    idle: 'bg-blue-600 active:bg-blue-700',
    recording: 'bg-red-500 animate-pulse',
    processing: 'bg-gray-500',
  }[state]

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        onPointerDown={state === 'idle' ? startRecording : undefined}
        onPointerUp={state === 'recording' ? stopRecording : undefined}
        onPointerLeave={state === 'recording' ? stopRecording : undefined}
        disabled={state === 'processing'}
        className={`
          w-40 h-40 rounded-full text-white font-bold text-lg
          shadow-xl select-none touch-none
          transition-transform active:scale-95
          ${bgColor}
          disabled:opacity-60
        `}
        aria-label={label}
      >
        {state === 'idle' && <span className="text-4xl mb-2 block">🎙️</span>}
        {state === 'recording' && <span className="text-4xl mb-2 block">⏹️</span>}
        {state === 'processing' && <span className="text-4xl mb-2 block">⏳</span>}
        <span className="text-sm px-2 text-center leading-tight">{label}</span>
      </button>

      {state === 'recording' && (
        <p className="text-gray-500 text-sm">Отпустите кнопку чтобы завершить</p>
      )}
    </div>
  )
}
