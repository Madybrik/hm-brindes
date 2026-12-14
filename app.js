const $=id=>document.getElementById(id);
const KEY='hmbrindes_data_v1';
let db=JSON.parse(localStorage.getItem(KEY)||'{"clients":[],"orders":[]}');
let orderFilter='all';
const money=n=>(Number(n)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const today=()=>new Date().toISOString().slice(0,10);
const save=()=>{localStorage.setItem(KEY,JSON.stringify(db));render()};
const paid=o=>(o.payments||[]).reduce((s,p)=>s+Number(p.amount),0);
const balance=o=>Math.max(0,Number(o.total)-paid(o));
const clientName=id=>db.clients.find(c=>c.id===id)?.name||'Cliente removido';
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2200)}
function go(tab){document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===tab));document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab))}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function render(){
 const sold=db.orders.reduce((s,o)=>s+Number(o.total),0),received=db.orders.reduce((s,o)=>s+paid(o),0);
 $('totalOpen').textContent=money(sold-received);$('totalPaid').textContent=money(received);$('totalClients').textContent=db.clients.length;$('totalOrders').textContent=db.orders.length;
 $('reportSold').textContent=money(sold);$('reportReceived').textContent=money(received);$('reportPending').textContent=money(sold-received);
 renderClients();renderOrders();renderRecent();
}
function renderClients(){
 const q=$('clientSearch').value.toLowerCase();
 const arr=db.clients.filter(c=>(c.name+' '+(c.phone||'')).toLowerCase().includes(q));
 $('clientList').className='list'+(arr.length?'':' empty');
 $('clientList').innerHTML=arr.length?arr.map(c=>`<div class="item"><div><b>${esc(c.name)}</b><small>${esc(c.phone||'Sem telefone')} · ${db.orders.filter(o=>o.clientId===c.id).length} pedido(s)</small></div><div class="item-actions"><button class="text-btn" onclick="editClient('${c.id}')">Editar</button><button class="text-btn" onclick="deleteClient('${c.id}')">Excluir</button></div></div>`).join():'Nenhum cliente encontrado.';
}
function renderOrders(){
 let arr=[...db.orders].reverse().filter(o=>orderFilter==='all'||(orderFilter==='paid'?balance(o)===0:balance(o)>0));
 $('orderList').className='list'+(arr.length?'':' empty');
 $('orderList').innerHTML=arr.length?arr.map(o=>`<div class="item"><div><b>${esc(clientName(o.clientId))}</b><small>${esc(o.description)} · ${o.qty} un. · ${dateBR(o.date)}</small><small>${paid(o)>0?'Recebido '+money(paid(o))+' · ':''}Saldo ${money(balance(o))}</small></div><div class="item-actions"><span class="amount">${money(o.total)}</span><span class="pill ${balance(o)===0?'paid':''}">${balance(o)===0?'Pago':'Pendente'}</span>${balance(o)>0?`<button class="text-btn" onclick="openPayment('${o.id}')">Receber</button>`:''}<button class="text-btn" onclick="shareCharge('${o.id}')">Cobrar</button></div></div>`).join():'Nenhum pedido nesta lista.';
}
function renderRecent(){const arr=[...db.orders].reverse().slice(0,3);$('recentOrders').className='list'+(arr.length?'':' empty');$('recentOrders').innerHTML=arr.length?arr.map(o=>`<div class="item"><div><b>${esc(clientName(o.clientId))}</b><small>${esc(o.description)}</small></div><div class="item-actions"><span class="amount">${money(o.total)}</span><span class="pill ${balance(o)===0?'paid':''}">${balance(o)===0?'Pago':'Pendente'}</span></div></div>`).join():'Seus pedidos aparecerão aqui.'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dateBR(s){return s?new Date(s+'T12:00:00').toLocaleDateString('pt-BR'):'Sem data'}
$('clientSearch').oninput=renderClients;
$('addClient').onclick=()=>{ $('clientForm').reset();$('clientId').value='';$('clientDialog').showModal()};
window.editClient=id=>{const c=db.clients.find(x=>x.id===id);if(!c)return;$('clientId').value=id;$('clientName').value=c.name;$('clientPhone').value=c.phone||'';$('clientNotes').value=c.notes||'';$('clientDialog').showModal()};
window.deleteClient=id=>{if(db.orders.some(o=>o.clientId===id)){toast('Este cliente possui pedidos registrados.');return}if(confirm('Excluir este cliente?')){db.clients=db.clients.filter(c=>c.id!==id);save()}};
$('clientForm').onsubmit=e=>{e.preventDefault();const id=$('clientId').value;const c={id:id||crypto.randomUUID(),name:$('clientName').value.trim(),phone:$('clientPhone').value.trim(),notes:$('clientNotes').value.trim()};if(id)db.clients=db.clients.map(x=>x.id===id?c:x);else db.clients.push(c);$('clientDialog').close();save();toast('Cliente salvo!')};
function populateSelect(){ $('orderClient').innerHTML=db.clients.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join()||'<option value="">Cadastre um cliente primeiro</option>'}
$('addOrder').onclick=()=>{if(!db.clients.length){toast('Cadastre um cliente primeiro.');go('clients');return}$('orderForm').reset();populateSelect();$('orderQty').value=1;$('orderDate').value=today();$('orderTotalPreview').textContent=money(0);$('orderDialog').showModal()};
function preview(){ $('orderTotalPreview').textContent=money(Number($('orderQty').value)*Number($('orderPrice').value))}
$('orderQty').oninput=preview;$('orderPrice').oninput=preview;
$('orderForm').onsubmit=e=>{e.preventDefault();const qty=Number($('orderQty').value),price=Number($('orderPrice').value);if(qty<1||price<=0){toast('Informe quantidade e valor válidos.');return}db.orders.push({id:crypto.randomUUID(),clientId:$('orderClient').value,description:$('orderDescription').value.trim(),qty,price,total:qty*price,date:$('orderDate').value,due:$('orderDue').value,payments:[]});$('orderDialog').close();save();toast('Pedido registrado!')};
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{orderFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderOrders()});
window.openPayment=id=>{const o=db.orders.find(x=>x.id===id);$('paymentOrderId').value=id;$('paymentSummary').textContent=`${clientName(o.clientId)} · Saldo restante: ${money(balance(o))}`;$('paymentAmount').value=balance(o).toFixed(2);$('paymentAmount').max=balance(o);$('paymentDate').value=today();$('paymentDialog').showModal()};
$('paymentForm').onsubmit=e=>{e.preventDefault();const o=db.orders.find(x=>x.id===$('paymentOrderId').value),amount=Number($('paymentAmount').value);if(amount<=0||amount>balance(o)+0.001){toast('Valor maior que o saldo ou inválido.');return}o.payments.push({id:crypto.randomUUID(),amount,date:$('paymentDate').value,method:$('paymentMethod').value});$('paymentDialog').close();save();toast('Pagamento registrado!')};
window.shareCharge=id=>{const o=db.orders.find(x=>x.id===id),c=db.clients.find(x=>x.id===o.clientId);if(!c?.phone){toast('Cadastre o WhatsApp deste cliente.');return}const phone=c.phone.replace(/\D/g,'');const text=`Olá, ${c.name}! 😊 Passando para lembrar do pagamento do seu pedido na HM BRINDES (${o.description}). Valor total: ${money(o.total)}. Já recebido: ${money(paid(o))}. Saldo pendente: ${money(balance(o))}. Obrigado!`;location.href=`https://wa.me/55${phone}?text=${encodeURIComponent(text)}`};
function download(name,data){const blob=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
function backup(){download('backup-hm-brindes-'+today()+'.json',JSON.stringify(db,null,2));toast('Backup exportado!')}
$('exportBtn').onclick=backup;$('backupBtn').onclick=backup;
$('importFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const x=JSON.parse(r.result);if(!Array.isArray(x.clients)||!Array.isArray(x.orders))throw Error();if(confirm('Importar este backup? Os dados atuais serão substituídos.')){db=x;save();toast('Backup restaurado!')}}catch{toast('Arquivo de backup inválido.')}};r.readAsText(f);e.target.value=''};
$('clearBtn').onclick=()=>{if(confirm('Tem certeza? Todos os clientes, pedidos e pagamentos serão apagados deste aparelho.')){db={clients:[],orders:[]};save();toast('Dados apagados.')}};
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
render();
