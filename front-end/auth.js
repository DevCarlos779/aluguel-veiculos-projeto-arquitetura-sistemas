const $ = s => document.querySelector(s);

async function chamar(caminho, corpo) {
  let r;
  try {
    r = await fetch(API.autenticacao + caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo)
    });
  } catch {
    throw new Error("Serviço de autenticação fora do ar. Confira se ele está rodando.");
  }

  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error((d && d.erro) || "Erro " + r.status);
  return d;
}

let timer;
function toast(msg, err) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "show" + (err ? " err" : "");
  clearTimeout(timer);
  timer = setTimeout(() => t.className = "", 4000);
}

const run = fn => async (...a) => {
  try {
    await fn(...a);
  } catch (e) {
    toast(e.message, true);
  }
};

const formData = f => Object.fromEntries(new FormData(f));

function mostrar(nome) {
  ["login", "registrar", "recuperar"].forEach(n => {
    $("#p-" + n).hidden = n !== nome;
  });
  const primeiro = $(`#p-${nome} input`);
  if (primeiro) primeiro.focus();
}

document.querySelectorAll("[data-go]").forEach(a => {
  a.onclick = e => {
    e.preventDefault();
    mostrar(a.dataset.go);
  };
});

$("#f-login").onsubmit = run(async e => {
  e.preventDefault();
  const { token } = await chamar("/login", formData(e.target));
  localStorage.setItem("token", token);
  location.replace("index.html");
});

$("#f-registrar").onsubmit = run(async e => {
  e.preventDefault();
  const d = formData(e.target);
  if (d.senha !== d.confirmar) throw new Error("As senhas não conferem");

  await chamar("/registrar", { nome: d.nome, email: d.email, senha: d.senha });
  toast("Conta criada! Agora é só entrar.");

  e.target.reset();
  $("#f-login").email.value = d.email;
  mostrar("login");
  $("#f-login").senha.focus();
});

$("#f-rec1").onsubmit = run(async e => {
  e.preventDefault();
  const r = await chamar("/recuperar-senha", formData(e.target));

  if (r.token) {
    $("#rec-token").textContent = r.token;
    $("#rec-codigo").hidden = false;
    $("#f-rec2").token.value = r.token;
    $("#f-rec2").senha.focus();
  } else {
    $("#rec-codigo").hidden = true;
  }
  toast(r.mensagem);
});

$("#f-rec2").onsubmit = run(async e => {
  e.preventDefault();
  const d = formData(e.target);
  if (d.senha !== d.confirmar) throw new Error("As senhas não conferem");

  await chamar("/redefinir-senha", { token: d.token, senha: d.senha });
  toast("Senha redefinida! Agora é só entrar.");

  e.target.reset();
  $("#rec-codigo").hidden = true;
  mostrar("login");
});
