import {
  getActiveCartForUser,
  addItemToUserCart,
  updateCartItemQuantityForUser,
  removeItemFromUserCart,
} from '../models/cart.model.js';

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

function parseNonNegativeInt(val, fieldName = 'quantity') {
  if (typeof val === 'number') {
    if (!Number.isInteger(val) || val < 0) {
      throw createHttpError(400, 'VALIDATION_ERROR', `${fieldName} must be a non-negative integer`);
    }
    return val;
  }

  if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
    return Number(val.trim());
  }

  throw createHttpError(400, 'VALIDATION_ERROR', `${fieldName} must be a non-negative integer`);
}

export async function getCart(req, res, next) {
  try {
    const cart = await getActiveCartForUser(req.user.id);
    res.status(200).json({ cart });
  } catch (err) {
    next(err);
  }
}

export async function postCartItem(req, res, next) {
  try {
    const rawProductId = req.body?.product_id ?? req.body?.productId;
    const productId = parsePositiveId(rawProductId, 'product_id');

    const rawQuantity = req.body?.quantity ?? 1;
    const quantity = parseNonNegativeInt(rawQuantity, 'quantity');
    if (quantity === 0) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'quantity must be at least 1 when adding an item');
    }

    const cart = await addItemToUserCart(req.user.id, productId, quantity);
    res.status(201).json({ cart });
  } catch (err) {
    next(err);
  }
}

export async function patchCartItem(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');

    const rawQuantity = req.body?.quantity;
    if (rawQuantity === undefined) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'quantity is required');
    }

    const quantity = parseNonNegativeInt(rawQuantity, 'quantity');
    const cart = await updateCartItemQuantityForUser(req.user.id, productId, quantity);
    res.status(200).json({ cart });
  } catch (err) {
    next(err);
  }
}

export async function deleteCartItem(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');
    const cart = await removeItemFromUserCart(req.user.id, productId);
    res.status(200).json({ cart });
  } catch (err) {
    next(err);
  }
}