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

// Later import steps fill some columns in. Keeping them means one failed step, or the minutes
// between steps, doesn't blank what the last run worked out.
export async function carryOver(conn, table, co, rows, keys, columns) {
  const [old] = await conn.query('SELECT ?? FROM ?? WHERE co = ?', [[...keys, ...columns], table, co])
  const id = (row) => keys.map((k) => row[k]).join('|')
  const before = new Map(old.map((row) => [id(row), row]))
  return rows.map((row) => {
    const known = before.get(id(row))
    return { ...row, ...Object.fromEntries(columns.map((c) => [c, known?.[c] ?? row[c] ?? null])) }
  })
}

export async function replaceRows(conn, table, { co }, rows, columns) {
  await conn.query('DELETE FROM ?? WHERE co = ?', [table, co])
  for (let i = 0; i < rows.length; i += 1000) {
    const values = rows.slice(i, i + 1000).map((row) => columns.map((c) => row[c]))
    await conn.query('INSERT INTO ?? (??) VALUES ?', [table, columns, values])
  }
}
