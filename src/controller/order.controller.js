import {
  checkoutUserCart,
  listOrdersForUser,
  getOrderByIdForUser,
} from '../models/order.model.js';
import {
  cancelOrderForUser,
  updateOrderStatusById
} from '../models/order.model.js';


function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function parsePositiveId(rawId, label = 'ID') {
  if (!/^\d+$/.test(String(rawId ?? ''))) {
    throw createHttpError(400, 'INVALID_ID', `${label} must be a positive integer`);
  }
  const num = Number(rawId);
  if (num <= 0) {
    throw createHttpError(400, 'INVALID_ID', `${label} must be a positive integer`);
  }
  return num;
}

export async function postCheckout(req, res, next) {
  try {
    const rawAddressId = req.body?.address_id ?? req.body?.addressId;
    const addressId =
      rawAddressId !== undefined && rawAddressId !== null
        ? parsePositiveId(rawAddressId, 'address_id')
        : null;

    const order = await checkoutUserCart(req.user.id, { addressId });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
}

export async function getOrders(req, res, next) {
  try {
    const orders = await listOrdersForUser(req.user.id);
    res.status(200).json({ orders });
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req, res, next) {
  try {
    const orderId = parsePositiveId(req.params.orderId, 'order_id');
    const isAdmin = String(req.user.role || '').toLowerCase() === 'admin';

    const order = await getOrderByIdForUser(orderId, req.user.id, { isAdmin });
    if (!order) {
      throw createHttpError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
}

export async function postCancelOrder(req, res, next) {
  try {
    const orderId = parsePositiveId(req.params.orderId, 'order_id');
    const isAdmin = String(req.user.role || '').toLowerCase() === 'admin';

    const order = await cancelOrderForUser(orderId, req.user.id, { isAdmin });
    if (!order) {
      throw createHttpError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
}

export async function patchOrderStatus(req, res, next) {
  try {
    const orderId = parsePositiveId(req.params.orderId, 'order_id');
    const rawStatus = req.body?.status;

    if (typeof rawStatus !== 'string' || !rawStatus.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'status is required');
    }

    const order = await updateOrderStatusById(orderId, rawStatus.trim());
    if (!order) {
      throw createHttpError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
}