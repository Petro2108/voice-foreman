import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { storagePath, projectId } = await req.json();
    if (!storagePath || !projectId) {
      return new Response(
        JSON.stringify({ error: "storagePath and projectId are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Download audio from Supabase Storage
    const { data: audioData, error: downloadError } = await supabase
      .storage
      .from("audio")
      .download(storagePath);

    if (downloadError) throw new Error(`Storage download failed: ${downloadError.message}`);

    // 2. Transcribe with Groq Whisper
    const formData = new FormData();
    formData.append("file", audioData, "audio.m4a");
    formData.append("model", "whisper-large-v3");
    formData.append("language", "ru");
    formData.append("response_format", "json");

    const transcribeRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: formData,
    });

    if (!transcribeRes.ok) {
      const err = await transcribeRes.text();
      throw new Error(`Groq Whisper error: ${err}`);
    }

    const { text } = await transcribeRes.json();
    if (!text || text.trim() === "") {
      return new Response(
        JSON.stringify({ items: [], rawText: "" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Structure with Groq Llama
    const structureRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "system",
            content: `Ты помощник строителя. Из текста извлеки список строительных материалов или электрооборудования.
Верни ТОЛЬКО JSON массив без пояснений и markdown:
[{"name": "название", "quantity": число, "unit": "единица"}]

Правила:
- quantity всегда число (не строка)
- unit: "шт", "м", "м²", "м³", "кг", "мешок", "рулон", "упак", "л", "пара"
- Если количество не указано — quantity: 1
- Нормализуй: "цемент м400" → "Цемент М400", "арматура 12" → "Арматура 12мм"
- Если текст не содержит материалов — верни []`,
          },
          { role: "user", content: text },
        ],
        temperature: 0.1,
        max_tokens: 1024,
      }),
    });

    if (!structureRes.ok) {
      const err = await structureRes.text();
      throw new Error(`Groq Llama error: ${err}`);
    }

    const structureData = await structureRes.json();
    const content = structureData.choices[0]?.message?.content ?? "[]";

    // Parse JSON, handle potential markdown code blocks
    const jsonString = content.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
    let items: { name: string; quantity: number; unit: string }[] = [];
    try {
      items = JSON.parse(jsonString);
    } catch {
      items = [];
    }

    // 4. Clean up audio file from Storage
    await supabase.storage.from("audio").remove([storagePath]);

    return new Response(
      JSON.stringify({ items, rawText: text }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
