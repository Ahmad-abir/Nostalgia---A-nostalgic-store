import {
  listMediaForProduct,
  getMediaByIdForProduct,
  addMediaToProduct,
  updateMediaForProduct,
  deleteMediaForProduct,
} from '../models/productMedia.model.js';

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

function parseNonNegativeInt(val, fieldName = 'sort_order') {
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

function isAdminUser(req) {
  return String(req.user?.role || '').toLowerCase() === 'admin';
}

export async function getProductMediaList(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');
    const media = await listMediaForProduct(productId, {
      includeInactiveProduct: isAdminUser(req),
    });
    res.status(200).json({ media });
  } catch (err) {
    next(err);
  }
}

export async function getProductMediaItem(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');
    const mediaId = parsePositiveId(req.params.mediaId, 'media_id');

    const item = await getMediaByIdForProduct(productId, mediaId, {
      includeInactiveProduct: isAdminUser(req),
    });
    if (!item) {
      throw createHttpError(404, 'MEDIA_NOT_FOUND', 'Product media item not found');
    }

    res.status(200).json({ media: item });
  } catch (err) {
    next(err);
  }
}

export async function postProductMedia(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');

    const storageKeyOrUrl =
      req.body?.storage_key_or_url ?? req.body?.storageKeyOrUrl ?? req.body?.url;
    if (typeof storageKeyOrUrl !== 'string' || !storageKeyOrUrl.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'storage_key_or_url is required');
    }

    const altText = req.body?.alt_text ?? req.body?.altText ?? '';
    if (typeof altText !== 'string') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'alt_text must be a string');
    }

    const rawSortOrder = req.body?.sort_order ?? req.body?.sortOrder ?? 0;
    const sortOrder = parseNonNegativeInt(rawSortOrder, 'sort_order');

    const rawPrimary = req.body?.is_primary ?? req.body?.isPrimary ?? false;
    if (typeof rawPrimary !== 'boolean') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'is_primary must be a boolean');
    }

    const media = await addMediaToProduct(productId, {
      storageKeyOrUrl,
      altText,
      sortOrder,
      isPrimary: rawPrimary,
    });

    res.status(201).json({ media });
  } catch (err) {
    next(err);
  }
}

export async function patchProductMedia(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');
    const mediaId = parsePositiveId(req.params.mediaId, 'media_id');

    const patch = {};

    const rawUrl = req.body?.storage_key_or_url ?? req.body?.storageKeyOrUrl ?? req.body?.url;
    if (rawUrl !== undefined) {
      if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        throw createHttpError(400, 'VALIDATION_ERROR', 'storage_key_or_url cannot be empty');
      }
      patch.storageKeyOrUrl = rawUrl;
    }

    const rawAlt = req.body?.alt_text ?? req.body?.altText;
    if (rawAlt !== undefined) {
      if (typeof rawAlt !== 'string') {
        throw createHttpError(400, 'VALIDATION_ERROR', 'alt_text must be a string');
      }
      patch.altText = rawAlt;
    }

    const rawSort = req.body?.sort_order ?? req.body?.sortOrder;
    if (rawSort !== undefined) {
      patch.sortOrder = parseNonNegativeInt(rawSort, 'sort_order');
    }

    const rawPrimary = req.body?.is_primary ?? req.body?.isPrimary;
    if (rawPrimary !== undefined) {
      if (typeof rawPrimary !== 'boolean') {
        throw createHttpError(400, 'VALIDATION_ERROR', 'is_primary must be a boolean');
      }
      patch.isPrimary = rawPrimary;
    }

    if (Object.keys(patch).length === 0) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'At least one media field must be provided');
    }

    const media = await updateMediaForProduct(productId, mediaId, patch);
    if (!media) {
      throw createHttpError(404, 'MEDIA_NOT_FOUND', 'Product media item not found');
    }

    res.status(200).json({ media });
  } catch (err) {
    next(err);
  }
}

export async function deleteProductMediaItem(req, res, next) {
  try {
    const productId = parsePositiveId(req.params.productId, 'product_id');
    const mediaId = parsePositiveId(req.params.mediaId, 'media_id');

    const deleted = await deleteMediaForProduct(productId, mediaId);
    if (!deleted) {
      throw createHttpError(404, 'MEDIA_NOT_FOUND', 'Product media item not found');
    }

    res.status(200).json({ deleted });
  } catch (err) {
    next(err);
  }
}