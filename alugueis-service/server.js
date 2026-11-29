require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const repository = require("./repository");
const { rotas } = require("./controller");

const app = express();
app.use(cors());          // permite o front-end (outra porta/domínio) acessar a API
app.use(express.json());  // permite ler o corpo JSON das requisições

app.use("/alugueis", rotas);

// JSON malformado e outros erros fora do controller
app.use((err, _req, res, _next) => {
  if (err.status === 400) return res.status(400).json({ erro: "JSON inválido" });
  console.error(err);
  res.status(500).json({ erro: "Erro interno do servidor" });
});

const port = process.env.PORT || 3004;

repository
  .inicializar()
  .then(() => app.listen(port, () => console.log(`Serviço de Aluguéis rodando na porta ${port}`)))
  .catch((e) => {
    console.error("Falha ao iniciar (confira a conexão com o MySQL):", e.message);
    process.exit(1);
  });
