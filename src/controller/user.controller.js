import { updateUserProfileById } from '../models/user.model.js';
import {
  listAddressesByUserId,
  createAddressForUser,
  updateAddressForUser,
  deleteAddressForUser,
} from '../models/address.model.js';

function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function parseAddressId(rawId) {
  if (!/^\d+$/.test(String(rawId ?? ''))) {
    throw createHttpError(400, 'INVALID_ADDRESS_ID', 'Address ID must be a positive integer');
  }
  return Number(rawId);
}

function validateCreateAddress(body = {}) {
  const recipientName = body.recipient_name ?? body.recipientName;
  const phone = body.phone;
  const line1 = body.line1;
  const line2 = body.line2 ?? null;
  const city = body.city;
  const stateOrRegion = body.state_or_region ?? body.stateOrRegion ?? null;
  const postalCode = body.postal_code ?? body.postalCode ?? null;
  const countryCode = body.country_code ?? body.countryCode;
  const isDefault = body.is_default ?? body.isDefault ?? false;

  if (typeof recipientName !== 'string' || !recipientName.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'recipient_name is required');
  }
  if (typeof phone !== 'string' || !phone.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'phone is required');
  }
  if (typeof line1 !== 'string' || !line1.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'line1 is required');
  }
  if (typeof city !== 'string' || !city.trim()) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'city is required');
  }
  if (typeof countryCode !== 'string' || !/^[a-zA-Z]{2}$/.test(countryCode.trim())) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'country_code must be a 2-letter ISO code');
  }
  if (typeof isDefault !== 'boolean') {
    throw createHttpError(400, 'VALIDATION_ERROR', 'is_default must be a boolean');
  }

  return {
    recipientName,
    phone,
    line1,
    line2,
    city,
    stateOrRegion,
    postalCode,
    countryCode,
    isDefault,
  };
}

function validatePatchAddress(body = {}) {
  const patch = {};

  if (body.recipient_name !== undefined || body.recipientName !== undefined) {
    const val = body.recipient_name ?? body.recipientName;
    if (typeof val !== 'string' || !val.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'recipient_name cannot be empty');
    }
    patch.recipientName = val;
  }

  if (body.phone !== undefined) {
    if (typeof body.phone !== 'string' || !body.phone.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'phone cannot be empty');
    }
    patch.phone = body.phone;
  }

  if (body.line1 !== undefined) {
    if (typeof body.line1 !== 'string' || !body.line1.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'line1 cannot be empty');
    }
    patch.line1 = body.line1;
  }

  if (body.line2 !== undefined) {
    if (body.line2 !== null && typeof body.line2 !== 'string') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'line2 must be a string or null');
    }
    patch.line2 = body.line2;
  }

  if (body.city !== undefined) {
    if (typeof body.city !== 'string' || !body.city.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'city cannot be empty');
    }
    patch.city = body.city;
  }

  if (body.state_or_region !== undefined || body.stateOrRegion !== undefined) {
    const val = body.state_or_region ?? body.stateOrRegion;
    if (val !== null && typeof val !== 'string') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'state_or_region must be a string or null');
    }
    patch.stateOrRegion = val;
  }

  if (body.postal_code !== undefined || body.postalCode !== undefined) {
    const val = body.postal_code ?? body.postalCode;
    if (val !== null && typeof val !== 'string') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'postal_code must be a string or null');
    }
    patch.postalCode = val;
  }

  if (body.country_code !== undefined || body.countryCode !== undefined) {
    const val = body.country_code ?? body.countryCode;
    if (typeof val !== 'string' || !/^[a-zA-Z]{2}$/.test(val.trim())) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'country_code must be a 2-letter ISO code');
    }
    patch.countryCode = val;
  }

  if (body.is_default !== undefined || body.isDefault !== undefined) {
    const val = body.is_default ?? body.isDefault;
    if (typeof val !== 'boolean') {
      throw createHttpError(400, 'VALIDATION_ERROR', 'is_default must be a boolean');
    }
    patch.isDefault = val;
  }

  if (Object.keys(patch).length === 0) {
    throw createHttpError(400, 'VALIDATION_ERROR', 'At least one address field must be provided');
  }

  return patch;
}

export async function patchMe(req, res, next) {
  try {
    const rawFullName = req.body?.full_name ?? req.body?.fullName;
    if (typeof rawFullName !== 'string' || !rawFullName.trim()) {
      throw createHttpError(400, 'VALIDATION_ERROR', 'full_name is required');
    }

    const updatedUser = await updateUserProfileById(req.user.id, {
      fullName: rawFullName,
    });

    if (!updatedUser) {
      throw createHttpError(404, 'USER_NOT_FOUND', 'User not found');
    }

    res.status(200).json({ user: updatedUser });
  } catch (err) {
    next(err);
  }
}

export async function getMyAddresses(req, res, next) {
  try {
    const addresses = await listAddressesByUserId(req.user.id);
    res.status(200).json({ addresses });
  } catch (err) {
    next(err);
  }
}

export async function postMyAddress(req, res, next) {
  try {
    const input = validateCreateAddress(req.body);
    const address = await createAddressForUser(req.user.id, input);
    res.status(201).json({ address });
  } catch (err) {
    next(err);
  }
}

export async function patchMyAddress(req, res, next) {
  try {
    const addressId = parseAddressId(req.params.addressId);
    const patch = validatePatchAddress(req.body);

    const address = await updateAddressForUser(req.user.id, addressId, patch);
    if (!address) {
      throw createHttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    }

    res.status(200).json({ address });
  } catch (err) {
    next(err);
  }
}

export async function removeMyAddress(req, res, next) {
  try {
    const addressId = parseAddressId(req.params.addressId);
    const deleted = await deleteAddressForUser(req.user.id, addressId);

    if (!deleted) {
      throw createHttpError(404, 'ADDRESS_NOT_FOUND', 'Address not found');
    }

    res.status(200).json({ deleted: true, id: deleted.id });
  } catch (err) {
    next(err);
  }
}