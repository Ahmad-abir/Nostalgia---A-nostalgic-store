import {pool} from '../db/pool.js';

const PRODUCT_COLUMNS = `
  id,
  era,
  origin,
  sku,
  slug,
  title,
  category,
  condition_grade,
  story_note,
  unit_price_minor,
  currency_code,
  stock_quantity,
  status,
  created_at,
  updated_at
`;

export async function listProducts({
  era,
  category,
  conditionGrade,
  search,
  includeAllStatuses = false,
} = {}) {
  const conditions = [];
  const params = [];

  if (!includeAllStatuses) {
    params.push('active');
    conditions.push(`status = $${params.length}`);
  }

  if (era) {
    params.push(era.trim());
    conditions.push(`era = $${params.length}`);
  }

  if (category) {
    params.push(category.trim());
    conditions.push(`category = $${params.length}`);
  }

  if (conditionGrade) {
    params.push(conditionGrade.trim());
    conditions.push(`condition_grade = $${params.length}`);
  }

  if (search) {
    params.push(`%${search.trim()}%`);
    const idx = `$${params.length}`;
    conditions.push(
      `(title ILIKE ${idx} OR COALESCE(story_note, '') ILIKE ${idx} OR sku ILIKE ${idx} OR slug ILIKE ${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await pool.query(
    `SELECT ${PRODUCT_COLUMNS}
     FROM products
     ${whereClause}
     ORDER BY created_at DESC, id DESC`,
    params
  );

  return rows;
}

export async function getProductByIdentifier(identifier, { includeAllStatuses = false } = {}) {
  const isNumericId = /^\d+$/.test(String(identifier ?? ''));
  const params = [isNumericId ? Number(identifier) : String(identifier).trim()];
  let whereClause = isNumericId ? 'id = $1' : 'slug = $1';

  if (!includeAllStatuses) {
    params.push('active');
    whereClause = `(${whereClause}) AND status = $2`;
  }

  const { rows } = await pool.query(
    `SELECT ${PRODUCT_COLUMNS}
     FROM products
     WHERE ${whereClause}
     LIMIT 1`,
    params
  );

  return rows[0] || null;
}

export async function createProduct(product) {
  const { rows } = await pool.query(
    `INSERT INTO products (
       era,
       origin,
       sku,
       slug,
       title,
       category,
       condition_grade,
       story_note,
       unit_price_minor,
       currency_code,
       status,
       stock_quantity
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,$12)
     RETURNING ${PRODUCT_COLUMNS}`,
    [
      product.era.trim(),
      product.origin.trim(),
      product.sku.trim(),
      product.slug.trim().toLowerCase(),
      product.title.trim(),
      product.category.trim(),
      product.conditionGrade.trim(),
      product.storyNote ? product.storyNote.trim() : null,
      product.unitPriceMinor,
      (product.currencyCode || 'BDT').trim().toUpperCase(),
      (product.status || 'draft').trim(),
      (product.stock_quantity ?? product.stockQuantity ??0)
    ]
  );

  return rows[0];
}

export async function updateProductById(productId, patch) {
  const existingRes = await pool.query(
    `SELECT ${PRODUCT_COLUMNS}
     FROM products
     WHERE id = $1`,
    [productId]
  );

  const existing = existingRes.rows[0];
  if (!existing) {
    return null;
  }

  const { rows } = await pool.query(
    `UPDATE products
     SET era = $2,
         origin = $3,
         sku = $4,
         slug = $5,
         title = $6,
         category = $7,
         condition_grade = $8,
         story_note = $9,
         unit_price_minor = $10,
         currency_code = $11,
         status = $12,
         updated_at = NOW(),
         stock_quantity = $13
     WHERE id = $1
     RETURNING ${PRODUCT_COLUMNS}`,
    [
      productId,
      patch.era !== undefined ? patch.era.trim() : existing.era,
      patch.origin !== undefined ? patch.origin.trim() : existing.origin,
      patch.sku !== undefined ? patch.sku.trim() : existing.sku,
      patch.slug !== undefined ? patch.slug.trim().toLowerCase() : existing.slug,
      patch.title !== undefined ? patch.title.trim() : existing.title,
      patch.category !== undefined ? patch.category.trim() : existing.category,
      patch.conditionGrade !== undefined ? patch.conditionGrade.trim() : existing.condition_grade,
      patch.storyNote !== undefined
        ? (patch.storyNote ? patch.storyNote.trim() : null)
        : existing.story_note,
      patch.unitPriceMinor !== undefined ? patch.unitPriceMinor : existing.unit_price_minor,
      patch.currencyCode !== undefined
        ? patch.currencyCode.trim().toUpperCase()
        : existing.currency_code,
      patch.status !== undefined ? patch.status.trim() : existing.status,
      patch.stock_quantity !== undefined ? patch.stock_quantity : existing.stock_quantity,
    ]
  );

  return rows[0];
}