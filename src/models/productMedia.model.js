import { pool } from '../db/pool.js';

const MEDIA_COLUMNS = `
  id,
  product_id,
  storage_key_or_url,
  alt_text,
  sort_order,
  is_primary,
  created_at
`;

function createMediaError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

async function assertProductExists(client, productId, { requireActive = false } = {}) {
  const { rows } = await client.query(
    `SELECT id, status
     FROM products
     WHERE id = $1
     LIMIT 1`,
    [productId]
  );

  const product = rows[0];
  if (!product) {
    throw createMediaError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }

  if (requireActive && product.status !== 'active') {
    throw createMediaError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }

  return product;
}

export async function listMediaForProduct(productId, { includeInactiveProduct = false } = {}) {
  const client = await pool.connect();
  try {
    await assertProductExists(client, productId, {
      requireActive: !includeInactiveProduct,
    });

    const { rows } = await client.query(
      `SELECT ${MEDIA_COLUMNS}
       FROM product_media
       WHERE product_id = $1
       ORDER BY is_primary DESC, sort_order ASC, id ASC`,
      [productId]
    );

    return rows;
  } finally {
    client.release();
  }
}

export async function getMediaByIdForProduct(
  productId,
  mediaId,
  { includeInactiveProduct = false } = {}
) {
  const client = await pool.connect();
  try {
    await assertProductExists(client, productId, {
      requireActive: !includeInactiveProduct,
    });

    const { rows } = await client.query(
      `SELECT ${MEDIA_COLUMNS}
       FROM product_media
       WHERE id = $1 AND product_id = $2
       LIMIT 1`,
      [mediaId, productId]
    );

    return rows[0] || null;
  } finally {
    client.release();
  }
}

export async function addMediaToProduct(
  productId,
  { storageKeyOrUrl, altText = '', sortOrder = 0, isPrimary = false }
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await assertProductExists(client, productId, { requireActive: false });

    const countRes = await client.query(
      `SELECT COUNT(*)::int AS total
       FROM product_media
       WHERE product_id = $1`,
      [productId]
    );

    const hasExistingMedia = (countRes.rows[0]?.total || 0) > 0;
    const effectivePrimary = Boolean(isPrimary) || !hasExistingMedia;

    if (effectivePrimary) {
      await client.query(
        `UPDATE product_media
         SET is_primary = false
         WHERE product_id = $1 AND is_primary = true`,
        [productId]
      );
    }

    const { rows } = await client.query(
      `INSERT INTO product_media (
         product_id,
         storage_key_or_url,
         alt_text,
         sort_order,
         is_primary
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${MEDIA_COLUMNS}`,
      [
        productId,
        storageKeyOrUrl.trim(),
        altText.trim(),
        sortOrder,
        effectivePrimary,
      ]
    );

    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateMediaForProduct(productId, mediaId, patch) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await assertProductExists(client, productId, { requireActive: false });

    const existingRes = await client.query(
      `SELECT ${MEDIA_COLUMNS}
       FROM product_media
       WHERE id = $1 AND product_id = $2
       FOR UPDATE`,
      [mediaId, productId]
    );

    const existing = existingRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const nextPrimary =
      patch.isPrimary !== undefined ? Boolean(patch.isPrimary) : existing.is_primary;

    if (nextPrimary) {
      await client.query(
        `UPDATE product_media
         SET is_primary = false
         WHERE product_id = $1 AND id <> $2 AND is_primary = true`,
        [productId, mediaId]
      );
    }

    const { rows } = await client.query(
      `UPDATE product_media
       SET storage_key_or_url = $3,
           alt_text = $4,
           sort_order = $5,
           is_primary = $6
       WHERE id = $1 AND product_id = $2
       RETURNING ${MEDIA_COLUMNS}`,
      [
        mediaId,
        productId,
        patch.storageKeyOrUrl !== undefined
          ? patch.storageKeyOrUrl.trim()
          : existing.storage_key_or_url,
        patch.altText !== undefined ? patch.altText.trim() : existing.alt_text,
        patch.sortOrder !== undefined ? patch.sortOrder : existing.sort_order,
        nextPrimary,
      ]
    );

    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteMediaForProduct(productId, mediaId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await assertProductExists(client, productId, { requireActive: false });

    const delRes = await client.query(
      `DELETE FROM product_media
       WHERE id = $1 AND product_id = $2
       RETURNING ${MEDIA_COLUMNS}`,
      [mediaId, productId]
    );

    const deleted = delRes.rows[0];
    if (!deleted) {
      await client.query('ROLLBACK');
      return null;
    }

    if (deleted.is_primary) {
      await client.query(
        `WITH next_media AS (
           SELECT id
           FROM product_media
           WHERE product_id = $1
           ORDER BY sort_order ASC, id ASC
           LIMIT 1
         )
         UPDATE product_media
         SET is_primary = true
         WHERE id IN (SELECT id FROM next_media)`,
        [productId]
      );
    }

    await client.query('COMMIT');
    return deleted;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}