-- Referência do banco do serviço de aluguéis.
-- O serviço já cria o banco e a tabela sozinho ao iniciar; este arquivo serve
-- como documentação (e para criar manualmente, se preferir).
-- Não há chave estrangeira para clientes/veículos: eles vivem em outros bancos
-- (outros microsserviços). Guardamos o id e uma cópia dos dados principais.
CREATE DATABASE IF NOT EXISTS bd_alugueis;
USE bd_alugueis;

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
);
