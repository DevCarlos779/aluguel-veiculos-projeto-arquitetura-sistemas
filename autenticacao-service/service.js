const crypto = require("crypto");
const { promisify } = require("util");
const jwt = require("jsonwebtoken");
const repository = require("./repository");

const scrypt = promisify(crypto.scrypt);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SENHA_MINIMA = 6;
const RECUPERACAO_MINUTOS = 15;
const TOKEN_EXPIRA = "8h";
const MENSAGEM_RECUPERACAO = "Se o e-mail estiver cadastrado, um código de recuperação foi gerado.";

// Cria um erro com o código HTTP que o controller vai devolver.
function criarErro(mensagem, statusCode = 400) {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  return erro;
}

// ---------- funções auxiliares ----------

function normalizarEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

function validarSenha(senha) {
  if (typeof senha !== "string" || senha.length < SENHA_MINIMA) {
    throw criarErro(`A senha deve ter pelo menos ${SENHA_MINIMA} caracteres`, 400);
  }
}

// Guarda a senha como "salt:hash" (scrypt). Nunca guardamos a senha pura.
async function gerarHash(senha) {
  const salt = crypto.randomBytes(16);
  const chave = await scrypt(senha, salt, 64);
  return `${salt.toString("hex")}:${chave.toString("hex")}`;
}

async function conferirSenha(senha, armazenado) {
  const [saltHex, hashHex] = String(armazenado).split(":");
  if (!saltHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, "hex");
  const chave = await scrypt(senha, Buffer.from(saltHex, "hex"), esperado.length);
  return crypto.timingSafeEqual(chave, esperado);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function dadosPublicos(usuario) {
  return { id: usuario.id, nome: usuario.nome, email: usuario.email };
}

// ---------- casos de uso ----------

async function registrar({ nome, email, senha }) {
  nome = String(nome ?? "").trim();
  email = normalizarEmail(email);

  if (nome === "") throw criarErro("Nome é obrigatório", 400);
  if (nome.length > 100) throw criarErro("Nome muito longo (máx. 100 caracteres)", 400);
  if (!EMAIL_REGEX.test(email) || email.length > 100) throw criarErro("E-mail inválido", 400);
  validarSenha(senha);

  if (await repository.buscarPorEmail(email)) {
    throw criarErro("Já existe uma conta com este e-mail", 409);
  }

  try {
    const id = await repository.criar({ nome, email, senhaHash: await gerarHash(senha) });
    return { id, nome, email };
  } catch (e) {
    // duas contas criadas ao mesmo tempo com o mesmo e-mail
    if (e && e.code === "ER_DUP_ENTRY") throw criarErro("Já existe uma conta com este e-mail", 409);
    throw e;
  }
}

async function login({ email, senha }) {
  const usuario = await repository.buscarPorEmail(normalizarEmail(email));
  const ok = usuario && typeof senha === "string" && (await conferirSenha(senha, usuario.senha_hash));
  // mesma mensagem para e-mail inexistente e senha errada (não revela qual deu errado)
  if (!ok) throw criarErro("E-mail ou senha inválidos", 401);

  const token = jwt.sign({ nome: usuario.nome, email: usuario.email }, process.env.JWT_SECRET, {
    subject: String(usuario.id),
    expiresIn: TOKEN_EXPIRA,
  });
  return { token, usuario: dadosPublicos(usuario) };
}

// Recebe o cabeçalho "Authorization: Bearer <token>" e devolve os dados do usuário logado.
async function perfil(authorization) {
  const [tipo, token] = String(authorization ?? "").split(" ");
  if (tipo !== "Bearer" || !token) throw criarErro("Token não informado", 401);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw criarErro("Token inválido ou expirado", 401);
  }

  const usuario = await repository.buscarPorId(Number(payload.sub));
  if (!usuario) throw criarErro("Usuário não encontrado", 401);
  return { ...dadosPublicos(usuario), criado_em: usuario.criado_em };
}

// Passo 1 da recuperação: gera um código temporário.
// Como o projeto não envia e-mail, o código volta na resposta (simulando o e-mail).
async function recuperarSenha({ email }) {
  email = normalizarEmail(email);
  if (!EMAIL_REGEX.test(email)) throw criarErro("E-mail inválido", 400);

  const usuario = await repository.buscarPorEmail(email);
  if (!usuario) return { mensagem: MENSAGEM_RECUPERACAO };

  const token = crypto.randomBytes(24).toString("hex");
  const expiraEm = new Date(Date.now() + RECUPERACAO_MINUTOS * 60 * 1000);
  await repository.salvarTokenRecuperacao(usuario.id, hashToken(token), expiraEm);

  return { mensagem: MENSAGEM_RECUPERACAO, token };
}

// Passo 2: troca a senha usando o código.
async function redefinirSenha({ token, senha }) {
  validarSenha(senha);
  if (typeof token !== "string" || token.trim() === "") {
    throw criarErro("Código de recuperação inválido ou expirado", 400);
  }

  const usuario = await repository.buscarPorTokenRecuperacao(hashToken(token.trim()));
  if (!usuario || !usuario.reset_expira || new Date(usuario.reset_expira) < new Date()) {
    throw criarErro("Código de recuperação inválido ou expirado", 400);
  }

  await repository.atualizarSenha(usuario.id, await gerarHash(senha));
  return { mensagem: "Senha redefinida com sucesso" };
}

module.exports = { registrar, login, perfil, recuperarSenha, redefinirSenha };
