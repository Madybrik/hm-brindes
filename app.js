
const $ = id => document.getElementById(id);
const KEY = 'hmbrindes_data_v1';
const supabaseClient = window.hmSupabase;

let db = JSON.parse(localStorage.getItem(KEY) || '{"clients":[],"orders":[]}');
let currentUser = null;
let syncing = false;
let orderFilter = 'all';

const money = n => (Number(n) || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const today = () => new Date().toISOString().slice(0,10);
const paid = o => (o.payments || []).reduce((s,p) => s + Number(p.amount || 0), 0);
const balance = o => Math.max(0, Number(o.total || 0) - paid(o));
const clientName = id => db.clients.find(c => c.id === id)?.name || 'Cliente removido';

function toast(message) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function loginMessage(message, error=false) {
  const el = $('loginMessage');
  if (!el) return;
  el.textContent = message;
  el.style.color = error ? '#ff9b9b' : '';
}

function setBusy(busy) {
  const btn = $('loginBtn');
  if (btn) {
    btn.disabled = busy;
    btn.textContent = busy ? 'Entrando...' : 'Entrar no aplicativo';
  }
}

function showApp(user) {
  currentUser = user;
  $('loginScreen').hidden = true;
  $('passwordRecoveryScreen').hidden = true;
  $('appShell').hidden = false;
  $('accountEmail').textContent = user?.email || '';
}

function showLogin() {
  currentUser = null;
  $('loginScreen').hidden = false;
  $('passwordRecoveryScreen').hidden = true;
  $('appShell').hidden = true;
}

function saveLocal() {
  localStorage.setItem(KEY, JSON.stringify(db));
}

function save() {
  saveLocal();
  render();
  if (currentUser) syncToCloud().catch(err => {
    console.error(err);
    toast('Salvo neste aparelho. Falha ao sincronizar: ' + err.message);
  });
}

function go(tab) {
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === tab));
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
}

document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

function dateBR(s) {
  return s ? new Date(s + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem data';
}

function render() {
  const sold = db.orders.reduce((s,o) => s + Number(o.total || 0), 0);
  const received = db.orders.reduce((s,o) => s + paid(o), 0);

  $('totalOpen').textContent = money(sold - received);
  $('totalPaid').textContent = money(received);
  $('totalClients').textContent = db.clients.length;
  $('totalOrders').textContent = db.orders.length;
  $('reportSold').textContent = money(sold);
  $('reportReceived').textContent = money(received);
  $('reportPending').textContent = money(sold - received);

  renderClients();
  renderOrders();
  renderRecent();
}

function renderClients() {
  const q = $('clientSearch').value.toLowerCase();
  const arr = db.clients.filter(c => (c.name + ' ' + (c.phone || '')).toLowerCase().includes(q));

  $('clientList').className = 'list' + (arr.length ? '' : ' empty');
  $('clientList').innerHTML = arr.length ? arr.map(c => `
    <div class="item"><div><b>${esc(c.name)}</b>
    <small>${esc(c.phone || 'Sem telefone')} · ${db.orders.filter(o => o.clientId === c.id).length} pedido(s)</small></div>
    <div class="item-actions"><button class="text-btn" onclick="editClient('${c.id}')">Editar</button>
    <button class="text-btn" onclick="deleteClient('${c.id}')">Excluir</button></div></div>
  `).join('') : 'Nenhum cliente encontrado.';
}

function renderOrders() {
  const arr = [...db.orders].reverse().filter(o =>
    orderFilter === 'all' || (orderFilter === 'paid' ? balance(o) === 0 : balance(o) > 0)
  );

  $('orderList').className = 'list' + (arr.length ? '' : ' empty');
  $('orderList').innerHTML = arr.length ? arr.map(o => `
    <div class="item"><div><b>${esc(clientName(o.clientId))}</b>
    <small>${esc(o.description)} · ${o.qty} un. · ${dateBR(o.date)}</small>
    <small>${paid(o)>0?'Recebido '+money(paid(o))+' · ':''}Saldo ${money(balance(o))}</small>
    ${(o.payments || []).filter(p => p.receipt_path).map(p => `<button class="text-btn" onclick="openReceipt('${esc(p.receipt_path)}')">Ver comprovante (${dateBR(p.date)})</button>`).join('')}</div>
    <div class="item-actions"><span class="amount">${money(o.total)}</span>
    <span class="pill ${balance(o)===0?'paid':''}">${balance(o)===0?'Pago':'Pendente'}</span>
    ${balance(o)>0?`<button class="text-btn" onclick="openPayment('${o.id}')">Receber</button>`:''}
    <button class="text-btn" onclick="shareCharge('${o.id}')">Cobrar</button></div></div>
  `).join('') : 'Nenhum pedido nesta lista.';
}

function renderRecent() {
  const arr = [...db.orders].reverse().slice(0,3);
  $('recentOrders').className = 'list' + (arr.length ? '' : ' empty');
  $('recentOrders').innerHTML = arr.length ? arr.map(o => `
    <div class="item"><div><b>${esc(clientName(o.clientId))}</b><small>${esc(o.description)}</small></div>
    <div class="item-actions"><span class="amount">${money(o.total)}</span>
    <span class="pill ${balance(o)===0?'paid':''}">${balance(o)===0?'Pago':'Pendente'}</span></div></div>
  `).join('') : 'Seus pedidos aparecerão aqui.';
}

// Login por e-mail e senha. O e-mail pode ser lembrado neste aparelho.
const REMEMBER_EMAIL_KEY = 'hmbrindes_remember_email';
const rememberedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY) || '';

$('loginEmail').value = rememberedEmail;
if ($('rememberEmail')) $('rememberEmail').checked = Boolean(rememberedEmail);

$('loginForm').onsubmit = async e => {
  e.preventDefault();

  if (!supabaseClient) return loginMessage('Não foi possível iniciar a conexão com o servidor.', true);

  const email = $('loginEmail').value.trim().toLowerCase();
  const password = $('loginPassword').value;

  if (!email || !password) return loginMessage('Informe seu e-mail e sua senha.', true);

  if ($('rememberEmail')?.checked) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
  else localStorage.removeItem(REMEMBER_EMAIL_KEY);

  setBusy(true);

  try {
    loginMessage('Verificando acesso...');

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) throw error;
    if (!data.user) throw new Error('Não foi possível confirmar sua conta.');

    await startUserSession(data.user);
    loginMessage('');
  } catch (err) {
    const msg = String(err.message || err);

    if (/invalid login credentials/i.test(msg)) {
      loginMessage('E-mail ou senha incorretos. Se esta conta ainda não tem senha, use “Esqueci minha senha” para criar uma.', true);
    } else {
      loginMessage('Não foi possível entrar: ' + msg, true);
    }
  } finally {
    setBusy(false);
  }
};

$('forgotPasswordBtn').onclick = async () => {
  const email = $('loginEmail').value.trim().toLowerCase();

  if (!email) return loginMessage('Digite seu e-mail primeiro para receber o link de recuperação.', true);
  if (!supabaseClient) return loginMessage('Não foi possível iniciar a conexão com o servidor.', true);

  $('forgotPasswordBtn').disabled = true;

  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });

    if (error) throw error;

    loginMessage('Se o endereço estiver cadastrado, enviaremos um link para criar uma nova senha. Confira também o spam.');
  } catch (err) {
    loginMessage('Não foi possível solicitar a recuperação: ' + err.message, true);
  } finally {
    $('forgotPasswordBtn').disabled = false;
  }
};

$('passwordRecoveryForm').onsubmit = async e => {
  e.preventDefault();

  const password = $('newPassword').value;
  const confirmation = $('confirmPassword').value;

  if (password.length < 8) return $('recoveryMessage').textContent = 'Use pelo menos 8 caracteres.';
  if (password !== confirmation) return $('recoveryMessage').textContent = 'As senhas não coincidem.';

  try {
    const { error } = await supabaseClient.auth.updateUser({ password });

    if (error) throw error;

    $('passwordRecoveryScreen').hidden = true;
    $('loginScreen').hidden = false;
    $('newPassword').value = '';
    $('confirmPassword').value = '';

    loginMessage('Senha criada com sucesso. Entre com seu e-mail e a nova senha.');
  } catch (err) {
    $('recoveryMessage').textContent = 'Não foi possível salvar a senha: ' + err.message;
  }
};

$('logoutBtn').onclick = async () => {
  if (!confirm('Deseja sair da sua conta?')) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) toast(error.message);
  showLogin();
};

$('syncBtn').onclick = async () => {
  try {
    await syncFromCloud();
    toast('Sincronização concluída!');
  } catch (err) {
    toast('Erro ao sincronizar: ' + err.message);
  }
};

async function startUserSession(user) {
  showApp(user);
  await loadCloudData();
  render();
}

async function loadCloudData() {
  const [clientsRes, ordersRes, paymentsRes] = await Promise.all([
    supabaseClient.from('clients').select('*').order('created_at', {ascending:true}),
    supabaseClient.from('orders').select('*').order('created_at', {ascending:true}),
    supabaseClient.from('payments').select('*').order('payment_date', {ascending:true})
  ]);

  for (const result of [clientsRes, ordersRes, paymentsRes]) {
    if (result.error) throw result.error;
  }

  const cloudClients = clientsRes.data || [];
  const cloudOrders = ordersRes.data || [];
  const cloudPayments = paymentsRes.data || [];

  if (cloudClients.length === 0 && cloudOrders.length === 0 &&
      (db.clients.length > 0 || db.orders.length > 0)) {
    const migrate = confirm(
      'A nuvem ainda está vazia e este aparelho possui dados cadastrados. ' +
      'Deseja enviar clientes, pedidos e pagamentos deste aparelho para a nuvem agora? ' +
      'Os dados locais também serão mantidos.'
    );

    if (migrate) {
      await syncToCloud();
      return;
    }
  }

  db.clients = cloudClients.map(c => ({
    id:c.id,
    name:c.name,
    phone:c.phone || c.whatsapp || '',
    notes:c.notes || ''
  }));

  db.orders = cloudOrders.map(o => ({
    id:o.id,
    clientId:o.client_id,
    description:o.description || o.product_name || '',
    qty:Number(o.quantity || 1),
    price:Number(o.unit_price || 0),
    total:Number(o.total_amount || 0),
    date:o.order_date,
    due:o.delivery_date || '',
    payments:cloudPayments.filter(p => p.order_id === o.id).map(p => ({
      id:p.id,
      amount:Number(p.amount),
      date:p.payment_date,
      method:p.payment_method || 'Outro',
      receipt_path:p.receipt_path || null
    }))
  }));

  saveLocal();
}

async function syncFromCloud() {
  if (!currentUser || syncing) return;

  syncing = true;

  try {
    await loadCloudData();
    render();
  } finally {
    syncing = false;
  }
}

async function syncToCloud() {
  if (!currentUser || syncing) return;

  syncing = true;

  try {
    const clientRows = db.clients.map(c => ({
      id:c.id,
      name:c.name,
      phone:c.phone || null,
      notes:c.notes || null,
      created_by:currentUser.id,
      updated_at:new Date().toISOString()
    }));

    if (clientRows.length) {
      const {error} = await supabaseClient.from('clients').upsert(clientRows, {onConflict:'id'});
      if (error) throw error;
    }

    const orderRows = db.orders.map(o => ({
      id:o.id,
      client_id:o.clientId,
      product_name:o.description || 'Produto personalizado',
      description:o.description || null,
      quantity:Number(o.qty || 1),
      unit_price:Number(o.price || 0),
      total_amount:Number(o.total || 0),
      order_status:balance(o) <= 0 ? 'paid' : 'pending',
      order_date:o.date || today(),
      delivery_date:o.due || null,
      created_by:currentUser.id,
      updated_at:new Date().toISOString()
    }));

    if (orderRows.length) {
      const {error} = await supabaseClient.from('orders').upsert(orderRows, {onConflict:'id'});
      if (error) throw error;
    }

    const paymentRows = [];

    db.orders.forEach(o => (o.payments || []).forEach(p => paymentRows.push({
      id:p.id,
      order_id:o.id,
      amount:Number(p.amount),
      payment_date:p.date || today(),
      payment_method:p.method || 'Outro',
      receipt_path:p.receipt_path || null,
      created_by:currentUser.id
    })));

    if (paymentRows.length) {
      const {error} = await supabaseClient.from('payments').upsert(paymentRows, {onConflict:'id'});
      if (error) throw error;
    }
  } finally {
    syncing = false;
  }
}

$('clientSearch').oninput = renderClients;

$('addClient').onclick = () => {
  $('clientForm').reset();
  $('clientId').value = '';
  $('clientDialog').showModal();
};

window.editClient = id => {
  const c = db.clients.find(x => x.id === id);
  if (!c) return;

  $('clientId').value = id;
  $('clientName').value = c.name;
  $('clientPhone').value = c.phone || '';
  $('clientNotes').value = c.notes || '';
  $('clientDialog').showModal();
};

window.deleteClient = id => {
  if (db.orders.some(o => o.clientId === id)) return toast('Este cliente possui pedidos registrados.');

  if (confirm('Excluir este cliente?')) {
    db.clients = db.clients.filter(c => c.id !== id);
    save();

    if (currentUser) {
      supabaseClient.from('clients').delete().eq('id', id)
        .then(({error}) => {
          if (error) toast('Erro ao excluir na nuvem: ' + error.message);
        });
    }
  }
};

$('clientForm').onsubmit = e => {
  e.preventDefault();

  const id = $('clientId').value;
  const c = {
    id:id || crypto.randomUUID(),
    name:$('clientName').value.trim(),
    phone:$('clientPhone').value.trim(),
    notes:$('clientNotes').value.trim()
  };

  if (id) db.clients = db.clients.map(x => x.id === id ? c : x);
  else db.clients.push(c);

  $('clientDialog').close();
  save();
  toast('Cliente salvo!');
};

function populateSelect() {
  $('orderClient').innerHTML = db.clients.map(c =>
    `<option value="${c.id}">${esc(c.name)}</option>`
  ).join('') || '<option value="">Cadastre um cliente primeiro</option>';
}

$('addOrder').onclick = () => {
  if (!db.clients.length) {
    toast('Cadastre um cliente primeiro.');
    go('clients');
    return;
  }

  $('orderForm').reset();
  populateSelect();
  $('orderQty').value = 1;
  $('orderDate').value = today();
  $('orderTotalPreview').textContent = money(0);
  $('orderDialog').showModal();
};

function preview() {
  $('orderTotalPreview').textContent = money(Number($('orderQty').value) * Number($('orderPrice').value));
}

$('orderQty').oninput = preview;
$('orderPrice').oninput = preview;

$('orderForm').onsubmit = e => {
  e.preventDefault();

  const qty = Number($('orderQty').value);
  const price = Number($('orderPrice').value);

  if (qty < 1 || price <= 0) return toast('Informe quantidade e valor válidos.');

  db.orders.push({
    id:crypto.randomUUID(),
    clientId:$('orderClient').value,
    description:$('orderDescription').value.trim(),
    qty,
    price,
    total:qty*price,
    date:$('orderDate').value,
    due:$('orderDue').value,
    payments:[]
  });

  $('orderDialog').close();
  save();
  toast('Pedido registrado!');
};

document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
  orderFilter = b.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('active', x === b));
  renderOrders();
});

window.openPayment = id => {
  const o = db.orders.find(x => x.id === id);

  $('paymentOrderId').value = id;
  $('paymentSummary').textContent = `${clientName(o.clientId)} · Saldo restante: ${money(balance(o))}`;
  $('paymentAmount').value = balance(o).toFixed(2);
  $('paymentAmount').max = balance(o);
  $('paymentDate').value = today();

  if ($('paymentReceipt')) $('paymentReceipt').value = '';

  $('paymentDialog').showModal();
};

window.openReceipt = async path => {
  if (!path || !supabaseClient) return toast('Comprovante indisponível.');

  try {
    const { data, error } = await supabaseClient.storage
      .from('hm-payment-receipts')
      .createSignedUrl(path, 300);

    if (error) throw error;

    window.open(data.signedUrl, '_blank', 'noopener');
  } catch (err) {
    toast('Não foi possível abrir o comprovante: ' + err.message);
  }
};

$('paymentForm').onsubmit = async e => {
  e.preventDefault();

  const o = db.orders.find(x => x.id === $('paymentOrderId').value);
  const amount = Number($('paymentAmount').value);
  const file = $('paymentReceipt')?.files?.[0] || null;

  if (!o || amount <= 0 || amount > balance(o) + 0.001) {
    return toast('Valor maior que o saldo ou inválido.');
  }

  let receiptPath = null;

  if (file) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

    if (!allowed.includes(file.type)) return toast('Envie JPG, PNG, WEBP ou PDF.');
    if (file.size > 10 * 1024 * 1024) return toast('O comprovante deve ter no máximo 10 MB.');
    if (!currentUser) return toast('Entre novamente para anexar o comprovante.');

    const ext = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    receiptPath = `${currentUser.id}/${o.id}/${crypto.randomUUID()}.${ext}`;
  }

  const payment = {
    id: crypto.randomUUID(),
    amount,
    date: $('paymentDate').value,
    method: $('paymentMethod').value,
    receipt_path: receiptPath
  };

  const submit = $('paymentForm').querySelector('button[type="submit"]');
  submit.disabled = true;

  try {
    if (file) {
      const { error } = await supabaseClient.storage
        .from('hm-payment-receipts')
        .upload(receiptPath, file, { contentType: file.type, upsert: false });

      if (error) throw error;
    }

    o.payments.push(payment);
    $('paymentDialog').close();
    $('paymentReceipt').value = '';

    save();

    toast(file ? 'Pagamento e comprovante registrados!' : 'Pagamento registrado!');
  } catch (err) {
    toast('Não foi possível registrar o pagamento: ' + err.message);
  } finally {
    submit.disabled = false;
  }
};

window.shareCharge = id => {
  const o = db.orders.find(x => x.id === id);
  const c = db.clients.find(x => x.id === o.clientId);

  if (!c?.phone) return toast('Cadastre o WhatsApp deste cliente.');

  const phone = c.phone.replace(/\D/g,'');
  const message = `Olá, ${c.name}! 😊 Passando para lembrar do pagamento do seu pedido na HM BRINDES (${o.description}). Valor total: ${money(o.total)}. Já recebido: ${money(paid(o))}. Saldo pendente: ${money(balance(o))}. Obrigado!`;

  location.href = `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`;
};

function download(name, data) {
  const blob = new Blob([data], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function backup() {
  download('backup-hm-brindes-' + today() + '.json', JSON.stringify(db, null, 2));
  toast('Backup exportado!');
}

$('exportBtn').onclick = backup;
$('backupBtn').onclick = backup;

$('importFile').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const x = JSON.parse(reader.result);

      if (!Array.isArray(x.clients) || !Array.isArray(x.orders)) throw Error();

      if (confirm('Importar este backup? Os dados atuais deste aparelho serão substituídos.')) {
        db = x;
        save();
        toast('Backup restaurado!');
      }
    } catch {
      toast('Arquivo de backup inválido.');
    }
  };

  reader.readAsText(f);
  e.target.value = '';
};

$('clearBtn').onclick = () => {
  if (confirm('Tem certeza? Todos os clientes, pedidos e pagamentos serão apagados deste aparelho.')) {
    db = {clients:[], orders:[]};
    save();
    toast('Dados locais apagados.');
  }
};

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('./service-worker.js').catch(() => {})
  );
}

async function boot() {
  if (!supabaseClient) {
    showLogin();
    loginMessage('Falha ao carregar a conexão. Confira supabase-client.js.', true);
    return;
  }

  const {data:{session}, error} = await supabaseClient.auth.getSession();

  if (error) {
    showLogin();
    loginMessage('Não foi possível verificar sua sessão: ' + error.message, true);
    return;
  }

  if (window.location.hash.includes('type=recovery')) {
    $('loginScreen').hidden = true;
    $('appShell').hidden = true;
    $('passwordRecoveryScreen').hidden = false;
  } else if (session?.user) {
    try {
      await startUserSession(session.user);
    } catch (err) {
      showLogin();
      loginMessage('Erro ao carregar os dados da nuvem: ' + err.message, true);
    }
  } else {
    showLogin();
  }

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') showLogin();

    if (event === 'PASSWORD_RECOVERY') {
      $('loginScreen').hidden = true;
      $('appShell').hidden = true;
      $('passwordRecoveryScreen').hidden = false;
    }
  });
}

render();

boot().catch(err => {
  console.error(err);
  showLogin();
  loginMessage('Erro ao iniciar o aplicativo: ' + err.message, true);
});
