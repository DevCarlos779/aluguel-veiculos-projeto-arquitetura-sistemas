const mysql = require("mysql2/promise");

// Lê a conexão do banco: DB_* (uso local), ou MYSQL_URL / MYSQLHOST... (Railway).
function configBanco() {
  if (!process.env.DB_HOST && !process.env.MYSQL_URL && process.env.MYSQLHOST) {
    return {
      host: process.env.MYSQLHOST,
      port: Number(process.env.MYSQLPORT) || 3306,
      user: process.env.MYSQLUSER,
      password: process.env.MYSQLPASSWORD,
      database: process.env.MYSQLDATABASE || "railway",
    };
  }
  if (!process.env.DB_HOST && process.env.MYSQL_URL) {
    const u = new URL(process.env.MYSQL_URL);
    return {
      host: u.hostname,
      port: Number(u.port) || 3306,
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
    };
  }
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  };
}

const config = configBanco();
const pool = mysql.createPool({ ...config, timezone: "Z" });

const CRIAR_TABELA = `
  CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    senha_hash VARCHAR(255) NOT NULL,
    reset_token_hash CHAR(64) NULL,
    reset_expira DATETIME NULL,
    criado_em DATETIME NOT NULL
  )`;

// Cria o banco (se não existir) e a tabela. Roda uma vez ao iniciar o serviço.
async function inicializar() {
  const { database, ...semBanco } = config;
  try {
    const conn = await mysql.createConnection(semBanco);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, "")}\``);
    await conn.end();
  } catch (e) {
    console.warn("Aviso: não foi possível criar o banco automaticamente:", e.message);
  }
  await pool.query(CRIAR_TABELA);
}

async function criar({ nome, email, senhaHash }) {
  const [result] = await pool.execute(
    "INSERT INTO usuarios (nome, email, senha_hash, criado_em) VALUES (?, ?, ?, ?)",
    [nome, email, senhaHash, new Date()]
  );
  return result.insertId;
}

async function buscarPorEmail(email) {
  const [rows] = await pool.execute("SELECT * FROM usuarios WHERE email = ?", [email]);
  return rows[0] ?? null;
}

async function buscarPorId(id) {
  const [rows] = await pool.execute("SELECT * FROM usuarios WHERE id = ?", [id]);
  return rows[0] ?? null;
}

async function salvarTokenRecuperacao(id, tokenHash, expiraEm) {
  await pool.execute(
    "UPDATE usuarios SET reset_token_hash = ?, reset_expira = ? WHERE id = ?",
    [tokenHash, expiraEm, id]
  );
}

async function buscarPorTokenRecuperacao(tokenHash) {
  const [rows] = await pool.execute(
    "SELECT * FROM usuarios WHERE reset_token_hash = ?",
    [tokenHash]
  );
  return rows[0] ?? null;
}

// Troca a senha e invalida o código de recuperação.
async function atualizarSenha(id, senhaHash) {
  await pool.execute(
    "UPDATE usuarios SET senha_hash = ?, reset_token_hash = NULL, reset_expira = NULL WHERE id = ?",
    [senhaHash, id]
  );
}

module.exports = {
  inicializar,
  criar,
  buscarPorEmail,
  buscarPorId,
  salvarTokenRecuperacao,
  buscarPorTokenRecuperacao,
  atualizarSenha,
};
