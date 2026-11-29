const repository = require("./repository");

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const MAX_DIAS = 365;
const STATUS_VALIDOS = ["ATIVO", "DEVOLVIDO"];

// Cria um erro com o código HTTP que o controller vai devolver.
function criarErro(mensagem, statusCode = 400) {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  return erro;
}

// Valor = diária x dias, arredondado em centavos.
function calcularValor(valorDiaria, dias) {
  return Math.round(Number(valorDiaria) * dias * 100) / 100;
}

// Chama outro microsserviço; se ele estiver fora do ar, vira erro 503 amigável.
async function consultar(nomeServico, chamada) {
  try {
    return await chamada();
  } catch (e) {
    console.error(`Falha ao chamar o serviço de ${nomeServico}:`, e.message);
    throw criarErro(`Serviço de ${nomeServico} indisponível no momento`, 503);
  }
}

// Tenta devolver o veículo ao estado anterior se algo der errado no meio do processo.
async function desfazerStatusVeiculo(veiculoId, status) {
  try {
    await repository.atualizarStatusVeiculo(veiculoId, status);
  } catch (e) {
    console.error(`Não foi possível desfazer o status do veículo ${veiculoId}:`, e.message);
  }
}

function validarId(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw criarErro("Id inválido", 400);
  return n;
}

async function realizar(dados) {
  const cpf = String(dados.cpf_cliente ?? "").replace(/\D/g, "");
  const placa = String(dados.placa_veiculo ?? "").replace(/[\s-]/g, "").toUpperCase();
  const dias = Number(dados.dias);

  if (!/^\d{11}$/.test(cpf)) throw criarErro("CPF deve ter 11 dígitos numéricos", 400);
  if (placa === "") throw criarErro("Placa é obrigatória", 400);
  if (!Number.isInteger(dias) || dias < 1 || dias > MAX_DIAS) {
    throw criarErro(`Dias de aluguel deve ser um número inteiro entre 1 e ${MAX_DIAS}`, 400);
  }

  const cliente = await consultar("Clientes", () => repository.buscarClientePorCpf(cpf));
  if (!cliente) throw criarErro("Cliente não encontrado", 404);

  const veiculo = await consultar("Veículos", () => repository.buscarVeiculoPorPlaca(placa));
  if (!veiculo) throw criarErro("Veículo não encontrado", 404);
  if (veiculo.status !== "DISPONIVEL") throw criarErro("Veículo não está disponível para aluguel", 409);

  const valorDiaria = Number(veiculo.valor_diaria);
  const inicio = new Date();

  // 1) reserva o veículo no serviço de Veículos
  const reservado = await consultar("Veículos", () =>
    repository.atualizarStatusVeiculo(veiculo.id, "ALUGADO")
  );
  if (!reservado) throw criarErro("Veículo não encontrado", 404);

  // 2) grava o aluguel; se falhar, libera o veículo de volta
  let id;
  try {
    id = await repository.criar({
      cliente_id: cliente.id,
      cliente_nome: cliente.nome,
      cliente_cpf: cliente.cpf,
      veiculo_id: veiculo.id,
      veiculo_placa: veiculo.placa,
      veiculo_descricao: `${veiculo.marca} ${veiculo.modelo}`,
      valor_diaria: valorDiaria,
      dias_contratados: dias,
      data_inicio: inicio,
      data_prevista_devolucao: new Date(inicio.getTime() + dias * MS_POR_DIA),
      valor_total: calcularValor(valorDiaria, dias),
    });
  } catch (e) {
    await desfazerStatusVeiculo(veiculo.id, "DISPONIVEL");
    throw e;
  }

  return repository.buscarPorId(id);
}

// Regra de cobrança: no mínimo os dias contratados; se devolver atrasado, cobra os dias extras.
async function devolver(idParam) {
  const id = validarId(idParam);

  const aluguel = await repository.buscarPorId(id);
  if (!aluguel) throw criarErro("Aluguel não encontrado", 404);
  if (aluguel.status === "DEVOLVIDO") throw criarErro("Este aluguel já foi devolvido", 409);

  const fim = new Date();
  const diasUsados = Math.max(1, Math.ceil((fim - new Date(aluguel.data_inicio)) / MS_POR_DIA));
  const diasCobrados = Math.max(aluguel.dias_contratados, diasUsados);
  const valorFinal = calcularValor(aluguel.valor_diaria, diasCobrados);

  // 1) libera o veículo no serviço de Veículos (se falhar, nada mudou no aluguel)
  await consultar("Veículos", () =>
    repository.atualizarStatusVeiculo(aluguel.veiculo_id, "DISPONIVEL")
  );

  // 2) registra a devolução; se falhar, o veículo volta a ficar alugado
  let registrado;
  try {
    registrado = await repository.registrarDevolucao(id, {
      data_devolucao: fim,
      valor_total: valorFinal,
    });
  } catch (e) {
    await desfazerStatusVeiculo(aluguel.veiculo_id, "ALUGADO");
    throw e;
  }
  if (!registrado) throw criarErro("Este aluguel já foi devolvido", 409);

  return repository.buscarPorId(id);
}

async function buscar(idParam) {
  const aluguel = await repository.buscarPorId(validarId(idParam));
  if (!aluguel) throw criarErro("Aluguel não encontrado", 404);
  return aluguel;
}

function listar(status) {
  const filtro = status ? String(status).toUpperCase() : undefined;
  if (filtro && !STATUS_VALIDOS.includes(filtro)) {
    throw criarErro("Status deve ser ATIVO ou DEVOLVIDO", 400);
  }
  return repository.listar(filtro);
}

module.exports = { calcularValor, realizar, devolver, buscar, listar };
