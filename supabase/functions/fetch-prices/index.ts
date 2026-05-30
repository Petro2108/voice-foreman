import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseBild } from "./parsers/bild.ts";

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
    const { projectId } = await req.json();
    if (!projectId) {
      return new Response(
        JSON.stringify({ error: "projectId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get all items for the project
    const { data: items, error: itemsError } = await supabase
      .from("items")
      .select("id, name, unit")
      .eq("project_id", projectId);

    if (itemsError) throw new Error(`Failed to load items: ${itemsError.message}`);
    if (!items || items.length === 0) {
      return new Response(
        JSON.stringify({ updated: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Only parse items sold by piece or meter
    const parsableItems = items.filter((item) =>
      ["шт", "м"].includes((item.unit ?? "").toLowerCase())
    );

    // Fetch prices for all items in parallel
    const pricePromises = parsableItems.map(async (item) => {
      const [bildPrice] = await Promise.all([
        parseBild(item.name),
      ]);

      return [
        { ...bildPrice, item_id: item.id, project_id: projectId, currency: "BYN", updated_at: new Date().toISOString() },
      ];
    });

    const allPrices = (await Promise.all(pricePromises)).flat();

    // Upsert all prices (update if exists, insert if not)
    const { error: upsertError } = await supabase
      .from("prices")
      .upsert(
        allPrices.map((p) => ({
          item_id: p.item_id,
          project_id: p.project_id,
          store: p.store,
          price: p.price,
          currency: p.currency,
          url: p.url,
          available: p.available,
          updated_at: p.updated_at,
        })),
        { onConflict: "item_id,store" }
      );

    if (upsertError) throw new Error(`Failed to save prices: ${upsertError.message}`);

    return new Response(
      JSON.stringify({ updated: allPrices.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
