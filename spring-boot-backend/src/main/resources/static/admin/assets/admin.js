// Hộp xác nhận cho thao tác nguy hiểm: <form data-confirm="Nội dung hỏi">.
// Viết thành file riêng (không dùng JS nội tuyến) vì trang Admin dùng Content-Security-Policy chặt.
document.addEventListener('submit', function (event) {
  var message = event.target && event.target.getAttribute && event.target.getAttribute('data-confirm');
  if (message && !window.confirm(message)) {
    event.preventDefault();
  }
});


// Trang đăng nhập: hiện/ẩn mật khẩu, cảnh báo Caps Lock, kiểm tra ô trống và chống bấm gửi hai lần.
document.addEventListener('DOMContentLoaded', function () {
  var form = document.getElementById('login-form');
  if (!form) return;
  var email = document.getElementById('email');
  var password = document.getElementById('password');
  var toggle = document.getElementById('toggle-password');
  var caps = document.getElementById('caps-warning');
  var submit = document.getElementById('login-submit');

  function setError(input, errorId, show) {
    var el = document.getElementById(errorId);
    if (el) el.hidden = !show;
    input.setAttribute('aria-invalid', show ? 'true' : 'false');
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      var show = password.type === 'password';
      password.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Ẩn' : 'Hiện';
      toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
      password.focus();
    });
  }

  function checkCaps(event) {
    if (caps && event.getModifierState) caps.hidden = !event.getModifierState('CapsLock');
  }
  password.addEventListener('keydown', checkCaps);
  password.addEventListener('keyup', checkCaps);
  password.addEventListener('blur', function () { if (caps) caps.hidden = true; });

  email.addEventListener('input', function () { setError(email, 'email-error', false); });
  password.addEventListener('input', function () { setError(password, 'password-error', false); });

  form.addEventListener('submit', function (event) {
    var emailOk = email.value.trim() !== '' && email.checkValidity();
    var passwordOk = password.value !== '';
    setError(email, 'email-error', !emailOk);
    setError(password, 'password-error', !passwordOk);
    if (!emailOk || !passwordOk) {
      event.preventDefault();
      (emailOk ? password : email).focus();
      return;
    }
    submit.disabled = true;
    submit.textContent = 'Đang đăng nhập…';
  });
});
