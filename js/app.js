/**
 * 万刊网 — 前端 SPA
 * 基于 hash 路由，调用 api.php 后端
 */

const API = 'api.php';
let currentUser = null;

// ============ API 调用 ============
async function api(action, options = {}) {
  const url = options.query ? `${API}?action=${action}&${new URLSearchParams(options.query)}` : `${API}?action=${action}`;
  const fetchOpts = { method: options.method || 'GET', credentials: 'same-origin' };
  if (options.body) {
    fetchOpts.headers = { 'Content-Type': 'application/json' };
    fetchOpts.body = JSON.stringify(options.body);
  }
  const res = await fetch(url, fetchOpts);
  const data = await res.json().catch(() => ({ error: '服务器响应异常' }));
  if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ============ 路由 ============
function navigate(hash) {
  window.location.hash = hash;
}

function getRoute() {
  const hash = window.location.hash.slice(1) || '/';
  const parts = hash.split('/').filter(Boolean);
  return parts;
}

async function router() {
  const parts = getRoute();
  const main = document.getElementById('app');

  try {
    if (parts.length === 0) {
      await renderHome(main);
    } else if (parts[0] === 'login') {
      await renderLogin(main);
    } else if (parts[0] === 'register') {
      await renderRegister(main);
    } else if (parts[0] === 'create') {
      await renderCreate(main);
    } else if (parts[0] === 'rules') {
      await renderRules(main);
    } else if (parts[0] === 'about') {
      await renderAbout(main);
    } else if (parts[0] === 'pub' && parts.length >= 2) {
      const slug = parts[1];
      if (parts.length === 2) {
        await renderPub(main, slug);
      } else if (parts[2] === 'submit') {
        await renderSubmit(main, slug);
      } else if (parts[2] === 'manage') {
        await renderManage(main, slug);
      } else if (parts[2] === 'article' && parts[3]) {
        await renderArticle(main, slug, parts[3]);
      } else if (parts[2] === 'issue' && parts[3]) {
        await renderIssue(main, slug, parts[3]);
      } else if (parts[2] === 'feed') {
        window.location.href = `${API}?action=feed&slug=${slug}`;
      } else {
        await renderPub(main, slug);
      }
    } else if (parts[0] === 'profile' && parts[1]) {
      await renderProfile(main, parts[1]);
    } else {
      main.innerHTML = '<div class="empty"><div class="icon">404</div><p>页面不存在</p><p class="mt-2"><a href="#/">返回首页</a></p></div>';
    }
  } catch (err) {
    main.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }

  window.scrollTo(0, 0);
}

// ============ 初始化 ============
async function init() {
  try {
    const data = await api('me');
    currentUser = data.user;
  } catch {
    currentUser = null;
  }
  renderNavbar();
  await router();
}

window.addEventListener('hashchange', async () => {
  renderNavbar();
  await router();
});

// ============ Navbar ============
function renderNavbar() {
  const nav = document.getElementById('navbar');
  if (currentUser) {
    nav.innerHTML = `
      <div class="navbar">
        <div class="navbar-inner">
          <a class="navbar-brand" href="#/"><span class="logo">📚</span> 万刊网</a>
          <div class="navbar-links">
            <a href="#/">首页</a>
            <a href="#/create">创建刊物</a>
            <a href="#/rules">平台规则</a>
            <a href="#/about">关于</a>
            <div class="navbar-user">
              <a href="#/profile/${currentUser.username}">
                <div class="avatar">${currentUser.username[0].toUpperCase()}</div>
              </a>
              <button class="btn btn-sm" onclick="logout()">退出</button>
            </div>
          </div>
        </div>
      </div>`;
  } else {
    nav.innerHTML = `
      <div class="navbar">
        <div class="navbar-inner">
          <a class="navbar-brand" href="#/"><span class="logo">📚</span> 万刊网</a>
          <div class="navbar-links">
            <a href="#/">首页</a>
            <a href="#/rules">平台规则</a>
            <a href="#/about">关于</a>
            <a href="#/login">登录</a>
            <a href="#/register"><button class="btn btn-sm btn-primary">注册</button></a>
          </div>
        </div>
      </div>`;
  }
}

async function logout() {
  await api('logout', { method: 'POST' });
  currentUser = null;
  renderNavbar();
  navigate('/');
}

// ============ 页面：首页 ============
async function renderHome(main) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';

  const [pubData, stats] = await Promise.all([
    api('publications'),
    api('stats').catch(() => ({ publications: 0, articles: 0, published: 0, users: 0, issues: 0 }))
  ]);

  const pubs = pubData.publications || [];
  let pubCards = pubs.length ? pubs.map(p => `
    <div class="card">
      <div class="card-title"><a href="#/pub/${p.slug}">${escapeHtml(p.name)}</a></div>
      <div class="card-meta">
        <span>主编: ${escapeHtml(p.owner_name)}</span>
        <span>${p.article_count} 篇投稿</span>
        <span>${p.published_count} 篇已发</span>
        <span>${formatDate(p.created_at)} 创建</span>
      </div>
      ${p.description ? `<div class="card-desc">${escapeHtml(p.description)}</div>` : ''}
      ${p.tags ? `<div class="mt-1">${p.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join(' ')}</div>` : ''}
    </div>`).join('') : `
    <div class="empty" style="grid-column:1/-1">
      <div class="icon">📝</div>
      <p>还没有刊物，成为第一个创建者吧！</p>
      <a href="#/create"><button class="btn btn-primary mt-2">创建刊物</button></a>
    </div>`;

  main.innerHTML = `
    <div class="hero">
      <h1>万刊网</h1>
      <p>独立的刊物发布平台 — 任何人都可以创建刊物，任何人都可以投稿，不依附于任何组织。</p>
      <div class="flex" style="justify-content:center;gap:12px">
        <a href="#/create"><button class="btn btn-primary btn-lg">创建刊物</button></a>
        <a href="#/rules"><button class="btn btn-lg">平台规则</button></a>
      </div>
      <div class="hero-stats">
        <div class="hero-stat"><div class="num">${stats.publications}</div><div class="label">刊物</div></div>
        <div class="hero-stat"><div class="num">${stats.articles}</div><div class="label">投稿</div></div>
        <div class="hero-stat"><div class="num">${stats.published}</div><div class="label">已发表</div></div>
        <div class="hero-stat"><div class="num">${stats.users}</div><div class="label">用户</div></div>
        <div class="hero-stat"><div class="num">${stats.issues}</div><div class="label">期刊</div></div>
      </div>
    </div>
    <div class="container">
      <div class="section">
        <div class="section-header">
          <h2>全部刊物</h2>
          <a href="#/create">+ 创建新刊物</a>
        </div>
        <div class="grid grid-2">${pubCards}</div>
      </div>
      <div class="section">
        <div class="section-header"><h2>平台机制</h2></div>
        <div class="grid grid-2">
          <div class="card">
            <div class="card-title">📝 投稿</div>
            <div class="card-desc">任何注册用户都可以向任意刊物投稿，支持 Markdown 格式编写正文，提交后进入待审状态。</div>
          </div>
          <div class="card">
            <div class="card-title">🔍 审稿</div>
            <div class="card-desc">刊物主编对投稿进行审阅，可标记为：待审、返修、录用、拒稿。审稿意见公开透明。</div>
          </div>
          <div class="card">
            <div class="card-title">📖 发刊</div>
            <div class="card-desc">主编将录用的文章编入期刊发表，每期刊包含多篇已录用的文章，发表后对全站可见。</div>
          </div>
          <div class="card">
            <div class="card-title">📡 订阅</div>
            <div class="card-desc">注册用户可订阅感兴趣的刊物，每个刊物提供 RSS 订阅源，及时获取最新发表的文章。</div>
          </div>
        </div>
      </div>
    </div>`;
}

// ============ 页面：登录 ============
async function renderLogin(main) {
  if (currentUser) { navigate('/'); return; }
  main.innerHTML = `
    <div class="container" style="max-width:400px">
      <div class="card">
        <h2 style="margin-bottom:16px">登录</h2>
        <form onsubmit="handleLogin(event)">
          <div class="form-group">
            <label>邮箱</label>
            <input type="email" id="login-email" required placeholder="请输入注册邮箱">
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" id="login-password" required>
          </div>
          <div id="login-error"></div>
          <button type="submit" class="btn btn-primary" style="width:100%">登录</button>
        </form>
        <p class="text-center text-muted mt-2">还没有账号？<a href="#/register">注册</a></p>
      </div>
    </div>`;
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  try {
    const data = await api('login', { method: 'POST', body: { email, password } });
    currentUser = data.user;
    renderNavbar();
    navigate('/');
  } catch (err) {
    document.getElementById('login-error').innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ============ 页面：注册 ============
async function renderRegister(main) {
  if (currentUser) { navigate('/'); return; }
  main.innerHTML = `
    <div class="container" style="max-width:400px">
      <div class="card">
        <h2 style="margin-bottom:16px">注册</h2>
        <form onsubmit="handleRegister(event)">
          <div class="form-group">
            <label>用户名</label>
            <input type="text" id="reg-username" required minlength="2">
            <div class="form-hint">至少2个字符，登录时使用邮箱</div>
          </div>
          <div class="form-group">
            <label>邮箱 *</label>
            <input type="email" id="reg-email" required placeholder="必填，用于登录">
            <div class="form-hint">邮箱将用于登录，请填写有效邮箱</div>
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" id="reg-password" required minlength="6">
            <div class="form-hint">至少6个字符</div>
          </div>
          <div id="reg-error"></div>
          <button type="submit" class="btn btn-primary" style="width:100%">注册</button>
        </form>
        <p class="text-center text-muted mt-2">已有账号？<a href="#/login">登录</a></p>
      </div>
    </div>`;
}

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-username').value;
  const password = document.getElementById('reg-password').value;
  const email = document.getElementById('reg-email').value;
  try {
    const data = await api('register', { method: 'POST', body: { username, password, email } });
    currentUser = data.user;
    renderNavbar();
    navigate('/');
  } catch (err) {
    document.getElementById('reg-error').innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ============ 页面：创建刊物 ============
async function renderCreate(main) {
  if (!currentUser) { navigate('/login'); return; }
  main.innerHTML = `
    <div class="container" style="max-width:600px">
      <h2 style="margin-bottom:16px">创建刊物</h2>
      <div class="card">
        <form onsubmit="handleCreate(event)">
          <div class="form-group">
            <label>刊物名称 *</label>
            <input type="text" id="pub-name" required minlength="2" placeholder="如：文学评论">
          </div>
          <div class="form-group">
            <label>刊物简介</label>
            <textarea id="pub-desc" placeholder="描述刊物的定位、方向和范围..."></textarea>
          </div>
          <div class="form-group">
            <label>标签（逗号分隔）</label>
            <input type="text" id="pub-tags" placeholder="如：文学, 评论, 当代">
          </div>
          <div id="create-error"></div>
          <button type="submit" class="btn btn-primary">创建刊物</button>
        </form>
      </div>
    </div>`;
}

async function handleCreate(e) {
  e.preventDefault();
  const name = document.getElementById('pub-name').value;
  const description = document.getElementById('pub-desc').value;
  const tags = document.getElementById('pub-tags').value;
  try {
    const data = await api('publications', { method: 'POST', body: { name, description, tags } });
    navigate('/pub/' + data.publication.slug);
  } catch (err) {
    document.getElementById('create-error').innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ============ 页面：刊物主页 ============
async function renderPub(main, slug) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';
  const data = await api('publication', { query: { slug } });
  const pub = data.publication;
  const articles = data.articles || [];
  const issues = data.issues || [];
  const isOwner = currentUser && currentUser.id == pub.owner_id;
  const subbed = currentUser ? false : false; // TODO: check subscription

  const published = articles.filter(a => a.status === 'published');
  const pending = articles.filter(a => a.status === 'pending');
  const accepted = articles.filter(a => a.status === 'accepted');
  const revised = articles.filter(a => a.status === 'revise');
  const rejected = articles.filter(a => a.status === 'rejected');

  let issueHtml = issues.length ? issues.map(i => `
    <div class="card">
      <div class="card-title"><a href="#/pub/${slug}/issue/${i.issue_number}">第 ${i.issue_number} 期</a></div>
      ${i.title ? `<div class="card-desc">${escapeHtml(i.title)}</div>` : ''}
      <div class="card-meta"><span>${formatDate(i.published_at)} 发刊</span></div>
    </div>`).join('') : '<p class="text-muted">暂无期刊</p>';

  let articleHtml = published.length ? published.map(a => `
    <div class="card">
      <div class="card-title"><a href="#/pub/${slug}/article/${a.id}">${escapeHtml(a.title)}</a></div>
      <div class="card-meta">
        <span>作者: ${escapeHtml(a.author)}</span>
        <span>${formatDate(a.created_at)}</span>
        ${a.tags ? a.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('') : ''}
      </div>
      ${a.abstract ? `<div class="card-desc">${escapeHtml(a.abstract)}</div>` : ''}
    </div>`).join('') : '<p class="text-muted">暂无已发表文章</p>';

  main.innerHTML = `
    <div class="container">
      <div class="section">
        <div class="flex-between mb-2">
          <h1>${escapeHtml(pub.name)}</h1>
          <div class="flex gap-1">
            <a href="${API}?action=feed&slug=${slug}"><button class="btn btn-sm">RSS</button></a>
            ${currentUser ? `<button class="btn btn-sm" onclick="toggleSub('${slug}')">订阅</button>` : ''}
            ${currentUser ? `<a href="#/pub/${slug}/submit"><button class="btn btn-sm btn-primary">投稿</button></a>` : ''}
            ${isOwner ? `<a href="#/pub/${slug}/manage"><button class="btn btn-sm">管理审稿</button></a>` : ''}
          </div>
        </div>
        ${pub.description ? `<p class="text-muted mb-2">${escapeHtml(pub.description)}</p>` : ''}
        <div class="card-meta">
          <span>主编: <a href="#/profile/${escapeHtml(pub.owner_name)}">${escapeHtml(pub.owner_name)}</a></span>
          <span>${formatDate(pub.created_at)} 创建</span>
          ${pub.tags ? pub.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('') : ''}
        </div>
      </div>

      ${isOwner && (pending.length > 0 || accepted.length > 0) ? `
      <div class="alert alert-warning">
        <strong>主编提醒：</strong>
        ${pending.length} 篇待审、${accepted.length} 篇待发刊
        <a href="#/pub/${slug}/manage">前往管理 →</a>
      </div>` : ''}

      <div class="section">
        <div class="section-header"><h2>期刊</h2></div>
        ${issueHtml}
      </div>

      <div class="section">
        <div class="section-header"><h2>已发表文章</h2></div>
        ${articleHtml}
      </div>
    </div>`;
}

async function toggleSub(slug) {
  try {
    await api('subscribe', { method: 'POST', body: { pubSlug: slug } });
    alert('订阅成功！');
  } catch (err) {
    alert(err.message);
  }
}

// ============ 页面：投稿 ============
async function renderSubmit(main, slug) {
  if (!currentUser) { navigate('/login'); return; }
  main.innerHTML = `
    <div class="container">
      <h2 style="margin-bottom:16px">投稿</h2>
      <div class="card">
        <form onsubmit="handleSubmit(event, '${slug}')">
          <div class="form-group">
            <label>文章标题 *</label>
            <input type="text" id="sub-title" required minlength="2">
          </div>
          <div class="form-group">
            <label>作者署名</label>
            <input type="text" id="sub-author" value="${escapeHtml(currentUser.username)}">
          </div>
          <div class="form-group">
            <label>联系邮箱</label>
            <input type="email" id="sub-email" value="${escapeHtml(currentUser.email || '')}">
          </div>
          <div class="form-group">
            <label>摘要</label>
            <textarea id="sub-abstract" rows="3" placeholder="简短描述文章内容..."></textarea>
          </div>
          <div class="form-group">
            <label>标签（逗号分隔）</label>
            <input type="text" id="sub-tags" placeholder="如：评论, 当代文学">
          </div>
          <div class="form-group">
            <label>正文（Markdown 格式）*</label>
            <div class="editor-wrap">
              <textarea id="sub-body" required minlength="10" placeholder="在此输入 Markdown 正文..." style="min-height:400px;font-family:'SF Mono',Consolas,monospace;font-size:13px;line-height:1.6" oninput="updatePreview()"></textarea>
              <div class="editor-preview md-body" id="preview"></div>
            </div>
            <div class="form-hint">支持 Markdown 语法：# 标题、**粗体**、*斜体*、> 引用、- 列表、\`代码\`、[链接](url)</div>
          </div>
          <div id="submit-error"></div>
          <button type="submit" class="btn btn-primary">提交投稿</button>
          <a href="#/pub/${slug}"><button type="button" class="btn">取消</button></a>
        </form>
      </div>
    </div>`;
}

function updatePreview() {
  const md = document.getElementById('sub-body').value;
  document.getElementById('preview').innerHTML = Markdown.render(md);
}

async function handleSubmit(e, slug) {
  e.preventDefault();
  try {
    const data = await api('submit', { method: 'POST', body: {
      pubSlug: slug,
      title: document.getElementById('sub-title').value,
      author: document.getElementById('sub-author').value,
      authorEmail: document.getElementById('sub-email').value,
      abstract: document.getElementById('sub-abstract').value,
      tags: document.getElementById('sub-tags').value,
      body: document.getElementById('sub-body').value
    }});
    alert('投稿成功！等待主编审阅。');
    navigate('/pub/' + slug);
  } catch (err) {
    document.getElementById('submit-error').innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ============ 页面：管理审稿 ============
async function renderManage(main, slug) {
  if (!currentUser) { navigate('/login'); return; }
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';
  const data = await api('publication', { query: { slug } });
  const pub = data.publication;
  if (pub.owner_id != currentUser.id) {
    main.innerHTML = '<div class="alert alert-error">只有刊物主编可以管理</div>';
    return;
  }
  const articles = data.articles || [];

  const byStatus = {
    pending: articles.filter(a => a.status === 'pending'),
    revise: articles.filter(a => a.status === 'revise'),
    accepted: articles.filter(a => a.status === 'accepted'),
    rejected: articles.filter(a => a.status === 'rejected'),
    published: articles.filter(a => a.status === 'published')
  };

  function articleCard(a) {
    return `
      <div class="card">
        <div class="card-title">${escapeHtml(a.title)}</div>
        <div class="card-meta">
          <span>作者: ${escapeHtml(a.author)}</span>
          <span>${formatDate(a.created_at)}</span>
          <span class="badge badge-${a.status}">${statusLabel(a.status)}</span>
        </div>
        ${a.abstract ? `<div class="card-desc">${escapeHtml(a.abstract)}</div>` : ''}
        ${a.review_comment ? `<div class="alert alert-info mt-1">审稿意见: ${escapeHtml(a.review_comment)}</div>` : ''}
        <div class="mt-1 flex gap-1">
          <a href="#/pub/${slug}/article/${a.id}"><button class="btn btn-sm">查看全文</button></a>
          ${a.status === 'pending' || a.status === 'revise' ? `
            <button class="btn btn-sm" onclick="reviewAction(${a.id}, 'accept', '${slug}')">录用</button>
            <button class="btn btn-sm" onclick="reviewAction(${a.id}, 'revise', '${slug}')">返修</button>
            <button class="btn btn-sm btn-danger" onclick="reviewAction(${a.id}, 'reject', '${slug}')">拒稿</button>
          ` : ''}
        </div>
      </div>`;
  }

  main.innerHTML = `
    <div class="container">
      <div class="flex-between mb-2">
        <h1>管理 — ${escapeHtml(pub.name)}</h1>
        <a href="#/pub/${slug}"><button class="btn btn-sm">返回刊物</button></a>
      </div>

      ${byStatus.accepted.length > 0 ? `
      <div class="section">
        <div class="section-header">
          <h2>发刊 — 录用文章 (${byStatus.accepted.length})</h2>
        </div>
        <div class="card">
          <form onsubmit="handlePublish(event, '${slug}')">
            <div class="form-group">
              <label>期刊标题</label>
              <input type="text" id="issue-title" placeholder="如：2026年7月号">
            </div>
            <div class="form-group">
              <label>期刊描述</label>
              <textarea id="issue-desc" rows="2" placeholder="本期内容简介..."></textarea>
            </div>
            <div class="form-group">
              <label>选择文章发刊</label>
              <div class="checkbox-list">
                ${byStatus.accepted.map(a => `
                  <label class="checkbox-item">
                    <input type="checkbox" value="${a.id}" name="pub-article">
                    <span>${escapeHtml(a.title)} — ${escapeHtml(a.author)}</span>
                  </label>`).join('')}
              </div>
            </div>
            <button type="submit" class="btn btn-primary">发刊</button>
          </form>
        </div>
      </div>` : ''}

      <div class="section">
        <div class="section-header"><h2>待审 (${byStatus.pending.length})</h2></div>
        ${byStatus.pending.length ? byStatus.pending.map(articleCard).join('') : '<p class="text-muted">无待审文章</p>'}
      </div>

      <div class="section">
        <div class="section-header"><h2>返修中 (${byStatus.revise.length})</h2></div>
        ${byStatus.revise.length ? byStatus.revise.map(articleCard).join('') : '<p class="text-muted">无返修文章</p>'}
      </div>

      <div class="section">
        <div class="section-header"><h2>已录用 (${byStatus.accepted.length})</h2></div>
        ${byStatus.accepted.length ? byStatus.accepted.map(articleCard).join('') : '<p class="text-muted">无录用文章</p>'}
      </div>

      <div class="section">
        <div class="section-header"><h2>已发刊 (${byStatus.published.length})</h2></div>
        ${byStatus.published.length ? byStatus.published.map(articleCard).join('') : '<p class="text-muted">无已发刊文章</p>'}
      </div>

      <div class="section">
        <div class="section-header"><h2>已拒稿 (${byStatus.rejected.length})</h2></div>
        ${byStatus.rejected.length ? byStatus.rejected.map(articleCard).join('') : '<p class="text-muted">无拒稿文章</p>'}
      </div>
    </div>`;
}

async function reviewAction(articleId, action, slug) {
  const comment = prompt(`请输入审稿意见（${action === 'accept' ? '录用' : action === 'revise' ? '返修' : '拒稿'}）:`, '');
  if (comment === null) return;
  try {
    await api('review', { method: 'POST', body: { articleId, reviewAction: action, comment: comment || '' } });
    alert(action === 'accept' ? '已录用' : action === 'revise' ? '已标记返修' : '已拒稿');
    navigate('/pub/' + slug + '/manage');
  } catch (err) {
    alert(err.message);
  }
}

async function handlePublish(e, slug) {
  e.preventDefault();
  const title = document.getElementById('issue-title').value;
  const desc = document.getElementById('issue-desc').value;
  const ids = [...document.querySelectorAll('input[name="pub-article"]:checked')].map(c => parseInt(c.value));
  if (ids.length === 0) { alert('请至少选择一篇文章'); return; }
  try {
    const data = await api('publish', { method: 'POST', body: { pubSlug: slug, issueTitle: title, issueDescription: desc, articleIds: ids } });
    alert(`发刊成功！第 ${data.issueNumber} 期已发布。`);
    navigate('/pub/' + slug);
  } catch (err) {
    alert(err.message);
  }
}

// ============ 页面：文章详情 ============
async function renderArticle(main, slug, articleId) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';
  const data = await api('article', { query: { id: articleId } });
  const a = data.article;
  const comments = a.comments || [];

  main.innerHTML = `
    <div class="container">
      <div class="article-header">
        <div class="flex-between">
          <a href="#/pub/${slug}"><button class="btn btn-sm">← 返回刊物</button></a>
          <span class="badge badge-${a.status}">${statusLabel(a.status)}</span>
        </div>
        <h1 class="mt-2">${escapeHtml(a.title)}</h1>
        <div class="article-meta">
          <span>作者: ${escapeHtml(a.author)}</span>
          <span>刊物: <a href="#/pub/${slug}">${escapeHtml(a.pub_name)}</a></span>
          <span>${formatDate(a.created_at)}</span>
          ${a.reviewed_at ? `<span>审阅于 ${formatDate(a.reviewed_at)}</span>` : ''}
          ${a.tags ? a.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('') : ''}
        </div>
      </div>

      ${a.abstract ? `<div class="alert alert-info"><strong>摘要：</strong>${escapeHtml(a.abstract)}</div>` : ''}

      <div class="article-body md-body">
        ${Markdown.render(a.body)}
      </div>

      ${a.review_comment ? `
      <div class="section">
        <h3>审稿意见</h3>
        <div class="alert alert-info">
          <strong>${escapeHtml(a.reviewer_name || '审稿人')}:</strong> ${escapeHtml(a.review_comment)}
        </div>
      </div>` : ''}

      <div class="section">
        <h3>评论 (${comments.length})</h3>
        ${comments.length ? comments.map(c => `
          <div class="comment">
            <div class="flex-between">
              <span class="comment-author">${escapeHtml(c.author_name)}</span>
              <span class="comment-time">${formatDate(c.created_at)}</span>
            </div>
            <div class="comment-body">${escapeHtml(c.body)}</div>
          </div>`).join('') : '<p class="text-muted">暂无评论</p>'}

        ${currentUser ? `
        <form onsubmit="handleComment(event, ${articleId})" class="mt-2">
          <div class="form-group">
            <textarea id="comment-body" required minlength="1" placeholder="写下你的评论..." rows="3"></textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">发表评论</button>
        </form>` : '<p class="text-muted mt-2"><a href="#/login">登录</a>后可评论</p>'}
      </div>
    </div>`;
}

async function handleComment(e, articleId) {
  e.preventDefault();
  const body = document.getElementById('comment-body').value;
  try {
    await api('comment', { method: 'POST', body: { articleId, body } });
    router(); // refresh
  } catch (err) {
    alert(err.message);
  }
}

// ============ 页面：期刊目录 ============
async function renderIssue(main, slug, issueNum) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';
  const data = await api('issue', { query: { slug, num: issueNum } });
  const issue = data.issue;
  const articles = issue.articles || [];

  main.innerHTML = `
    <div class="container">
      <div class="flex-between mb-2">
        <a href="#/pub/${slug}"><button class="btn btn-sm">← 返回刊物</button></a>
      </div>
      <div class="article-header">
        <h1>第 ${issue.issue_number} 期</h1>
        ${issue.title ? `<p class="text-muted">${escapeHtml(issue.title)}</p>` : ''}
        ${issue.description ? `<p class="text-muted mt-1">${escapeHtml(issue.description)}</p>` : ''}
        <div class="article-meta"><span>${formatDate(issue.published_at)} 发刊</span></div>
      </div>
      <div class="section">
        <h2>本期文章 (${articles.length})</h2>
        ${articles.length ? articles.map(a => `
          <div class="card">
            <div class="card-title"><a href="#/pub/${slug}/article/${a.id}">${escapeHtml(a.title)}</a></div>
            <div class="card-meta">
              <span>作者: ${escapeHtml(a.author)}</span>
              ${a.tags ? a.tags.split(',').map(t => `<span class="tag">${escapeHtml(t.trim())}</span>`).join('') : ''}
            </div>
            ${a.abstract ? `<div class="card-desc">${escapeHtml(a.abstract)}</div>` : ''}
          </div>`).join('') : '<p class="text-muted">本期无文章</p>'}
      </div>
    </div>`;
}

// ============ 页面：用户主页 ============
async function renderProfile(main, username) {
  main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="mt-2">加载中...</p></div>';
  const data = await api('profile', { query: { username } });
  const user = data.user;
  const pubs = data.publications || [];
  const articles = data.articles || [];

  main.innerHTML = `
    <div class="container">
      <div class="section">
        <div class="flex-between">
          <h1>${escapeHtml(user.username)}</h1>
          ${user.email ? `<span class="text-muted">${escapeHtml(user.email)}</span>` : ''}
        </div>
        <p class="text-muted">${formatDate(user.created_at)} 注册</p>
        ${user.bio ? `<p class="mt-1">${escapeHtml(user.bio)}</p>` : ''}
      </div>

      <div class="section">
        <h2>创建的刊物 (${pubs.length})</h2>
        ${pubs.length ? pubs.map(p => `
          <div class="card">
            <div class="card-title"><a href="#/pub/${p.slug}">${escapeHtml(p.name)}</a></div>
            <div class="card-meta"><span>${formatDate(p.created_at)} 创建</span></div>
            ${p.description ? `<div class="card-desc">${escapeHtml(p.description)}</div>` : ''}
          </div>`).join('') : '<p class="text-muted">暂未创建刊物</p>'}
      </div>

      <div class="section">
        <h2>投稿的文章 (${articles.length})</h2>
        ${articles.length ? articles.map(a => `
          <div class="card">
            <div class="card-title"><a href="#/pub/${a.pub_slug}/article/${a.id}">${escapeHtml(a.title)}</a></div>
            <div class="card-meta">
              <span>刊物: <a href="#/pub/${a.pub_slug}">${escapeHtml(a.pub_name)}</a></span>
              <span class="badge badge-${a.status}">${statusLabel(a.status)}</span>
              <span>${formatDate(a.created_at)}</span>
            </div>
          </div>`).join('') : '<p class="text-muted">暂无投稿</p>'}
      </div>
    </div>`;
}

// ============ 页面：平台规则 ============
async function renderRules(main) {
  main.innerHTML = `
    <div class="container" style="max-width:800px">
      <h1 style="margin-bottom:24px">平台规则</h1>

      <div class="rules-section">
        <h2>📚 总则</h2>
        <p>万刊网是一个独立的刊物发布平台，任何人都可以创建刊物，任何人都可以投稿，不依附于任何组织。</p>
        <ol>
          <li>万刊网不审查、不干预各刊物的编辑方针和审稿标准</li>
          <li>各刊物独立运营，主编对刊物内容负全部责任</li>
          <li>平台保留删除违法内容、封禁恶意用户的权利</li>
          <li>使用本平台即表示同意以下全部规则</li>
        </ol>
      </div>

      <div class="rules-section">
        <h2>📝 投稿规则</h2>
        <h3>谁可以投稿</h3>
        <ul>
          <li>任何注册用户都可以向任意开放投稿的刊物投稿</li>
          <li>无需特殊资格或学术背景，以文章质量为唯一标准</li>
        </ul>
        <h3>投稿格式要求</h3>
        <ul>
          <li><strong>标题</strong>：至少2个字符，简明扼要</li>
          <li><strong>正文</strong>：至少10个字符，支持 Markdown 格式</li>
          <li><strong>摘要</strong>：选填，建议200字以内概括文章内容</li>
          <li><strong>标签</strong>：选填，逗号分隔，便于分类检索</li>
          <li><strong>作者署名</strong>：默认为注册用户名，可修改为笔名</li>
          <li><strong>联系邮箱</strong>：选填，便于主编联系返修事宜</li>
        </ul>
        <h3>投稿内容规范</h3>
        <ul>
          <li>投稿内容须为原创或已获授权，不得侵犯他人著作权</li>
          <li>不得包含违法、色情、暴力、歧视等内容</li>
          <li>不得包含商业广告、垃圾信息或恶意链接</li>
          <li>同一文章请勿一稿多投（同时投给多个刊物）</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>🔍 审稿机制</h2>
        <h3>审稿流程</h3>
        <ol>
          <li><strong>待审</strong>：投稿提交后自动进入待审状态</li>
          <li><strong>审阅</strong>：刊物主编审阅文章，可选择以下操作：</li>
          <ul>
            <li><span class="badge badge-accepted">录用</span>：文章质量达标，录用于该刊物</li>
            <li><span class="badge badge-revise">返修</span>：文章有潜力但需修改，作者修改后可重新提交</li>
            <li><span class="badge badge-rejected">拒稿</span>：文章不符合刊物要求，不予录用</li>
          </ul>
          <li><strong>审稿意见</strong>：主编审稿时须提供审稿意见，供作者参考</li>
        </ol>
        <h3>审稿原则</h3>
        <ul>
          <li>审稿过程公开透明，审稿意见对所有用户可见</li>
          <li>主编有权根据刊物定位设定录用标准，但不得基于作者身份歧视</li>
          <li>审稿无固定时限，主编应尽快处理待审稿件</li>
          <li>返修后的文章需主编重新审阅决定是否录用</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>📖 发刊规则</h2>
        <h3>发刊流程</h3>
        <ol>
          <li>主编在管理页面选择已录用的文章编入期刊</li>
          <li>每期刊可包含多篇已录用文章，须至少选择1篇</li>
          <li>发刊后文章状态变为「已发刊」，对全站公开可见</li>
          <li>期刊编号自动递增（第1期、第2期...）</li>
        </ol>
        <h3>发刊注意事项</h3>
        <ul>
          <li>每篇文章只能被编入一期期刊</li>
          <li>已发刊的文章不可撤回（但可由主编删除）</li>
          <li>发刊频率由主编自行决定，无强制要求</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>📡 订阅与 RSS</h2>
        <ul>
          <li>注册用户可订阅感兴趣的刊物，订阅后可在个人主页查看更新</li>
          <li>每个刊物自动生成 RSS 订阅源，可通过 RSS 阅读器订阅</li>
          <li>RSS 源包含最近50篇已发刊文章</li>
          <li>订阅关系仅平台内部可见，不对外公开</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>🏢 创刊规则</h2>
        <ul>
          <li>任何注册用户都可以创建刊物，无需审批</li>
          <li>刊名不可重复，系统自动生成唯一标识（slug）</li>
          <li>刊物创建者即为该刊物的主编，拥有审稿和发刊权限</li>
          <li>刊物可设置简介和标签，便于读者发现</li>
          <li>刊物主编可随时删除刊物（删除后所有投稿和期刊一并删除）</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>⚖️ 版权与免责</h2>
        <ul>
          <li>文章版权归原作者所有，投稿不代表平台获得版权</li>
          <li>刊物主编在审稿时应核实投稿的原创性</li>
          <li>平台不对刊物内容的准确性和合法性负责</li>
          <li>如发现侵权或违法内容，请联系刊物主编或平台处理</li>
        </ul>
      </div>

      <div class="rules-section">
        <h2>🔄 状态流转图</h2>
        <pre><code>投稿 → 待审 ┬→ 录用 → 已发刊
             ├→ 返修 → (重新提交) → 待审
             └→ 拒稿</code></pre>
      </div>
    </div>`;
}

// ============ 页面：关于 ============
async function renderAbout(main) {
  main.innerHTML = `
    <div class="container" style="max-width:700px">
      <h1 style="margin-bottom:24px">关于万刊网</h1>

      <div class="card mb-2">
        <h3>使命</h3>
        <p class="text-muted mt-1">万刊网致力于打造一个去中心化的、独立的刊物发布平台，让每个人都能自由地创建刊物、发表文章，不受任何组织或机构的控制。</p>
      </div>

      <div class="card mb-2">
        <h3>技术架构</h3>
        <p class="text-muted mt-1">万刊网基于 PHP + SQLite 构建，无需复杂的服务器配置，数据持久化存储，全站共享。</p>
        <ul class="mt-1 text-muted">
          <li><strong>后端</strong>：PHP + SQLite（轻量数据库，零配置）</li>
          <li><strong>前端</strong>：纯 HTML/CSS/JavaScript（单页应用）</li>
          <li><strong>认证</strong>：PHP Session + 密码哈希</li>
          <li><strong>存储</strong>：SQLite 文件数据库（data.db）</li>
          <li><strong>订阅</strong>：RSS 2.0 标准格式</li>
        </ul>
      </div>

      <div class="card mb-2">
        <h3>核心功能</h3>
        <ul class="mt-1 text-muted">
          <li>用户注册与登录</li>
          <li>创建刊物（任何人可创刊）</li>
          <li>投稿（Markdown 编辑器 + 实时预览）</li>
          <li>审稿（录用/返修/拒稿 + 审稿意见）</li>
          <li>发刊（将录用文章编入期刊）</li>
          <li>评论（文章下方可评论讨论）</li>
          <li>订阅（订阅刊物 + RSS 订阅源）</li>
          <li>用户主页（展示刊物和投稿历史）</li>
        </ul>
      </div>

      <div class="card mb-2">
        <h3>同步部署</h3>
        <p class="text-muted mt-1">万刊网同时在以下平台运行：</p>
        <ul class="mt-1">
          <li><a href="https://oseter.github.io/wankan/" target="_blank">GitHub Pages 版</a> — 纯静态 + GitHub Issues/Actions</li>
          <li><a href="/">云服务器版</a> — PHP + SQLite（当前版本）</li>
        </ul>
      </div>

      <div class="card">
        <h3>联系我们</h3>
        <p class="text-muted mt-1">万刊网是一个开放平台，欢迎提出建议和反馈。</p>
      </div>
    </div>`;
}

// ============ 工具函数 ============
function statusLabel(status) {
  const labels = {
    pending: '待审',
    revise: '返修',
    accepted: '已录用',
    rejected: '已拒稿',
    published: '已发刊'
  };
  return labels[status] || status;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ============ 启动 ============
init();
