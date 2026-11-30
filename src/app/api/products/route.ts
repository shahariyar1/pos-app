
import { NextResponse } from "next/server";
import { withApi, rx, escapeRegex, type MongoFilter } from "@/lib/api-handler";
import { backfillGroupsOnce } from "@/lib/backfill-groups";
import { backfillWarrantyOnce } from "@/lib/backfill-warranty";
import {
  WARRANTY_DEFAULT_DAYS,
  isDisplayItem,
  logReceipt,
} from "@/lib/warranty";
import { productCreateSchema } from "@/lib/validations";
import { Product } from "@/models/product";
import { escapeGroupRegex, resolveProductGroup, uniqueGroupNames } from "@/lib/product-groups";

export const GET = withApi(async (req) => {
  await backfillGroupsOnce();
  await backfillWarrantyOnce();

  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const location = sp.get("location");
  const group = sp.get("group");
  const stock = sp.get("stock");
  const limit = Math.min(Number(sp.get("limit")) || 200, 2000);

  const and: MongoFilter[] = [{ isActive: true }];

  // Treat letter/number transitions as token boundaries, so "Spark5Pro"
  // and "Spark 5 Pro" become the same query. Allow optional separators
  // between tokens, but require the full ordered model tokens to match.
  const searchTokens = q
    .replace(/([a-z])([0-9])/gi, "$1 $2")
    .replace(/([0-9])([a-z])/gi, "$1 $2")
    .split(/\s+/)
    .filter(Boolean);
  // If the query ends in a number, allow a letter suffix (for example,
  // "FC 25" should match "FC 25W"), but never another digit (so
  // "Spark 5" does not match "Spark 50"). Text-ending queries stay exact.
  const finalTokenIsNumeric = /\\d$/.test(searchTokens.at(-1) ?? "");
  const trailingBoundary = finalTokenIsNumeric ? "($|[^0-9])" : "($|[^A-Za-z0-9])";
  const allTermsPattern = searchTokens.length
    ? new RegExp(
        `(^|[^A-Za-z0-9])${searchTokens.map(escapeRegex).join("[^A-Za-z0-9]*")}${trailingBoundary}`,
        "i"
      )
    : null;
  if (allTermsPattern) {
    and.push({
      $or: [
        { name: allTermsPattern },
        { code: allTermsPattern },
        { location: allTermsPattern },
        { familyCode: allTermsPattern },
        { compatibleModels: allTermsPattern },
      ],
    });
  }

  if (location) and.push({ location });
  if (group) {
    const escapedGroup = escapeGroupRegex(group.trim());
    and.push({ group: new RegExp(`^${escapedGroup}$`, "i") });
  }

  if (stock === "out") {
    and.push({ stock: 0 });
  }

  if (stock === "in") {
    and.push({ stock: { $gt: 0 } });
  }

  if (stock === "low") {
    and.push({
      stock: { $gt: 0 },
      $expr: { $lte: ["$stock", "$lowStockThreshold"] },
    });
  }

  const query = Product.find({ $and: and })
    .sort({ name: 1 })
    .limit(limit);

  const [data, total, locations, groups] = await Promise.all([
    query.lean(),
    Product.countDocuments({ $and: and }),
    Product.distinct("location", { isActive: true }),
    Product.distinct("group", { isActive: true }),
  ]);

  const dataWithMatches = data.map((product) => ({
    ...product,
    matchedCompatibleModels: allTermsPattern
      ? (product.compatibleModels ?? []).filter((model) => allTermsPattern.test(model))
      : [],
  }));

  return NextResponse.json({
    data: dataWithMatches,
    total,
    locations: locations.filter(Boolean).sort(),
    groups: uniqueGroupNames(groups),
    unlocked: true,
  });
});

export const POST = withApi(async (req) => {
  const body = productCreateSchema.parse(await req.json());

  const group = await resolveProductGroup(body.group);

  const warrantyDays =
    body.warrantyDays ||
    (isDisplayItem(body) ? WARRANTY_DEFAULT_DAYS : 0);

  const product = await Product.create({
    ...body,
    group,
    compatibleModels: body.compatibleModels || [],
    familyCode: body.familyCode || "",
    warrantyDays,
  });

  await logReceipt(product, product.stock);

  return NextResponse.json(product, { status: 201 });
});
