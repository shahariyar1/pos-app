import { NextResponse } from "next/server";
import { withApi, rx, type MongoFilter } from "@/lib/api-handler";
import { SELECT, viewsForIds } from "@/lib/portal-products";
import { Product } from "@/models/product";

const isId = (s: string) => /^[a-f\d]{24}$/i.test(s);

/**
 * The shop window. A customer sees price and stock, never cost or shelf location.
 *  - ?ids=a,b,c  : exactly those products (the cart uses this, so it never misses an item)
 *  - otherwise   : search / group filter, merged so one product is one card, with ?limit= for "show more"
 */
export const GET = withApi(async (req) => {
  const sp = req.nextUrl.searchParams;

  const idsParam = sp.get("ids");
  if (idsParam) {
    const ids = idsParam.split(",").filter(isId).slice(0, 100);
    const data = await viewsForIds(ids);
    return NextResponse.json({ data, total: data.length, groups: [], regulars: [] });
  }

  const q = sp.get("q")?.trim() ?? "";
  const group = sp.get("group");
  const limit = Math.min(Number(sp.get("limit")) || 60, 300);

  const filter: MongoFilter = { isActive: true };
  if (group) filter.group = group;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length) filter.$and = tokens.map((t) => ({ $or: [{ name: rx(t) }, { code: rx(t) }] }));

  const [products, groups] = await Promise.all([
    Product.find(filter).select(SELECT).lean(),
    Product.distinct("group", { isActive: true }),
  ]);

  // Resolve stock using the same all-shelf aggregation as the product detail page.
  // Searching first and merging only those matches can under/over-report stock when
  // duplicate shelf records do not all match the same search text.
  const views = await viewsForIds(products.map((p) => String(p._id)));
  const unique = new Map<string, (typeof views)[number]>();
  for (const p of views) {
    const key = `${p.name.toLowerCase()}|${p.code.toLowerCase()}|${p.group.toLowerCase()}|${p.price}`;
    if (!unique.has(key)) unique.set(key, p);
  }
  const available = [...unique.values()]
    .filter((p) => p.available > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({
    data: available.slice(0, limit),
    total: available.length,
    groups: groups.filter(Boolean).sort(),
    regulars: [],
  });
}, "public");
