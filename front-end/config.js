// Endereços dos serviços. Aberto em localhost (ou direto do arquivo) usa as portas locais;
// fora disso usa os endereços publicados no Railway.
const LOCAL = ["localhost", "127.0.0.1", ""].includes(location.hostname);

const API = LOCAL
  ? {
      autenticacao: "http://localhost:3001/auth",
      clientes: "http://localhost:3002/clientes",
      veiculos: "http://localhost:3003/veiculos",
      alugueis: "http://localhost:3004/alugueis"
    }
  : {
      autenticacao: "https://ENDERECO-DA-AUTENTICACAO.up.railway.app/auth",
      clientes: "https://clientes-service-production-4bb01a11.up.railway.app/clientes",
      veiculos: "https://veiculos-service-production.up.railway.app/veiculos",
      alugueis: "https://ENDERECO-DOS-ALUGUEIS.up.railway.app/alugueis"
    };
