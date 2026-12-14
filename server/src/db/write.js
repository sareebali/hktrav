export async function transaction(pool, work) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await work(conn)
    await conn.commit()
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

export async function replaceRows(conn, table, { co }, rows, columns) {
  await conn.query('DELETE FROM ?? WHERE co = ?', [table, co])
  for (let i = 0; i < rows.length; i += 1000) {
    const values = rows.slice(i, i + 1000).map((row) => columns.map((c) => row[c]))
    await conn.query('INSERT INTO ?? (??) VALUES ?', [table, columns, values])
  }
}
