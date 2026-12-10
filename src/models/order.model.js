import crypto from 'node:crypto';
import { pool } from '../db/pool.js';

const ORDER_COLUMNS = `
  id,
  user_id,
  order_number,
  status,
  currency_code,
  subtotal_minor,
  shipping_minor,
  discount_minor,
  total_minor,
  ship_recipient_name,
  ship_phone,
  ship_line1,
  ship_line2,
  ship_city,
  ship_state_or_region,
  ship_postal_code,
  ship_country_code,
  placed_at,
  updated_at
`;

const ORDER_ITEM_COLUMNS = `
  id,
  order_id,
  product_id,
  product_sku,
  product_title,
  era,
  origin,
  condition_grade,
  unit_price_minor,
  quantity,
  line_total_minor
`;

const ALLOWED_ORDER_STATUSES = new Set([
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
]);

const CANCELLABLE_STATUSES = new Set(['pending_payment', 'paid', 'processing']);

const ALLOWED_STATUS_TRANSITIONS = {
  pending_payment: new Set(['paid', 'cancelled']),
  paid: new Set(['processing', 'cancelled', 'refunded']),
  processing: new Set(['shipped', 'cancelled', 'refunded']),
  shipped: new Set(['delivered', 'refunded']),
  delivered: new Set(['refunded']),
  cancelled: new Set(),
  refunded: new Set(),
};

function createOrderError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `NST-${datePart}-${randomPart}`;
}

async function resolveShippingAddress(client, userId, addressId) {
  if (addressId !== undefined && addressId !== null) {
    const { rows } = await client.query(
      `SELECT
         id,
         recipient_name,
         phone,
         line1,
         line2,
         city,
         state_or_region,
         postal_code,
         country_code
       FROM addresses
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [addressId, userId]
    );

    if (!rows[0]) {
      throw createOrderError(404, 'ADDRESS_NOT_FOUND', 'Shipping address not found');
    }
    return rows[0];
  }

  const { rows } = await client.query(
    `SELECT
       id,
       recipient_name,
       phone,
       line1,
       line2,
       city,
       state_or_region,
       postal_code,
       country_code
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, id DESC
     LIMIT 1`,
    [userId]
  );

  if (!rows[0]) {
    throw createOrderError(
      400,
      'SHIPPING_ADDRESS_REQUIRED',
      'No saved shipping address found; provide address_id or add an address first'
    );
  }

  return rows[0];
}

async function fetchOrderWithItems(client, orderId) {
  const orderRes = await client.query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE id = $1`,
    [orderId]
  );

  const order = orderRes.rows[0];
  if (!order) {
    return null;
  }

  const itemsRes = await client.query(
    `SELECT ${ORDER_ITEM_COLUMNS}
     FROM order_items
     WHERE order_id = $1
     ORDER BY id ASC`,
    [orderId]
  );

  return {
    ...order,
    items: itemsRes.rows,
  };
}

async function restoreOrderStock(client, orderId) {
  const { rows: orderItems } = await client.query(
    `SELECT product_id, quantity
     FROM order_items
     WHERE order_id = $1`,
    [orderId]
  );

  for (const item of orderItems) {
    await client.query(
      `UPDATE products
       SET stock_quantity = stock_quantity + $1,
           updated_at = NOW()
       WHERE id = $2`,
      [item.quantity, item.product_id]
    );
  }
}

export async function checkoutUserCart(
  userId,
  { addressId = null, shippingMinor = 0, discountMinor = 0 } = {}
) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const cartRes = await client.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1 AND status = 'active'
       ORDER BY id DESC
       LIMIT 1`,
      [userId]
    );

    const activeCart = cartRes.rows[0];
    if (!activeCart) {
      throw createOrderError(400, 'EMPTY_CART', 'Your cart is empty');
    }

    const itemsRes = await client.query(
      `SELECT
         ci.id AS cart_item_id,
         ci.product_id,
         ci.quantity,
         p.sku,
         p.title,
         p.era,
         p.origin,
         p.condition_grade,
         p.unit_price_minor,
         p.currency_code,
         p.stock_quantity,
         p.status AS product_status
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = $1
       ORDER BY ci.id ASC`,
      [activeCart.id]
    );

    const cartItems = itemsRes.rows;
    if (cartItems.length === 0) {
      throw createOrderError(400, 'EMPTY_CART', 'Your cart is empty');
    }

    for (const item of cartItems) {
      if (item.product_status !== 'active') {
        throw createOrderError(
          409,
          'PRODUCT_UNAVAILABLE',
          `Product "${item.title}" is no longer available for checkout`
        );
      }
      if (Number(item.quantity) > Number(item.stock_quantity)) {
        throw createOrderError(
          409,
          'INSUFFICIENT_STOCK',
          `Only ${item.stock_quantity} unit(s) of "${item.title}" available for checkout`
        );
      }
    }

    const address = await resolveShippingAddress(client, userId, addressId);

    const subtotalMinor = cartItems.reduce(
      (sum, item) => sum + Number(item.unit_price_minor) * Number(item.quantity),
      0
    );

    const totalMinor = subtotalMinor + Number(shippingMinor) - Number(discountMinor);
    if (totalMinor < 0) {
      throw createOrderError(400, 'INVALID_TOTAL', 'Order total cannot be negative');
    }

    const currencyCode = (cartItems[0].currency_code || 'BDT').trim().toUpperCase();
    const orderNumber = generateOrderNumber();

    const orderInsertRes = await client.query(
      `INSERT INTO orders (
         user_id,
         order_number,
         status,
         currency_code,
         subtotal_minor,
         shipping_minor,
         discount_minor,
         total_minor,
         ship_recipient_name,
         ship_phone,
         ship_line1,
         ship_line2,
         ship_city,
         ship_state_or_region,
         ship_postal_code,
         ship_country_code
       )
       VALUES (
         $1, $2, 'pending_payment', $3, $4, $5, $6, $7,
         $8, $9, $10, $11, $12, $13, $14, $15
       )
       RETURNING id`,
      [
        userId,
        orderNumber,
        currencyCode,
        subtotalMinor,
        shippingMinor,
        discountMinor,
        totalMinor,
        address.recipient_name,
        address.phone,
        address.line1,
        address.line2,
        address.city,
        address.state_or_region,
        address.postal_code,
        address.country_code,
      ]
    );

    const createdOrderId = orderInsertRes.rows[0].id;

    for (const item of cartItems) {
      const stockRes = await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity - $1,
             updated_at = NOW()
         WHERE id = $2
           AND status = 'active'
           AND stock_quantity >= $1
         RETURNING id`,
        [item.quantity, item.product_id]
      );

      if (!stockRes.rows[0]) {
        throw createOrderError(
          409,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for "${item.title}"`
        );
      }

      const lineTotalMinor = Number(item.unit_price_minor) * Number(item.quantity);
      await client.query(
        `INSERT INTO order_items (
           order_id,
           product_id,
           product_sku,
           product_title,
           era,
           origin,
           condition_grade,
           unit_price_minor,
           quantity,
           line_total_minor
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          createdOrderId,
          item.product_id,
          item.sku,
          item.title,
          item.era,
          item.origin,
          item.condition_grade,
          item.unit_price_minor,
          item.quantity,
          lineTotalMinor,
        ]
      );
    }

    await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [activeCart.id]);
    await client.query(
      `UPDATE carts
       SET status = 'converted',
           updated_at = NOW()
       WHERE id = $1`,
      [activeCart.id]
    );

    const fullOrder = await fetchOrderWithItems(client, createdOrderId);
    await client.query('COMMIT');
    return fullOrder;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listOrdersForUser(userId) {
  const { rows } = await pool.query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE user_id = $1
     ORDER BY placed_at DESC, id DESC`,
    [userId]
  );

  return rows;
}

export async function getOrderByIdForUser(orderId, userId, { isAdmin = false } = {}) {
  const order = await fetchOrderWithItems(pool, orderId);
  if (!order) {
    return null;
  }

  if (!isAdmin && String(order.user_id) !== String(userId)) {
    return null;
  }

  return order;
}

export async function cancelOrderForUser(orderId, userId, { isAdmin = false } = {}) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      `SELECT id, user_id, status
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId]
    );

    const existing = orderRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    if (!isAdmin && String(existing.user_id) !== String(userId)) {
      await client.query('ROLLBACK');
      return null;
    }

    if (existing.status === 'cancelled') {
      throw createOrderError(409, 'ORDER_ALREADY_CANCELLED', 'Order is already cancelled');
    }

    if (!CANCELLABLE_STATUSES.has(existing.status)) {
      throw createOrderError(
        409,
        'ORDER_NOT_CANCELLABLE',
        `Orders in "${existing.status}" status cannot be cancelled`
      );
    }

    await restoreOrderStock(client, orderId);

    await client.query(
      `UPDATE orders
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1`,
      [orderId]
    );

    const updatedOrder = await fetchOrderWithItems(client, orderId);
    await client.query('COMMIT');
    return updatedOrder;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateOrderStatusById(orderId, nextStatus) {
  if (!ALLOWED_ORDER_STATUSES.has(nextStatus)) {
    throw createOrderError(400, 'INVALID_ORDER_STATUS', `Unsupported order status "${nextStatus}"`);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      `SELECT id, status
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId]
    );

    const existing = orderRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    if (existing.status === nextStatus) {
      const sameOrder = await fetchOrderWithItems(client, orderId);
      await client.query('COMMIT');
      return sameOrder;
    }

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[existing.status] || new Set();
    if (!allowedNext.has(nextStatus)) {
      throw createOrderError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot transition order from "${existing.status}" to "${nextStatus}"`
      );
    }

    if (nextStatus === 'cancelled' || nextStatus === 'refunded') {
      await restoreOrderStock(client, orderId);
    }

    await client.query(
      `UPDATE orders
       SET status = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [orderId, nextStatus]
    );

    const updatedOrder = await fetchOrderWithItems(client, orderId);
    await client.query('COMMIT');
    return updatedOrder;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}