import {pool}  from '../db/pool.js';

const PUBLIC_USER_COLUMNS = `
  id,
  email,
  full_name,
  role,
  status,
  created_at,
  updated_at
`;

export async function findUserByEmail(email) {
  const FinalEmail = email.trim().toLowerCase();
  const { rows } = await pool.query(
    `
      SELECT
        id,
        email,
        full_name,
        password_hash,
        role,
        status,
        created_at,
        updated_at
      FROM users
      WHERE LOWER(email) = $1
      LIMIT 1
    `,
    [FinalEmail]
  );
  return rows[0] || null;
}

export async function findUserById(id) {
  const { rows } = await pool.query(
    `
      SELECT ${PUBLIC_USER_COLUMNS}
      FROM users
      WHERE id = $1
      LIMIT 1
    `,
    [id]
  );
  return rows[0] || null;
}

export async function createUser({ email, fullName, passHash }) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await pool.query(
    `
      INSERT INTO users (email, full_name, password_hash, role, status)
      VALUES ($1, $2, $3, 'customer', 'active')
      RETURNING ${PUBLIC_USER_COLUMNS}
    `,
    [normalizedEmail, fullName.trim(), passHash]
  );
  return rows[0];
}

//If a user tries to change his profile name.
export async function updateUserProfile(id, { fullName }) {
  const { rows } = await pool.query(
    `
      UPDATE users
      SET
        full_name = COALESCE($2, full_name),
        updated_at = NOW()
      WHERE id = $1
      RETURNING ${PUBLIC_USER_COLUMNS}
    `,
    [id, fullName ? fullName.trim() : null]
  );
  return rows[0] || null;
}

export async function updateUserProfileById(userId, { fullName }) {
  const { rows } = await pool.query(
    `UPDATE users
     SET full_name = $2,
         updated_at = NOW()
     WHERE id = $1
     RETURNING ${PUBLIC_USER_COLUMNS}`,
    [userId, fullName.trim()]
  );

  return rows[0] || null;
}

