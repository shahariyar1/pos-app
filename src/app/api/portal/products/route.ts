import { NextResponse } from "next/server";
import { withApi, rx, type MongoFilter } from "@/lib/api-handler";
import { SELECT, mergeProducts, viewsForIds } from "@/lib/portal-products";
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

  // Read the active catalog once, then merge duplicate shelf records in memory.
  // Calling viewsForIds here caused one additional database query per product (N+1),
  // which made the public shop stay on skeleton cards for a long time.
  const [products, groups] = await Promise.all([
    Product.find({ isActive: true }).select(SELECT).lean(),
    Product.distinct("group", { isActive: true }),
  ]);

  const tokens = q.toLocaleLowerCase().split(/\\s+/).filter(Boolean);
  const available = mergeProducts(products)
    .filter((p) => p.available > 0)
    .filter((p) => !group || p.group === group)
    .filter((p) => tokens.every((token) =>
      p.name.toLocaleLowerCase().includes(token) || p.code.toLocaleLowerCase().includes(token)
    ));

  return NextResponse.json({
    data: available.slice(0, limit),
    total: available.length,
    groups: groups.filter(Boolean).sort(),
    regulars: [],
  });
}, "public");
