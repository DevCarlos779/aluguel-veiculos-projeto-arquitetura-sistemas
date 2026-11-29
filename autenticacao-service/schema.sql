-- Referência do banco do serviço de autenticação.
-- O serviço já cria o banco e a tabela sozinho ao iniciar; este arquivo serve
-- como documentação (e para criar manualmente, se preferir).
CREATE DATABASE IF NOT EXISTS bd_autenticacao;
USE bd_autenticacao;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  senha_hash VARCHAR(255) NOT NULL,
  reset_token_hash CHAR(64) NULL,
  reset_expira DATETIME NULL,
  criado_em DATETIME NOT NULL
);
