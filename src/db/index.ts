import type { SQLiteDatabase } from 'expo-sqlite';

export type Item = {
  id: number;
  description: string | null;
  price_cents: number;
  quantity: number;
  /** 1 when sold by weight (por kg): `price_cents` is what was paid and `quantity` is 1. */
  by_weight: number;
};

export type Purchase = {
  id: number;
  /** When the purchase happened; editable, and what the history sorts and filters by. */
  purchased_at: number;
  place: string | null;
  /** Optional name given to the purchase, e.g. "Rancho do mês". */
  name: string | null;
  finished_at: number | null;
};

export type PurchaseSummary = {
  id: number;
  purchased_at: number;
  place: string | null;
  name: string | null;
  total_cents: number;
  item_count: number;
  /** The items' descriptions, joined by `DESCRIPTION_SEPARATOR`; null when none has one. */
  descriptions: string | null;
};

/** Joins the descriptions of `PurchaseSummary`: a control character no description contains. */
export const DESCRIPTION_SEPARATOR = '\u001f';

/** A saved name to pick from: a place (Locais screen) or a product (Produtos screen). */
export type Place = {
  id: number;
  name: string;
};

export type Product = Place;

export const DATABASE_NAME = 'precosoma.db';

const DATABASE_VERSION = 7;

/** Schema versioning via PRAGMA user_version. Add `if (version < N)` blocks for future migrations. */
export async function migrate(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= DATABASE_VERSION) return;

  if (version < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = 'wal';
      CREATE TABLE purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at INTEGER NOT NULL,
        finished_at INTEGER
      );
      CREATE TABLE items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        purchase_id INTEGER NOT NULL,
        description TEXT,
        price_cents INTEGER NOT NULL,
        quantity INTEGER NOT NULL
      );
      CREATE INDEX items_purchase_id ON items (purchase_id);
    `);
  }

  if (version < 2) {
    await db.execAsync(`
      ALTER TABLE purchases ADD COLUMN purchased_at INTEGER;
      ALTER TABLE purchases ADD COLUMN place TEXT;
      UPDATE purchases SET purchased_at = COALESCE(finished_at, created_at);
    `);
  }

  if (version < 3) {
    // Starts the list with the places already typed in purchases.
    await db.execAsync(`
      CREATE TABLE places (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE
      );
      INSERT OR IGNORE INTO places (name)
        SELECT DISTINCT TRIM(place) FROM purchases WHERE TRIM(COALESCE(place, '')) <> '';
    `);
  }

  if (version < 4) {
    // Starts the list with the descriptions already typed in items.
    await db.execAsync(`
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE
      );
      INSERT OR IGNORE INTO products (name)
        SELECT DISTINCT TRIM(description) FROM items WHERE TRIM(COALESCE(description, '')) <> '';
    `);
  }

  if (version < 5) {
    await db.execAsync(`
      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
  }

  if (version < 6) {
    await db.execAsync('ALTER TABLE purchases ADD COLUMN name TEXT');
  }

  if (version < 7) {
    await db.execAsync('ALTER TABLE items ADD COLUMN by_weight INTEGER NOT NULL DEFAULT 0');
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

/** The purchase in progress (not finished yet), if any. */
export async function getCurrentPurchaseId(db: SQLiteDatabase): Promise<number | null> {
  const row = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM purchases WHERE finished_at IS NULL ORDER BY id DESC LIMIT 1',
  );
  return row?.id ?? null;
}

/** The purchase in progress, with its date and place. */
export function getCurrentPurchase(db: SQLiteDatabase): Promise<Purchase | null> {
  return db.getFirstAsync<Purchase>(
    'SELECT id, purchased_at, place, name, finished_at FROM purchases WHERE finished_at IS NULL ORDER BY id DESC LIMIT 1',
  );
}

async function insertPurchase(db: SQLiteDatabase): Promise<number> {
  const now = Date.now();
  const res = await db.runAsync(
    'INSERT INTO purchases (created_at, purchased_at) VALUES (?, ?)',
    now,
    now,
  );
  return res.lastInsertRowId;
}

/** Id of the purchase in progress, starting one if there is none. */
export async function ensureCurrentPurchaseId(db: SQLiteDatabase): Promise<number> {
  let id = 0;
  await db.withTransactionAsync(async () => {
    id = (await getCurrentPurchaseId(db)) ?? (await insertPurchase(db));
  });
  return id;
}

export async function updatePurchase(
  db: SQLiteDatabase,
  purchaseId: number,
  changes: { purchasedAt?: number; place?: string | null; name?: string | null },
) {
  if (changes.purchasedAt !== undefined) {
    await db.runAsync(
      'UPDATE purchases SET purchased_at = ? WHERE id = ?',
      changes.purchasedAt,
      purchaseId,
    );
  }
  if (changes.place !== undefined) {
    await db.runAsync('UPDATE purchases SET place = ? WHERE id = ?', changes.place, purchaseId);
  }
  if (changes.name !== undefined) {
    await db.runAsync('UPDATE purchases SET name = ? WHERE id = ?', changes.name, purchaseId);
  }
}

/**
 * Saves the edited state of a finished purchase in one go: its date/place/name (when given) and its
 * items. `items` is the full list wanted: stored items missing from it are deleted, those with an
 * id are updated, and those with a negative id (not stored yet) are inserted. A new place and new
 * item descriptions also join the saved places and products.
 */
export async function savePurchase(
  db: SQLiteDatabase,
  purchaseId: number,
  changes: { purchasedAt?: number; place?: string | null; name?: string | null; items: Item[] },
) {
  await db.withTransactionAsync(async () => {
    await updatePurchase(db, purchaseId, changes);
    if (changes.place) await addPlace(db, changes.place);

    const stored = await db.getAllAsync<{ id: number }>(
      'SELECT id FROM items WHERE purchase_id = ?',
      purchaseId,
    );
    const kept = new Set(changes.items.filter((i) => i.id > 0).map((i) => i.id));
    for (const { id } of stored) {
      if (!kept.has(id)) await db.runAsync('DELETE FROM items WHERE id = ?', id);
    }
    for (const item of changes.items.filter((i) => i.id > 0)) {
      await updateItem(db, item.id, {
        description: item.description,
        priceCents: item.price_cents,
        quantity: item.quantity,
        byWeight: item.by_weight === 1,
      });
    }
    // The list is newest first, so insert from the end to keep that order by id.
    for (const item of changes.items.filter((i) => i.id < 0).reverse()) {
      await db.runAsync(
        'INSERT INTO items (purchase_id, description, price_cents, quantity, by_weight) VALUES (?, ?, ?, ?, ?)',
        purchaseId,
        item.description,
        item.price_cents,
        item.quantity,
        item.by_weight,
      );
    }
    await addProductsOf(db, purchaseId);
  });
}

export function listItems(db: SQLiteDatabase, purchaseId: number): Promise<Item[]> {
  return db.getAllAsync<Item>(
    'SELECT id, description, price_cents, quantity, by_weight FROM items WHERE purchase_id = ? ORDER BY id DESC',
    purchaseId,
  );
}

/** An item as typed in the forms. `byWeight` (por kg) means the price is what was paid, quantity 1. */
export type NewItemFields = {
  description: string | null;
  priceCents: number;
  quantity: number;
  byWeight?: boolean;
};

/**
 * Adds an item to the given purchase, or to the one in progress (starting one if needed)
 * when `targetPurchaseId` is omitted.
 */
export async function addItem(
  db: SQLiteDatabase,
  item: NewItemFields,
  targetPurchaseId?: number,
) {
  await db.withTransactionAsync(async () => {
    const purchaseId =
      targetPurchaseId ?? (await getCurrentPurchaseId(db)) ?? (await insertPurchase(db));
    await db.runAsync(
      'INSERT INTO items (purchase_id, description, price_cents, quantity, by_weight) VALUES (?, ?, ?, ?, ?)',
      purchaseId,
      item.description,
      item.priceCents,
      item.byWeight ? 1 : item.quantity,
      item.byWeight ? 1 : 0,
    );
  });
}

export async function updateItem(
  db: SQLiteDatabase,
  itemId: number,
  item: NewItemFields,
) {
  await db.runAsync(
    'UPDATE items SET description = ?, price_cents = ?, quantity = ?, by_weight = ? WHERE id = ?',
    item.description,
    item.priceCents,
    item.byWeight ? 1 : item.quantity,
    item.byWeight ? 1 : 0,
    itemId,
  );
}

export async function deleteItem(db: SQLiteDatabase, itemId: number) {
  await db.runAsync('DELETE FROM items WHERE id = ?', itemId);
}

/** Removes every item of the purchase, keeping the purchase itself. */
export async function clearItems(db: SQLiteDatabase, purchaseId: number) {
  await db.runAsync('DELETE FROM items WHERE purchase_id = ?', purchaseId);
}

/**
 * Copies a purchase (items newest first, as listed) to the one in progress, starting one if
 * needed. 'replace' empties it first and takes the name and place; 'append' adds the items to the
 * ones already there and only fills a name or place still empty.
 */
export async function copyToCurrentPurchase(
  db: SQLiteDatabase,
  source: { name: string | null; place: string | null; items: Omit<Item, 'id'>[] },
  mode: 'replace' | 'append',
) {
  await db.withTransactionAsync(async () => {
    const current = await getCurrentPurchase(db);
    const purchaseId = current?.id ?? (await insertPurchase(db));
    if (mode === 'replace') {
      await clearItems(db, purchaseId);
      await updatePurchase(db, purchaseId, { name: source.name, place: source.place });
    } else {
      await updatePurchase(db, purchaseId, {
        name: current?.name ?? source.name,
        place: current?.place ?? source.place,
      });
    }
    // Inserted from the end, so the copy keeps the original order by id.
    for (const item of [...source.items].reverse()) {
      await db.runAsync(
        'INSERT INTO items (purchase_id, description, price_cents, quantity, by_weight) VALUES (?, ?, ?, ?, ?)',
        purchaseId,
        item.description,
        item.price_cents,
        item.quantity,
        item.by_weight,
      );
    }
  });
}

/** Also adds the purchase's place and item descriptions to the saved places and products. */
export async function finishPurchase(db: SQLiteDatabase, purchaseId: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE purchases SET finished_at = ? WHERE id = ?', Date.now(), purchaseId);
    const purchase = await getPurchase(db, purchaseId);
    if (purchase?.place) await addPlace(db, purchase.place);
    await addProductsOf(db, purchaseId);
  });
}

/**
 * Adds a purchase already finished (items in the order they were added), e.g. an imported one; the
 * one in progress is left alone. Its place and item descriptions join the saved ones, as when
 * finishing.
 */
export async function addFinishedPurchase(
  db: SQLiteDatabase,
  purchase: {
    name: string | null;
    place: string | null;
    purchasedAt: number;
    items: NewItemFields[];
  },
) {
  await db.withTransactionAsync(async () => {
    const purchaseId = await insertPurchase(db);
    await updatePurchase(db, purchaseId, purchase);
    for (const item of purchase.items) {
      await db.runAsync(
        'INSERT INTO items (purchase_id, description, price_cents, quantity, by_weight) VALUES (?, ?, ?, ?, ?)',
        purchaseId,
        item.description,
        item.priceCents,
        item.byWeight ? 1 : item.quantity,
        item.byWeight ? 1 : 0,
      );
    }
    await db.runAsync('UPDATE purchases SET finished_at = ? WHERE id = ?', Date.now(), purchaseId);
    if (purchase.place) await addPlace(db, purchase.place);
    await addProductsOf(db, purchaseId);
  });
}

export function listFinishedPurchases(db: SQLiteDatabase): Promise<PurchaseSummary[]> {
  return db.getAllAsync<PurchaseSummary>(`
    SELECT p.id AS id,
           p.purchased_at AS purchased_at,
           p.place AS place,
           p.name AS name,
           COALESCE(SUM(i.price_cents * i.quantity), 0) AS total_cents,
           COUNT(i.id) AS item_count,
           GROUP_CONCAT(i.description, char(31)) AS descriptions
    FROM purchases p
    LEFT JOIN items i ON i.purchase_id = p.id
    WHERE p.finished_at IS NOT NULL
    GROUP BY p.id
    ORDER BY p.purchased_at DESC, p.id DESC
  `);
}

/** An item of a finished purchase, with when, where and in which purchase it was bought. */
export type PurchasedItem = {
  purchase_id: number;
  purchased_at: number;
  place: string | null;
  /** Name of the purchase, when it has one. */
  purchase_name: string | null;
  description: string | null;
  /** Price of one unit. */
  price_cents: number;
  quantity: number;
};

/** Every item of the finished purchases, oldest first: what the statistics and prices read. */
export function listPurchasedItems(db: SQLiteDatabase): Promise<PurchasedItem[]> {
  return db.getAllAsync<PurchasedItem>(`
    SELECT i.purchase_id AS purchase_id,
           p.purchased_at AS purchased_at,
           p.place AS place,
           p.name AS purchase_name,
           i.description AS description,
           i.price_cents AS price_cents,
           i.quantity AS quantity
    FROM items i
    JOIN purchases p ON p.id = i.purchase_id
    WHERE p.finished_at IS NOT NULL
    ORDER BY p.purchased_at, i.id
  `);
}

export function getPurchase(db: SQLiteDatabase, purchaseId: number) {
  return db.getFirstAsync<Purchase>(
    'SELECT id, purchased_at, place, name, finished_at FROM purchases WHERE id = ?',
    purchaseId,
  );
}

export async function deletePurchase(db: SQLiteDatabase, purchaseId: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM items WHERE purchase_id = ?', purchaseId);
    await db.runAsync('DELETE FROM purchases WHERE id = ?', purchaseId);
  });
}

export async function deletePurchases(db: SQLiteDatabase, purchaseIds: number[]) {
  if (purchaseIds.length === 0) return;
  const marks = purchaseIds.map(() => '?').join(', ');
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM items WHERE purchase_id IN (${marks})`, purchaseIds);
    await db.runAsync(`DELETE FROM purchases WHERE id IN (${marks})`, purchaseIds);
  });
}

export function totalCents(items: Item[]): number {
  return items.reduce((sum, i) => sum + i.price_cents * i.quantity, 0);
}

/** Saved places, in alphabetical order, to pick from in the place fields. */
export function listPlaces(db: SQLiteDatabase): Promise<Place[]> {
  return db.getAllAsync<Place>('SELECT id, name FROM places ORDER BY name COLLATE NOCASE');
}

/** Saves a place. False when one with the same name (ignoring case) already exists. */
export async function addPlace(db: SQLiteDatabase, name: string): Promise<boolean> {
  const res = await db.runAsync('INSERT OR IGNORE INTO places (name) VALUES (?)', name);
  return res.changes > 0;
}

/**
 * Renames a saved place, and the purchases made there with it. False when another place already
 * has the new name (ignoring case).
 */
export async function renamePlace(db: SQLiteDatabase, place: Place, name: string): Promise<boolean> {
  let renamed = false;
  await db.withTransactionAsync(async () => {
    if (await nameTaken(db, 'places', place.id, name)) return;
    await db.runAsync('UPDATE places SET name = ? WHERE id = ?', name, place.id);
    await db.runAsync(
      'UPDATE purchases SET place = ? WHERE place = ? COLLATE NOCASE',
      name,
      place.name,
    );
    renamed = true;
  });
  return renamed;
}

/** How many purchases (finished or not) are at any of the places, ignoring case. */
export async function countPurchasesAtPlaces(db: SQLiteDatabase, places: Place[]): Promise<number> {
  if (places.length === 0) return 0;
  const marks = places.map(() => '?').join(', ');
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM purchases WHERE place COLLATE NOCASE IN (${marks})`,
    places.map((p) => p.name),
  );
  return row?.count ?? 0;
}

/**
 * Removes places from the list and from every purchase made there, which is left with no place.
 */
export async function deletePlaces(db: SQLiteDatabase, places: Place[]) {
  if (places.length === 0) return;
  const marks = places.map(() => '?').join(', ');
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE purchases SET place = NULL WHERE place COLLATE NOCASE IN (${marks})`,
      places.map((p) => p.name),
    );
    await db.runAsync(
      `DELETE FROM places WHERE id IN (${marks})`,
      places.map((p) => p.id),
    );
  });
}

export function listProducts(db: SQLiteDatabase): Promise<Product[]> {
  return db.getAllAsync<Product>('SELECT id, name FROM products ORDER BY name COLLATE NOCASE');
}

/** Saves a product. False when one with the same name (ignoring case) already exists. */
export async function addProduct(db: SQLiteDatabase, name: string): Promise<boolean> {
  const res = await db.runAsync('INSERT OR IGNORE INTO products (name) VALUES (?)', name);
  return res.changes > 0;
}

/** Removes products from the list. Items keep their description. */
export async function deleteProducts(db: SQLiteDatabase, products: Product[]) {
  if (products.length === 0) return;
  const marks = products.map(() => '?').join(', ');
  await db.runAsync(
    `DELETE FROM products WHERE id IN (${marks})`,
    products.map((p) => p.id),
  );
}

/**
 * Renames a saved product, and the items described with it. False when another product already
 * has the new name (ignoring case).
 */
export async function renameProduct(
  db: SQLiteDatabase,
  product: Product,
  name: string,
): Promise<boolean> {
  let renamed = false;
  await db.withTransactionAsync(async () => {
    if (await nameTaken(db, 'products', product.id, name)) return;
    await db.runAsync('UPDATE products SET name = ? WHERE id = ?', name, product.id);
    await db.runAsync(
      'UPDATE items SET description = ? WHERE TRIM(description) = ? COLLATE NOCASE',
      name,
      product.name,
    );
    renamed = true;
  });
  return renamed;
}

/** Whether a row other than `id` of the table already has the name, ignoring case. */
async function nameTaken(
  db: SQLiteDatabase,
  table: 'places' | 'products',
  id: number,
  name: string,
): Promise<boolean> {
  const row = await db.getFirstAsync(`SELECT 1 FROM ${table} WHERE name = ? AND id <> ?`, name, id);
  return row !== null;
}

/** Saves the descriptions of the purchase's items that are not products yet. */
async function addProductsOf(db: SQLiteDatabase, purchaseId: number) {
  await db.runAsync(
    `INSERT OR IGNORE INTO products (name)
       SELECT DISTINCT TRIM(description) FROM items
       WHERE purchase_id = ? AND TRIM(COALESCE(description, '')) <> ''`,
    purchaseId,
  );
}

/** How much one purchase may reach, and whether reaching it shows an alert. */
export type SpendingLimit = { cents: number; alert: boolean };

const LIMIT_CENTS_KEY = 'spending_limit_cents';
const LIMIT_ALERT_KEY = 'spending_limit_alert';

export async function getSpendingLimit(db: SQLiteDatabase): Promise<SpendingLimit> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings WHERE key IN (?, ?)',
    LIMIT_CENTS_KEY,
    LIMIT_ALERT_KEY,
  );
  const value = (key: string) => rows.find((r) => r.key === key)?.value;
  return {
    cents: Number(value(LIMIT_CENTS_KEY) ?? 0) || 0,
    alert: value(LIMIT_ALERT_KEY) === '1',
  };
}

export async function setSpendingLimit(db: SQLiteDatabase, limit: SpendingLimit) {
  await db.withTransactionAsync(async () => {
    const upsert = 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)';
    await db.runAsync(upsert, LIMIT_CENTS_KEY, String(limit.cents));
    await db.runAsync(upsert, LIMIT_ALERT_KEY, limit.alert ? '1' : '0');
  });
}
