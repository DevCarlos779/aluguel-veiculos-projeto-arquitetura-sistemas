const express = require("express");
const service = require("./service");

// Erros de regra de negócio têm "statusCode"; qualquer outro vira 500.
function tratarErro(error, res) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ erro: error.message });
  }
  console.error(error);
  return res.status(500).json({ erro: "Erro interno do servidor" });
}

async function registrar(req, res) {
  try {
    res.status(201).json(await service.registrar(req.body ?? {}));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function login(req, res) {
  try {
    res.json(await service.login(req.body ?? {}));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function perfil(req, res) {
  try {
    res.json(await service.perfil(req.headers.authorization));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function recuperarSenha(req, res) {
  try {
    res.json(await service.recuperarSenha(req.body ?? {}));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function redefinirSenha(req, res) {
  try {
    res.json(await service.redefinirSenha(req.body ?? {}));
  } catch (e) {
    tratarErro(e, res);
  }
}

// Rotas do serviço (o server.js monta tudo em "/auth").
const rotas = express.Router();

rotas.post("/registrar", registrar);
rotas.post("/login", login);
rotas.get("/perfil", perfil);
rotas.post("/recuperar-senha", recuperarSenha);
rotas.post("/redefinir-senha", redefinirSenha);

module.exports = { rotas, registrar, login, perfil, recuperarSenha, redefinirSenha };
