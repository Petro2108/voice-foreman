export interface StorePrice {
  store: string;
  price: number | null;
  url: string | null;
  available: boolean;
}

// Skip coils (бухта) and sizes > 1 meter (same logic as bild.ts)
function shouldSkip(productSlug: string): boolean {
  const s = productSlug.toLowerCase();
  if (s.includes("buhta") || s.includes("бухта")) return true;
  for (const m of s.matchAll(/(\d+)m(?![a-z])/g)) {
    if (parseInt(m[1]) > 1) return true;
  }
  return false;
}

// All words from the search query must appear in the product name
function nameMatchesQuery(productName: string, query: string): boolean {
  const name = productName.toLowerCase();
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  return words.every((word) => name.includes(word));
}

const OMA_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ru-RU,ru;q=0.9",
  "Referer": "https://oma.by/",
};

async function fetchOma(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    // First request — may trigger bot-protection returning hg-security cookie in JS
    const res1 = await fetch(url, { signal: controller.signal, headers: OMA_HEADERS })
      .finally(() => clearTimeout(timeoutId));

    const html1 = await res1.text();
    if (!res1.ok || html1.length < 1000) return null;

    // Check if bot protection is present (hg-security cookie embedded in page JS)
    const cookieMatch = html1.match(/hg-security=([^;'"]+)/);
    if (!cookieMatch) return html1; // no protection, page is real

    // Second request — with extracted security cookie
    const controller2 = new AbortController();
    const timeoutId2 = setTimeout(() => controller2.abort(), 15000);
    const res2 = await fetch(url, {
      signal: controller2.signal,
      headers: { ...OMA_HEADERS, "Cookie": `hg-security=${cookieMatch[1]}` },
    }).finally(() => clearTimeout(timeoutId2));

    if (!res2.ok) return null;
    const html2 = await res2.text();
    return html2.length > 1000 ? html2 : null;
  } catch {
    return null;
  }
}

export async function parseOma(itemName: string): Promise<StorePrice> {
  const store = "ОМА";
  try {
    const searchUrl = `https://oma.by/search/?q=${encodeURIComponent(itemName)}`;
    const html = await fetchOma(searchUrl);
    if (!html) return { store, price: null, url: null, available: false };

    // Product links: href="/slug-123456-p?q=..." — strip query params to get clean path
    // Name is the direct text of the <a> tag: <a href="...">Product Name</a>
    const products = new Map<string, string>(); // path -> name
    const productPositions: Array<{ index: number; path: string }> = [];

    for (const m of html.matchAll(/href="(\/[^"?#]+-\d+-p)[^"]*"[^>]*>\s*([^<]{3,})/g)) {
      const path = m[1];
      const name = m[2].trim();
      if (!products.has(path)) products.set(path, name);
      productPositions.push({ index: m.index!, path });
    }

    // Prices in format "55,70 р." — find first product that passes all filters
    for (const priceMatch of html.matchAll(/(\d+[.,]\d{2})\s*р\./g)) {
      const priceIndex = priceMatch.index!;

      const urlsBefore = productPositions.filter((u) => u.index < priceIndex);
      if (urlsBefore.length === 0) continue;

      const productPath = urlsBefore[urlsBefore.length - 1].path;

      if (shouldSkip(productPath)) continue;

      const productName = products.get(productPath);
      if (productName && !nameMatchesQuery(productName, itemName)) continue;

      const price = parseFloat(priceMatch[1].replace(",", "."));
      if (isNaN(price) || price <= 0) continue;

      return {
        store,
        price,
        url: `https://oma.by${productPath}`,
        available: true,
      };
    }

    return { store, price: null, url: null, available: false };
  } catch {
    return { store, price: null, url: null, available: false };
  }
}
