// 万刊网总站 — 加载刊物列表
(function() {
  var list = document.getElementById('pub-list');
  if (!list) return;

  fetch('publications.json')
    .then(function(r) { return r.json(); })
    .then(function(pubs) {
      if (!pubs || pubs.length === 0) {
        list.innerHTML = '<p class="loading">暂无刊物。快来创建第一个刊物吧！</p>';
        return;
      }
      list.innerHTML = pubs.map(function(p) {
        var tags = (p.tags || []).map(function(t) {
          return '<span class="pub-tag">' + escapeHtml(t) + '</span>';
        }).join('');
        return '<article class="pub-card">' +
          '<h3><a href="' + p.url + '" target="_blank">' + escapeHtml(p.name) + '</a></h3>' +
          '<p class="pub-desc">' + escapeHtml(p.description || '') + '</p>' +
          '<div class="pub-tags">' + tags + '</div>' +
          '<div class="pub-meta">' +
            '<span>主编: ' + escapeHtml(p.owner || '') + '</span>' +
            '<span>创建: ' + escapeHtml(p.createdAt || '') + '</span>' +
          '</div>' +
          '<div class="pub-links">' +
            '<a href="' + p.url + '" target="_blank">访问刊物</a>' +
            '<a href="' + p.rss + '" target="_blank">RSS</a>' +
            '<a href="' + p.repo + '" target="_blank">GitHub</a>' +
          '</div>' +
        '</article>';
      }).join('');
    })
    .catch(function(e) {
      list.innerHTML = '<p class="loading">加载失败: ' + e.message + '</p>';
    });

  function escapeHtml(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }
})();
