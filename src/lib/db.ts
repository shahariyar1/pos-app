import mongoose from "mongoose";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { _mongoose?: Cache };
const cache: Cache = (g._mongoose ??= { conn: null, promise: null });

/** Cached connection: survives hot reloads in dev and warm lambdas in prod. */
export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  if (cache.conn) return cache.conn;
  cache.promise ??= mongoose.connect(uri, { bufferCommands: false, maxPoolSize: 10 });
  try {
    cache.conn = await cache.promise;
    // Migrate the legacy unique index so only active products participate.
    // This keeps historical soft-deleted records without letting them block edits.
    const products = mongoose.connection.collection("products");
    const indexes = await products.indexes();
    const legacyIndex = indexes.find(
      (index) =>
        index.name === "code_1_name_1_location_1" &&
        index.unique === true &&
        !index.partialFilterExpression,
    );
    if (legacyIndex) {
      await products.dropIndex(legacyIndex.name!);
    }
    const activeUniqueIndex = indexes.find(
      (index) =>
        index.name === "code_1_name_1_location_1" &&
        index.unique === true &&
        !!index.partialFilterExpression,
    );
    if (!activeUniqueIndex) {
      await products.createIndex(
        { code: 1, name: 1, location: 1 },
        {
          name: "code_1_name_1_location_1",
          unique: true,
          collation: { locale: "en", strength: 2 },
          partialFilterExpression: { isActive: true },
        },
      );
    }
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}
