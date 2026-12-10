import {pool} from '../db/pool.js';

async function findOrCreateActiveCart(client, userId) {
  const existing = await client.query(
    `SELECT id, user_id, status, created_at, updated_at
     FROM carts
     WHERE user_id = $1 AND status = 'active'
     ORDER BY id DESC
     LIMIT 1`,
    [userId]
  );

  if (existing.rows[0]) {
    return existing.rows[0];
  }

  const created = await client.query(
    `INSERT INTO carts (user_id, status)
     VALUES ($1, 'active')
     RETURNING id, user_id, status, created_at, updated_at`,
    [userId]
  );

  return created.rows[0];
}

async function buildCartResponse(client, cart) {
  const { rows: items } = await client.query(
    `SELECT
       ci.id,
       ci.product_id,
       ci.quantity,
       ci.created_at,
       ci.updated_at,
       p.sku,
       p.slug,
       p.title,
       p.era,
       p.condition_grade,
       p.unit_price_minor,
       p.currency_code,
       p.status AS product_status,
       (ci.quantity * p.unit_price_minor)::bigint AS line_total_minor
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC, ci.id ASC`,
    [cart.id]
  );

  const subtotalMinor = items.reduce(
    (sum, item) => sum + Number(item.line_total_minor || 0),
    0
  );
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: cart.id,
    user_id: cart.user_id,
    status: cart.status,
    created_at: cart.created_at,
    updated_at: cart.updated_at,
    items,
    summary: {
      total_items: totalItems,
      subtotal_minor: subtotalMinor,
      currency_code: items[0]?.currency_code || 'BDT',
    },
  };
}

export async function getActiveCartForUser(userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cart = await findOrCreateActiveCart(client, userId);
    const fullCart = await buildCartResponse(client, cart);
    await client.query('COMMIT');
    return fullCart;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function addItemToUserCart(userId, productId, quantityToAdd = 1) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verify product exists and is active
    const productRes = await client.query(
      `SELECT id, status
       FROM products
       WHERE id = $1`,
      [productId]
    );
    const product = productRes.rows[0];
    if (!product || product.status !== 'active') {
      const err = new Error('Product is not available');
      err.status = 404;
      err.code = 'PRODUCT_UNAVAILABLE';
      throw err;
    }

    const cart = await findOrCreateActiveCart(client, userId);

    // Check if product is already in this cart
    const existingItemRes = await client.query(
      `SELECT id, quantity
       FROM cart_items
       WHERE cart_id = $1 AND product_id = $2`,
      [cart.id, productId]
    );

    if (existingItemRes.rows[0]) {
      await client.query(
        `UPDATE cart_items
         SET quantity = quantity + $2,
             updated_at = NOW()
         WHERE id = $1`,
        [existingItemRes.rows[0].id, quantityToAdd]
      );
    } else {
      await client.query(
        `INSERT INTO cart_items (cart_id, product_id, quantity)
         VALUES ($1, $2, $3)`,
        [cart.id, productId, quantityToAdd]
      );
    }

    await client.query(`UPDATE carts SET updated_at = NOW() WHERE id = $1`, [cart.id]);

    const fullCart = await buildCartResponse(client, cart);
    await client.query('COMMIT');
    return fullCart;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCartItemQuantityForUser(userId, productId, quantity) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cart = await findOrCreateActiveCart(client, userId);

    if (quantity === 0) {
      const delRes = await client.query(
        `DELETE FROM cart_items
         WHERE cart_id = $1 AND product_id = $2
         RETURNING id`,
        [cart.id, productId]
      );
      if (!delRes.rows[0]) {
        const err = new Error('Cart item not found');
        err.status = 404;
        err.code = 'CART_ITEM_NOT_FOUND';
        throw err;
      }
    } else {
      const updRes = await client.query(
        `UPDATE cart_items
         SET quantity = $3,
             updated_at = NOW()
         WHERE cart_id = $1 AND product_id = $2
         RETURNING id`,
        [cart.id, productId, quantity]
      );
      if (!updRes.rows[0]) {
        const err = new Error('Cart item not found');
        err.status = 404;
        err.code = 'CART_ITEM_NOT_FOUND';
        throw err;
      }
    }

    await client.query(`UPDATE carts SET updated_at = NOW() WHERE id = $1`, [cart.id]);

    const fullCart = await buildCartResponse(client, cart);
    await client.query('COMMIT');
    return fullCart;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function removeItemFromUserCart(userId, productId) {
  return updateCartItemQuantityForUser(userId, productId, 0);
}