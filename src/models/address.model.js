import {pool} from '../db/pool.js'

const ADDRESS_COLUMNS = `
  id,
  user_id,
  recipient_name,
  phone,
  line1,
  line2,
  city,
  state_or_region,
  postal_code,
  country_code,
  is_default,
  created_at
`;

async function clearDefaultForUser(client, userId) {
  await client.query(
    `UPDATE addresses
     SET is_default = false
     WHERE user_id = $1 AND is_default = true`,
    [userId]
  );
}

export async function listAddressesByUserId(userId) {
  const { rows } = await pool.query(
    `SELECT ${ADDRESS_COLUMNS}
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, id DESC`,
    [userId]
  );

  return rows;
}

export async function createAddressForUser(userId, address) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (address.isDefault) {
      await clearDefaultForUser(client, userId);
    }

    const { rows } = await client.query(
      `INSERT INTO addresses (
         user_id,
         recipient_name,
         phone,
         line1,
         line2,
         city,
         state_or_region,
         postal_code,
         country_code,
         is_default
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${ADDRESS_COLUMNS}`,
      [
        userId,
        address.recipientName.trim(),
        address.phone.trim(),
        address.line1.trim(),
        address.line2 ? address.line2.trim() : null,
        address.city.trim(),
        address.stateOrRegion ? address.stateOrRegion.trim() : null,
        address.postalCode ? address.postalCode.trim() : null,
        address.countryCode.trim().toUpperCase(),
        Boolean(address.isDefault),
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

export async function updateAddressForUser(userId, addressId, patch) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      `SELECT ${ADDRESS_COLUMNS}
       FROM addresses
       WHERE id = $1 AND user_id = $2`,
      [addressId, userId]
    );

    const existing = existingRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const nextDefault =
      typeof patch.isDefault === 'boolean' ? patch.isDefault : existing.is_default;

    if (nextDefault && !existing.is_default) {
      await clearDefaultForUser(client, userId);
    }

    const { rows } = await client.query(
      `UPDATE addresses
       SET recipient_name = $3,
           phone = $4,
           line1 = $5,
           line2 = $6,
           city = $7,
           state_or_region = $8,
           postal_code = $9,
           country_code = $10,
           is_default = $11
       WHERE id = $1 AND user_id = $2
       RETURNING ${ADDRESS_COLUMNS}`,
      [
        addressId,
        userId,
        patch.recipientName !== undefined ? patch.recipientName.trim() : existing.recipient_name,
        patch.phone !== undefined ? patch.phone.trim() : existing.phone,
        patch.line1 !== undefined ? patch.line1.trim() : existing.line1,
        patch.line2 !== undefined
          ? (patch.line2 ? patch.line2.trim() : null)
          : existing.line2,
        patch.city !== undefined ? patch.city.trim() : existing.city,
        patch.stateOrRegion !== undefined
          ? (patch.stateOrRegion ? patch.stateOrRegion.trim() : null)
          : existing.state_or_region,
        patch.postalCode !== undefined
          ? (patch.postalCode ? patch.postalCode.trim() : null)
          : existing.postal_code,
        patch.countryCode !== undefined
          ? patch.countryCode.trim().toUpperCase()
          : existing.country_code,
        nextDefault,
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

export async function deleteAddressForUser(userId, addressId) {
  const { rows } = await pool.query(
    `DELETE FROM addresses
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [addressId, userId]
  );

  return rows[0] || null;
}