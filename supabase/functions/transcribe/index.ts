import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { audioPath, reportType, objectId } = await req.json()

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Скачиваем аудио из Storage
    const { data: audioData, error: storageError } = await supabase.storage
      .from('audio')
      .download(audioPath)

    if (storageError) throw storageError

    // Groq Whisper транскрипция
    const formData = new FormData()
    formData.append('file', new File([audioData], 'audio.webm', { type: 'audio/webm' }))
    formData.append('model', 'whisper-large-v3')
    formData.append('language', 'ru')
    formData.append('response_format', 'json')

    const whisperRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('GROQ_API_KEY')}` },
      body: formData,
    })

    if (!whisperRes.ok) throw new Error(`Whisper error: ${await whisperRes.text()}`)
    const { text: transcript } = await whisperRes.json()

    // Структурирование через Llama
    const structureRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('GROQ_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt(reportType),
          },
          { role: 'user', content: transcript },
        ],
      }),
    })

    if (!structureRes.ok) throw new Error(`Llama error: ${await structureRes.text()}`)
    const structureData = await structureRes.json()
    const items = JSON.parse(structureData.choices[0].message.content).items

    // Удаляем аудио из Storage после обработки
    await supabase.storage.from('audio').remove([audioPath])

    return new Response(
      JSON.stringify({ transcript, items }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error(err)
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

function buildSystemPrompt(type: string): string {
  const base = 'Ты помощник бригадира на стройке. Разбей текст на отдельные пункты. Отвечай ТОЛЬКО JSON.'

  if (type === 'purchase') {
    return `${base}
Формат: {"items": [{"text": "название материала", "quantity": число, "unit": "единица измерения"}]}
Единицы: шт, м, м², м³, кг, т, л, мешок, рулон, лист, упак.
Если количество не указано — поставь null. Если единица не указана — поставь "шт".`
  }

  return `${base}
Формат: {"items": [{"text": "описание пункта"}]}
Каждый пункт — одно конкретное действие или проблема. Убирай слова-паразиты.`
}
