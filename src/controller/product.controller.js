import {
  listProducts,
  getProductByIdentifier,
  createProduct,
  updateProductById,
} from '../models/product.model.js';

const ALLOWED_CONDITIONS = new Set(['new_reissue', 'mint', 'good', 'fair']);
const ALLOWED_STATUSES = new Set(['draft', 'active', 'archived']);

function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function parseProductId(rawId) {
  if (!/^\d+$/.test(String(rawId ?? ''))) {
    throw createHttpError(400, 'INVALID_PRODUCT_ID', 'Product ID must be a positive integer');
  }
  return Number(rawId);
}

function parsePriceMinor(val, fieldName = 'unit_price_minor') {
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

function validateCreateProduct(body = {}) {
  const era = body.era;
  const origin = body.origin;
  const sku = body.sku;
  const slug = body.slug;
  const title = body.title;
  const category = body.category;
  const conditionGrade = body.condition_grade ?? body.conditionGrade;
  const storyNote = body.story_note ?? body.storyNote ?? null;
  const rawPrice = body.unit_price_minor ?? body.unitPriceMinor;
  const currencyCode = body.currency_code ?? body.currencyCode ?? 'BDT';
  const status = body.status ?? 'draft';
  const rawStock = body.stock_quantity ?? body.stockQuantity ?? 0;

  if (!Number.isInteger(rawStock) || rawStock < 0) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'stock_quantity must be a non-negative integer');
  }
  if (typeof era !== 'string' || !era.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'era is required');
  }
  if (typeof origin !== 'string' || !origin.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'origin is required');
  }
  if (typeof sku !== 'string' || !sku.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'sku is required');
  }
  if (typeof slug !== 'string' || !slug.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'slug is required');
  }
  if (typeof title !== 'string' || !title.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'title is required');
  }
  if (typeof category !== 'string' || !category.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'category is required');
  }
  if (typeof conditionGrade !== 'string' || !ALLOWED_CONDITIONS.has(conditionGrade.trim())) {
    throw createHttpError(
      400,
      'VALIDATION_ERROR',
      'condition_grade must be one of: new_reissue, mint, good, fair'
    );
  }
  if (storyNote !== null && typeof storyNote !== 'string') {
    throw createHttpError(400, 'VALIDATION_ERROR', 'story_note must be a string or null');
  }
  if (typeof currencyCode !== 'string' || !/^[a-zA-Z]{3}$/.test(currencyCode.trim())) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'currency_code must be a 3-letter code');
  }
  if (typeof status !== 'string' || !ALLOWED_STATUSES.has(status.trim())) {
    throw createHttpError(
      400,
      'VALIDATION_ERROR',
      'status must be one of: draft, active, archived'
    );
  }

  const unitPriceMinor = parsePriceMinor(rawPrice, 'unit_price_minor');

  return {
    era,
    origin,
    sku,
    slug,
    title,
    category,
    conditionGrade,
    storyNote,
    unitPriceMinor,
    currencyCode,
    stock_quantity: rawStock,
    status,
  };
}

function validatePatchProduct(body = {}) {
  const patch = {};

  if (body.era !== undefined) {
    if (typeof body.era !== 'string' || !body.era.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'era cannot be empty');
    }
    patch.era = body.era;
  }

  if (body.origin !== undefined) {
    if (typeof body.origin !== 'string' || !body.origin.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'origin cannot be empty');
    }
    patch.origin = body.origin;
  }

  if (body.sku !== undefined) {
    if (typeof body.sku !== 'string' || !body.sku.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'sku cannot be empty');
    }
    patch.sku = body.sku;
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== 'string' || !body.slug.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'slug cannot be empty');
    }
    patch.slug = body.slug;
  }

  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'title cannot be empty');
    }
    patch.title = body.title;
  }

  if (body.category !== undefined) {
    if (typeof body.category !== 'string' || !body.category.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'category cannot be empty');
    }
    patch.category = body.category;
  }

  if (body.condition_grade !== undefined || body.conditionGrade !== undefined) {
    const val = body.condition_grade ?? body.conditionGrade;
    if (typeof val !== 'string' || !ALLOWED_CONDITIONS.has(val.trim())) {
      throw createHttpError(
        400,
        'VALIDATION_ERROR',
        'condition_grade must be one of: new_reissue, mint, good, fair'
      );
    }
    patch.conditionGrade = val;
  }

  if (body.story_note !== undefined || body.storyNote !== undefined) {
    const val = body.story_note ?? body.storyNote;
    if (val !== null && typeof val !== 'string') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'story_note must be a string or null');
    }
    patch.storyNote = val;
  }

  if (body.unit_price_minor !== undefined || body.unitPriceMinor !== undefined) {
    const val = body.unit_price_minor ?? body.unitPriceMinor;
    patch.unitPriceMinor = parsePriceMinor(val, 'unit_price_minor');
  }

  if (body.currency_code !== undefined || body.currencyCode !== undefined) {
    const val = body.currency_code ?? body.currencyCode;
    if (typeof val !== 'string' || !/^[a-zA-Z]{3}$/.test(val.trim())) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'currency_code must be a 3-letter code');
    }
    patch.currencyCode = val;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !ALLOWED_STATUSES.has(body.status.trim())) {
      throw createHttpError(
        400,
        'VALIDATION_ERROR',
        'status must be one of: draft, active, archived'
      );
    }
    patch.status = body.status;
  }

  if (body.stock_quantity !== undefined || body.stockQuantity !== undefined) {
    const val = body.stock_quantity ?? body.stockQuantity;
    if (!Number.isInteger(val) || val < 0) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'stock_quantity must be a non-negative integer');
    }
    patch.stock_quantity = val;
  }
  
  if (Object.keys(patch).length === 0) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'At least one product field must be provided');
  }

  return patch;
}

export async function getProducts(req, res, next) {
  try {
    const products = await listProducts({
      era: req.query.era,
      category: req.query.category,
      conditionGrade: req.query.condition_grade ?? req.query.conditionGrade,
      search: req.query.search ?? req.query.q,
    });

    res.status(200).json({ products });
  } catch (err) {
    next(err);
  }
}

export async function getProduct(req, res, next) {
  try {
    const product = await getProductByIdentifier(req.params.identifier);
    if (!product) {
      throw createHttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    res.status(200).json({ product });
  } catch (err) {
    next(err);
  }
}

export async function postProduct(req, res, next) {
  try {
    const input = validateCreateProduct(req.body);
    const product = await createProduct(input);
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
}

export async function patchProduct(req, res, next) {
  try {
    const productId = parseProductId(req.params.id);
    const patch = validatePatchProduct(req.body);

    const product = await updateProductById(productId, patch);
    if (!product) {
      throw createHttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    res.status(200).json({ product });
  } catch (err) {
    next(err);
  }
}