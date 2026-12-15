import mysql from 'mysql2/promise'

export function createPool(url, ssl) {
  // MySQL 8.4 password auth needs this without TLS; only safe on the local machine.
  const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
  return mysql.createPool({
    uri: url,
    ssl: ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
    allowPublicKeyRetrieval: !ssl && local,
    decimalNumbers: true,
    enableKeepAlive: true,
  })
}
