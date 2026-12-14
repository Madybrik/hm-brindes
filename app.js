
// ==========================================
// RECUPERAÇÃO E CADASTRO DE NOVA SENHA
// ==========================================

function showPasswordRecovery() {
  $('loginScreen').hidden = true;
  $('appShell').hidden = true;
  $('passwordRecoveryScreen').hidden = false;
}

function hidePasswordRecovery() {
  $('passwordRecoveryScreen').hidden = true;
}

$('passwordRecoveryForm').onsubmit = async e => {
  e.preventDefault();

  const password = $('newPassword').value;
  const confirmation = $('confirmPassword').value;
  const message = $('recoveryMessage');
  const button = $('passwordRecoveryForm').querySelector('button[type="submit"]');

  if (password.length < 8) {
    message.textContent = 'A senha precisa ter pelo menos 8 caracteres.';
    return;
  }

  if (password !== confirmation) {
    message.textContent = 'As senhas não são iguais.';
    return;
  }

  button.disabled = true;
  button.textContent = 'Salvando senha...';
  message.textContent = 'Atualizando sua senha...';

  try {
    const { data, error } = await supabaseClient.auth.updateUser({
      password: password
    });

    if (error) throw error;

    $('newPassword').value = '';
    $('confirmPassword').value = '';

    message.textContent = 'Senha atualizada com sucesso! Entrando no aplicativo...';

    history.replaceState(null, '', location.pathname);

    hidePasswordRecovery();

    const user = data.user;

    if (user) {
      await startUserSession(user);
    } else {
      showLogin();
      toast('Senha alterada! Entre com sua nova senha.');
    }

  } catch (error) {
    message.textContent = 'Não foi possível alterar a senha: ' + error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Salvar nova senha';
  }
};

// Reconhece o retorno do e-mail de recuperação
supabaseClient.auth.onAuthStateChange((event, session) => {
  const recoveryLink = location.hash.includes('type=recovery');

  if (event === 'PASSWORD_RECOVERY' || recoveryLink) {
    showPasswordRecovery();
  }
});

// Verifica se a página foi aberta pelo link de recuperação
if (location.hash.includes('type=recovery')) {
  showPasswordRecovery();
}
