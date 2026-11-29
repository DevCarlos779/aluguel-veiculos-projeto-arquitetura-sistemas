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
const pool = mysql.createPool({ ...config, timezone: "Z", decimalNumbers: true });

const CRIAR_TABELA = `
  CREATE TABLE IF NOT EXISTS alugueis (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id INT NOT NULL,
    cliente_nome VARCHAR(100) NOT NULL,
    cliente_cpf CHAR(11) NOT NULL,
    veiculo_id INT NOT NULL,
    veiculo_placa VARCHAR(8) NOT NULL,
    veiculo_descricao VARCHAR(120) NOT NULL,
    valor_diaria DECIMAL(10,2) NOT NULL,
    dias_contratados INT NOT NULL,
    data_inicio DATETIME NOT NULL,
    data_prevista_devolucao DATETIME NOT NULL,
    data_devolucao DATETIME NULL,
    valor_total DECIMAL(10,2) NOT NULL,
    status ENUM('ATIVO','DEVOLVIDO') NOT NULL DEFAULT 'ATIVO'
  )`;

// ===================== Banco de dados (bd_alugueis) =====================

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

async function criar(a) {
  const [result] = await pool.execute(
    `INSERT INTO alugueis
      (cliente_id, cliente_nome, cliente_cpf, veiculo_id, veiculo_placa, veiculo_descricao,
       valor_diaria, dias_contratados, data_inicio, data_prevista_devolucao, valor_total, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ATIVO')`,
    [
      a.cliente_id, a.cliente_nome, a.cliente_cpf,
      a.veiculo_id, a.veiculo_placa, a.veiculo_descricao,
      a.valor_diaria, a.dias_contratados,
      a.data_inicio, a.data_prevista_devolucao, a.valor_total,
    ]
  );
  return result.insertId;
}

async function buscarPorId(id) {
  const [rows] = await pool.execute("SELECT * FROM alugueis WHERE id = ?", [id]);
  return rows[0] ?? null;
}

// status é opcional: "ATIVO", "DEVOLVIDO" ou vazio (todos). Mais recentes primeiro.
async function listar(status) {
  if (status) {
    const [rows] = await pool.execute(
      "SELECT * FROM alugueis WHERE status = ? ORDER BY id DESC",
      [status]
    );
    return rows;
  }
  const [rows] = await pool.execute("SELECT * FROM alugueis ORDER BY id DESC");
  return rows;
}

// Só devolve se o aluguel ainda estiver ATIVO (evita devolver duas vezes).
async function registrarDevolucao(id, { data_devolucao, valor_total }) {
  const [result] = await pool.execute(
    `UPDATE alugueis SET status = 'DEVOLVIDO', data_devolucao = ?, valor_total = ?
     WHERE id = ? AND status = 'ATIVO'`,
    [data_devolucao, valor_total, id]
  );
  return result.affectedRows > 0;
}

// ============ Outros microsserviços (Clientes e Veículos, via HTTP) ============
// Devolvem null quando o serviço responde 404; lançam erro se estiver fora do ar.

const TIMEOUT_MS = 10000;

function urlClientes() {
  return String(process.env.CLIENTES_URL || "http://localhost:3002").replace(/\/+$/, "");
}

function urlVeiculos() {
  return String(process.env.VEICULOS_URL || "http://localhost:3003").replace(/\/+$/, "");
}

async function requisitar(url, opcoes = {}) {
  const resposta = await fetch(url, {
    ...opcoes,
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (resposta.status === 404) return null;
  if (!resposta.ok) throw new Error(`${url} respondeu ${resposta.status}`);
  return resposta.json();
}

function buscarClientePorCpf(cpf) {
  return requisitar(`${urlClientes()}/clientes/cpf/${encodeURIComponent(cpf)}`);
}

function buscarVeiculoPorPlaca(placa) {
  return requisitar(`${urlVeiculos()}/veiculos/placa/${encodeURIComponent(placa)}`);
}

function atualizarStatusVeiculo(id, status) {
  return requisitar(`${urlVeiculos()}/veiculos/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

module.exports = {
  inicializar,
  criar,
  buscarPorId,
  listar,
  registrarDevolucao,
  buscarClientePorCpf,
  buscarVeiculoPorPlaca,
  atualizarStatusVeiculo,
};
