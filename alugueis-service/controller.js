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

async function realizar(req, res) {
  try {
    res.status(201).json(await service.realizar(req.body ?? {}));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function devolver(req, res) {
  try {
    res.json(await service.devolver(req.params.id));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function buscar(req, res) {
  try {
    res.json(await service.buscar(req.params.id));
  } catch (e) {
    tratarErro(e, res);
  }
}

async function listar(req, res) {
  try {
    res.json(await service.listar(req.query.status));
  } catch (e) {
    tratarErro(e, res);
  }
}

// Rotas do serviço (o server.js monta tudo em "/alugueis").
const rotas = express.Router();

rotas.post("/", realizar);
rotas.get("/", listar);
rotas.get("/:id", buscar);
rotas.patch("/:id/devolucao", devolver);

module.exports = { rotas, realizar, devolver, buscar, listar };
