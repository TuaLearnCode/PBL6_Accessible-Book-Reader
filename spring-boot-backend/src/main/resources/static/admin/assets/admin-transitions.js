// Chọn hướng hiệu ứng chuyển tab (kiểu "Page side-by-side" của transitions.dev) cho View Transitions giữa các trang.
// Sang tab bên phải -> nội dung trượt từ phải vào ("forward"); sang tab bên trái -> trượt từ trái vào ("backward").
// File nạp không defer trong <head> để kịp đăng ký "pagereveal" trước lần vẽ đầu tiên.
// Trình duyệt không hỗ trợ thì các sự kiện này không bao giờ chạy, trang vẫn hoạt động bình thường.
(function () {
  var KEY = 'admin-vt-direction';

  // Tab ứng với một đường dẫn: tab có href dài nhất là tiền tố của đường dẫn (vd. /admin/users/12 -> "Người dùng").
  function tabIndexFor(pathname) {
    var links = document.querySelectorAll('#admin-nav a[data-nav-index]');
    var best = -1, bestLen = -1;
    for (var i = 0; i < links.length; i++) {
      var p = new URL(links[i].href, location.href).pathname.replace(/\/$/, '');
      var target = pathname.replace(/\/$/, '');
      if ((target === p || target.indexOf(p + '/') === 0) && p.length > bestLen) {
        best = Number(links[i].getAttribute('data-nav-index'));
        bestLen = p.length;
      }
    }
    return best;
  }

  // Trang cũ, ngay trước khi rời đi: so vị trí tab hiện tại với tab đích.
  window.addEventListener('pageswap', function (event) {
    try {
      var entry = event.activation && event.activation.entry;
      if (!event.viewTransition || !entry || !entry.url) return;
      var from = tabIndexFor(location.pathname);
      var to = tabIndexFor(new URL(entry.url).pathname);
      var direction = (from >= 0 && to >= 0 && to < from) ? 'backward' : 'forward';
      sessionStorage.setItem(KEY, direction);
      event.viewTransition.types.add(direction);
    } catch (e) { /* bỏ qua: chỉ ảnh hưởng hướng hiệu ứng */ }
  });

  // Trang mới, trước lần vẽ đầu tiên: dùng lại hướng đã chọn.
  window.addEventListener('pagereveal', function (event) {
    try {
      var direction = sessionStorage.getItem(KEY);
      sessionStorage.removeItem(KEY);
      if (event.viewTransition && direction) event.viewTransition.types.add(direction);
    } catch (e) { /* bỏ qua */ }
  });
})();
