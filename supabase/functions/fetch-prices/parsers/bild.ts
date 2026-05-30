export interface StorePrice {
  store: string;
  price: number | null;
  url: string | null;
  available: boolean;
}

// Check URL slug for бухта and sizes > 1 meter
// Uses (?![a-z]) to avoid matching "30ma" (milliamps) as "30 meters"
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

export async function parseBild(itemName: string): Promise<StorePrice> {
  const store = "Bild";
  try {
    const searchUrl = `https://gomel.bild-shop.by/search/?q=${encodeURIComponent(itemName)}`;
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "ru-RU,ru;q=0.9",
      },
    });

    if (!res.ok) return { store, price: null, url: null, available: false };
    const html = await res.text();

    // Extract product names from image alt attributes — most reliable source
    // Pattern: <a href="/product/..."><img ... alt="Product Name"
    const productNames = new Map<string, string>();
    for (const m of html.matchAll(/href="(\/product\/[^"]+)"[^>]*>\s*<img[^>]+alt="([^"]+)"/g)) {
      if (!productNames.has(m[1])) productNames.set(m[1], m[2]);
    }

    // Collect all product URL positions
    const productUrls: Array<{ index: number; path: string }> = [];
    for (const m of html.matchAll(/href="(\/product\/[^"]+)"/g)) {
      productUrls.push({ index: m.index!, path: m[1] });
    }

    // Iterate through prices, find first product that passes all filters
    for (const priceMatch of html.matchAll(/<div class="current"><strong>(\d+)<\/strong>,(\d+)/g)) {
      const priceIndex = priceMatch.index!;

      const urlsBefore = productUrls.filter((u) => u.index < priceIndex);
      if (urlsBefore.length === 0) continue;

      const productPath = urlsBefore[urlsBefore.length - 1].path;

      // Filter 1: бухта and large sizes (from URL slug)
      if (shouldSkip(productPath)) continue;

      // Filter 2: product name must contain all search query words
      const productName = productNames.get(productPath);
      if (productName && !nameMatchesQuery(productName, itemName)) continue;

      const price = parseFloat(`${priceMatch[1]}.${priceMatch[2]}`);
      if (isNaN(price) || price <= 0) continue;

      return {
        store,
        price,
        url: `https://gomel.bild-shop.by${productPath}`,
        available: true,
      };
    }

    return { store, price: null, url: null, available: false };
  } catch {
    return { store, price: null, url: null, available: false };
  }
}
