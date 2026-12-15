/* Connects the app to Supabase: login screen, shared documents (polling), file saving. */
(function () {
  'use strict';
  var CFG = window.MMD_CONFIG || {};
  var ME = null, bootP = null, sb = null;

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function configError() {
    var g = el('<div id="gate"><div class="gcard"><div class="gbadge">MMD</div><h1>Almost ready</h1>' +
      '<p class="gnote" style="color:#e8ecef">Open <b>config.js</b> and paste your Supabase Project URL and anon public key, then reload this page.</p></div></div>');
    document.body.appendChild(g);
    return new Promise(function () {});
  }
  if (!CFG.SUPABASE_URL || /YOUR-/.test(CFG.SUPABASE_URL) || !CFG.SUPABASE_ANON_KEY || /YOUR-/.test(CFG.SUPABASE_ANON_KEY) || !window.supabase) {
    window.claude = { use: async function (n) { if (n === 'downloads') return DL; return configError(); } };
  } else {
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  }

  var emailOf = function (u) { u = String(u || '').trim(); return u.indexOf('@') > -1 ? u : u + '@' + (CFG.EMAIL_DOMAIN || 'mmd.local'); };
  var asMs = function (t) { var n = t ? Date.parse(t) : 0; return isNaN(n) ? 0 : n; };

  /* ---------- sign in ---------- */
  async function loadProfile(userId) {
    var r = await sb.from('profiles').select('id,username,name,role,disabled').eq('id', userId).maybeSingle();
    if (r.error || !r.data) return { error: 'Your account is not set up yet. Ask an admin.' };
    if (r.data.disabled) return { error: 'Your account is waiting for an admin to enable it.' };
    return { me: r.data };
  }
  function loginUI(note) {
    return new Promise(function (resolve) {
      var g = document.createElement('div'); g.id = 'gate'; document.body.appendChild(g);
      var ctx = {};
      var PW2 = '<label>Password (at least 8 characters)</label><input id="f-p" type="password" required minlength="8" autocomplete="new-password">' +
                '<label>Repeat the password</label><input id="f-p2" type="password" required autocomplete="new-password">';
      var MODES = {
        login: { t: 'Log in', b: 'Log in',
          f: '<label>Email or username</label><input id="f-u" required autocomplete="username" autocapitalize="none" spellcheck="false">' +
             '<label>Password</label><input id="f-p" type="password" required autocomplete="current-password">' },
        signup: { t: 'Create account', b: 'Create account',
          f: '<label>Your full name</label><input id="f-n" required maxlength="80" autocomplete="name">' +
             '<label>Your email (for example your Gmail address)</label><input id="f-u" type="email" required autocomplete="email" autocapitalize="none" spellcheck="false">' + PW2 +
             '<p class="gnote" style="margin:10px 0 0;color:#e8ecef">An admin must approve your account before you can log in.</p>' },
        forgot: { t: 'Forgot password', b: 'Send code',
          f: '<p class="gnote" style="margin:0 0 6px;color:#e8ecef">Type the email address of your account. We will send a code to it.</p>' +
             '<label>Email</label><input id="f-u" type="email" required autocomplete="email" autocapitalize="none" spellcheck="false">' },
        reset: { t: 'Enter your code', b: 'Change password',
          f: '<label>Code from the email</label><input id="f-c" required inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]{6,10}">' +
             '<label>New password (at least 8 characters)</label><input id="f-p" type="password" required minlength="8" autocomplete="new-password">' +
             '<label>Repeat the new password</label><input id="f-p2" type="password" required autocomplete="new-password">' }
      };
      var link = function (m, t) { return '<a href="#" data-m="' + m + '" style="color:#cbd5ff;text-decoration:underline">' + t + '</a>'; };
      var LINKS = {
        login: link('signup', 'Create account') + ' &nbsp;&middot;&nbsp; ' + link('forgot', 'Forgot password?'),
        signup: link('login', 'Back to log in'),
        forgot: link('login', 'Back to log in'),
        reset: link('forgot', 'Send a new code') + ' &nbsp;&middot;&nbsp; ' + link('login', 'Back to log in')
      };
      function show(mode, msg, good) {
        var d = MODES[mode];
        g.innerHTML = '<form class="gcard" autocomplete="on"><div class="gbadge">MMD</div><h1>Materials Management Division</h1><div class="gsub">' + d.t + '</div>' + d.f +
          '<p class="gnote" id="f-e" role="alert" style="min-height:1.4em;margin:12px 0 0"></p>' +
          '<button class="btn pri" type="submit" style="margin-top:8px">' + d.b + '</button>' +
          '<p class="gnote">' + LINKS[mode] + '</p></form>';
        var $ = function (q) { return g.querySelector(q); }, err = $('#f-e');
        err.style.color = good ? '#9be7a6' : '#ff9b8f'; if (msg) err.textContent = msg;
        Array.prototype.forEach.call(g.querySelectorAll('a[data-m]'), function (a) { a.onclick = function (ev) { ev.preventDefault(); show(a.getAttribute('data-m')); }; });
        if (mode === 'forgot' && ctx.email) $('#f-u').value = ctx.email;
        ($('#f-u') || $('#f-c')).focus();
        $('form').onsubmit = async function (ev) {
          ev.preventDefault(); err.style.color = '#ff9b8f'; err.textContent = '';
          var btn = $('button'); btn.disabled = true;
          var u = ($('#f-u') || { value: '' }).value.trim();
          try {
            if (mode === 'login') {
              var r = await sb.auth.signInWithPassword({ email: emailOf(u), password: $('#f-p').value });
              if (r.error) { err.textContent = /invalid/i.test(r.error.message) ? 'Wrong email, username or password.' : r.error.message; $('#f-p').value = ''; return; }
              var p = await loadProfile(r.data.user.id);
              if (p.error) { await sb.auth.signOut(); err.textContent = p.error; $('#f-p').value = ''; return; }
              g.classList.add('out'); setTimeout(function () { g.remove(); }, 250);
              resolve(p.me);
            } else if (mode === 'signup') {
              var pw = $('#f-p').value;
              if (pw !== $('#f-p2').value) { err.textContent = 'The two passwords do not match.'; return; }
              if (pw.length < 8) { err.textContent = 'The password must be at least 8 characters.'; return; }
              if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u)) { err.textContent = 'Type a valid email address.'; return; }
              var s2 = await sb.auth.signUp({ email: u.toLowerCase(), password: pw, options: { data: { name: $('#f-n').value.trim() } } });
              if (s2.error) {
                var m = s2.error.message || '';
                err.textContent = /already|registered|exists/i.test(m) ? 'That email already has an account.' : /signups?.*(not allowed|disabled)|not allowed/i.test(m) ? 'Creating accounts is turned off. Ask an admin.' : m;
                return;
              }
              try { await sb.auth.signOut(); } catch (e2) {}
              show('login', 'Account created. An admin must approve it before you can log in. Ask your admin to enable it.', true);
            } else if (mode === 'forgot') {
              var em = u.toLowerCase(), dom = '@' + (CFG.EMAIL_DOMAIN || 'mmd.local');
              if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { err.textContent = 'Type a valid email address.'; return; }
              if (em.slice(-dom.length) === dom) { err.textContent = 'This account has no real email address. Ask your admin to reset your password.'; return; }
              var rr = await sb.auth.resetPasswordForEmail(em);
              if (rr.error) { err.textContent = /rate|second|too many|limit/i.test(rr.error.message) ? 'Please wait a minute, then ask for a new code.' : rr.error.message; return; }
              ctx.email = em;
              show('reset', 'If that email has an account, a code was sent. It can take a minute. Check the Spam folder too.', true);
            } else {
              var code = $('#f-c').value.replace(/\s/g, ''), np = $('#f-p').value;
              if (np !== $('#f-p2').value) { err.textContent = 'The two passwords do not match.'; return; }
              if (np.length < 8) { err.textContent = 'The password must be at least 8 characters.'; return; }
              var v = await sb.auth.verifyOtp({ email: ctx.email, token: code, type: 'recovery' });
              if (v.error) { err.textContent = 'That code is wrong or has expired. Check it, or press "Send a new code".'; return; }
              var up = await sb.auth.updateUser({ password: np });
              try { await sb.auth.signOut(); } catch (e4) {}
              if (up.error) { err.textContent = up.error.message; return; }
              show('login', 'Password changed. Log in with your new password.', true);
            }
          } catch (e) { err.textContent = 'Cannot reach the server. Check your connection.'; }
          finally { btn.disabled = false; }
        };
      }
      show('login', note);
    });
  }
  function boot() {
    if (bootP) return bootP;
    bootP = (async function () {
      var me = null, note = '';
      try {
        var s = await sb.auth.getSession();
        if (s.data && s.data.session) {
          var p = await loadProfile(s.data.session.user.id);
          if (p.me) me = p.me; else { note = p.error; await sb.auth.signOut(); }
        }
      } catch (e) {}
      if (!me) me = await loginUI(note);
      ME = me;
      try { sessionStorage.setItem('mmd-in', '1'); } catch (e) {}
      touchSeen(); setInterval(touchSeen, 10 * 60 * 1000);
      return me;
    })();
    return bootP;
  }
  function touchSeen() { sb.from('profiles').update({ seen: new Date().toISOString() }).eq('id', ME.id).then(function () {}, function () {}); }

  /* ---------- shared documents ---------- */
  var store = new Map(), subs = [], seq = 0, loaded = false, polling = false, timer = null, lastProf = 0;
  var PAGE = 200, ROLES = ['admin', 'editor', 'viewer'];
  function coll(c) { var m = store.get(c); if (!m) { m = new Map(); store.set(c, m); } return m; }
  function mkdoc(id, d) { return { id: id, exists: true, data: function () { return d; } }; }
  function snap(c, changes) {
    var docs = []; coll(c).forEach(function (d, id) { docs.push(mkdoc(id, d)); });
    return { docs: docs, size: docs.length, empty: !docs.length, docChanges: function () { return changes; } };
  }
  var PROF = {};   // id -> {name, username}

  async function pullDocs(changed) {
    var cursor = seq, first = seq === 0;
    for (;;) {
      var q = sb.from('docs').select('c,id,data,seq,deleted').gt('seq', cursor).order('seq', { ascending: true }).limit(PAGE);
      if (first) q = q.eq('deleted', false);
      var r = await q;
      if (r.error) throw r.error;
      var rows = r.data || [];
      rows.forEach(function (d) {
        var m = coll(d.c), had = m.has(d.id), list = changed.get(d.c) || [];
        if (d.deleted) { if (had) { list.push({ type: 'removed', doc: mkdoc(d.id, m.get(d.id)) }); m.delete(d.id); } }
        else { m.set(d.id, d.data); list.push({ type: had ? 'modified' : 'added', doc: mkdoc(d.id, d.data) }); }
        changed.set(d.c, list);
        cursor = d.seq;
      });
      if (rows.length < PAGE) break;
    }
    seq = cursor;
  }
  async function pullProfiles(changed) {
    var r = await sb.from('profiles').select('id,username,name,role,disabled,seen,reset_requested');
    if (r.error) throw r.error;
    var m = coll('users'), list = changed.get('users') || [], seen = {};
    (r.data || []).forEach(function (p) {
      seen[p.id] = 1; PROF[p.id] = { name: p.name || p.username };
      var d = { role: p.role, seen: asMs(p.seen), disabled: !!p.disabled, reset: asMs(p.reset_requested) };
      var old = m.get(p.id);
      if (!old) { m.set(p.id, d); list.push({ type: 'added', doc: mkdoc(p.id, d) }); }
      else if (old.role !== d.role || old.disabled !== d.disabled || old.seen !== d.seen || old.reset !== d.reset) { m.set(p.id, d); list.push({ type: 'modified', doc: mkdoc(p.id, d) }); }
    });
    Array.from(m.keys()).forEach(function (id) { if (!seen[id]) { list.push({ type: 'removed', doc: mkdoc(id, m.get(id)) }); m.delete(id); } });
    if (list.length) changed.set('users', list);
    lastProf = Date.now();
    var mine = (r.data || []).find(function (p) { return p.id === ME.id; });
    if (mine && mine.disabled) { await sb.auth.signOut(); location.reload(); }
  }
  async function poll() {
    if (polling) return; polling = true;
    try {
      var changed = new Map();
      await pullDocs(changed);
      if (!loaded || Date.now() - lastProf > 15000) await pullProfiles(changed);
      loaded = true;
      subs.forEach(function (s) {
        var ch = changed.get(s.coll) || [];
        if (!s.primed) {
          s.primed = true;
          var all = []; coll(s.coll).forEach(function (d, id) { all.push({ type: 'added', doc: mkdoc(id, d) }); });
          try { s.cb(snap(s.coll, all)); } catch (e) { console.error(e); }
        } else if (ch.length) { try { s.cb(snap(s.coll, ch)); } catch (e) { console.error(e); } }
      });
    } catch (e) {
      if (e && (e.status === 401 || e.code === 'PGRST301' || /jwt/i.test(e.message || ''))) { location.reload(); return; }
    } finally { polling = false; schedule(); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(poll, document.hidden ? 30000 : 3000); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && loaded) poll(); });

  function wrapErr(e) {
    var x = new Error((e && e.message) || 'Request failed');
    var m = (e && (e.message || '')) + '', c = e && e.code;
    x.code = c === '42501' ? 'permission_denied' : /payload|too large|413/i.test(m) ? 'quota_exceeded' : /fetch|network|timeout/i.test(m) ? 'unavailable' : 'invalid_argument';
    return x;
  }
  async function write(op, path, data) {
    var p = path.split('/'), c = p[0], id = p[1];
    if (c === 'users') {                         // accounts live in the profiles table
      if (id === ME.id) { touchSeen(); return {}; }
      if (ME.role !== 'admin') return {};
      if (op === 'delete') throw wrapErr({ message: 'Use Disable instead.' });
      if (data && data.role && ROLES.indexOf(data.role) > -1) {
        var u = await sb.from('profiles').update({ role: data.role }).eq('id', id);
        if (u.error) throw wrapErr(u.error);
        lastProf = 0; setTimeout(poll, 150);
      }
      return {};
    }
    var r;
    try { r = await sb.rpc('doc_write', { p_op: op, p_c: c, p_id: id, p_data: data || {} }); }
    catch (e) { var n = new Error('Network error'); n.code = 'unavailable'; throw n; }
    if (r.error) throw wrapErr(r.error);
    setTimeout(poll, 150);
    return { seq: r.data };
  }
  var DB = {
    doc: function (path) {
      return {
        id: path.split('/')[1], path: path,
        set: function (d) { return write('set', path, d); },
        update: function (d) { return write('merge', path, d); },
        delete: function () { return write('delete', path); },
        get: async function () { var p = path.split('/'), d = coll(p[0]).get(p[1]); return { id: p[1], exists: d !== undefined, data: function () { return d; } }; }
      };
    },
    collection: function (c) {
      return {
        onSnapshot: function (cb, err) {
          var s = { coll: c, cb: cb, err: err, primed: false }; subs.push(s);
          if (loaded) { setTimeout(function () { if (!s.primed) { s.primed = true; var all = []; coll(c).forEach(function (d, id) { all.push({ type: 'added', doc: mkdoc(id, d) }); }); cb(snap(c, all)); } }, 0); }
          else if (!timer && !polling) poll();
          return function () { subs = subs.filter(function (x) { return x !== s; }); };
        }
      };
    }
  };

  var USR = {
    me: async function () { return { id: ME.id }; },
    isOwner: async function () { return ME.role === 'admin'; },
    can: async function (cap) { return cap === 'data.write' ? ME.role !== 'viewer' : true; },
    profiles: async function (ids) {
      var out = {}; ids.forEach(function (id) { if (PROF[id]) out[id] = PROF[id]; });
      var miss = ids.filter(function (id) { return !PROF[id]; });
      if (miss.length) {
        var r = await sb.from('profiles').select('id,name,username').in('id', miss.slice(0, 300));
        (r.data || []).forEach(function (p) { PROF[p.id] = { name: p.name || p.username }; out[p.id] = PROF[p.id]; });
      }
      return out;
    }
  };

  var DL = {
    save: async function (req) {
      var b = req.data instanceof Blob ? req.data : new Blob([req.data]);
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = req.filename;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return { status: 'saved' };
    }
  };

  async function fnCall(body) {
    var r = await sb.functions.invoke('admin-users', { body: body });
    if (r.error) {
      var m = r.error.message || 'Could not reach the account service.';
      try { var j = await r.error.context.json(); if (j && j.error) m = j.error; }
      catch (e) { if (/not found|404/i.test(m)) m = 'The admin-users function is not set up yet. See README, part 3.'; }
      return { ok: false, error: m };
    }
    if (r.data && r.data.error) return { ok: false, error: r.data.error };
    lastProf = 0; setTimeout(poll, 300);
    return Object.assign({ ok: true }, r.data || {});
  }

  /* helpers for the app's account screens */
  window.MMD = {
    signOut: function () { return sb ? sb.auth.signOut() : Promise.resolve(); },
    setDisabled: async function (id, dis) {
      var r = await sb.from('profiles').update({ disabled: !!dis }).eq('id', id);
      if (r.error) return { ok: false, error: r.error.message };
      lastProf = 0; setTimeout(poll, 150); return { ok: true };
    },
    changePassword: async function (oldPw, newPw) {
      if (String(newPw).length < 8) return { ok: false, error: 'The new password must be at least 8 characters.' };
      var ses = await sb.auth.getSession();
      var mail = ses.data && ses.data.session ? ses.data.session.user.email : emailOf(ME.username);
      var chk = await sb.auth.signInWithPassword({ email: mail, password: oldPw });
      if (chk.error) return { ok: false, error: 'Your current password is not right.' };
      var r = await sb.auth.updateUser({ password: newPw });
      return r.error ? { ok: false, error: r.error.message } : { ok: true };
    },
    emailDomain: CFG.EMAIL_DOMAIN || 'mmd.local',
    createUser: function (b) { return fnCall(Object.assign({ action: 'create' }, b)); },
    resetPassword: function (id, pw) { return fnCall({ action: 'reset', id: id, password: pw }); }
  };

  if (sb) {
    window.claude = {
      use: async function (name) {
        if (name === 'downloads') return DL;
        await boot();
        if (name === 'db') return DB;
        if (name === 'user') return USR;
        return null;
      }
    };
  }
})();
