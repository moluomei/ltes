/* ==========================================================================
   LTES M0 — bindings.js
   Event wiring: 视图切换、筛选 chips、记录表单、边表单、设置控件、
   导入/导出、回看模式渲染。refresh() 编排所有派生视图。
   ========================================================================== */
(function (global) {
  'use strict';

  const U = global.LTES = global.LTES || {};
  const util = U.util;
  const M = U.model;
  const S = U.Selectors;
  const Cmds = U.Commands.makeCommands();
  const R = U.Render;

  function state() {
    return core().store.getState();
  }

  function store() {
    return core().store;
  }

  function core() {
    return global.LTES.core;
  }

  function refresh() {
    const st = state();

    const countEl = document.getElementById('nodeCountBadge');
    if (countEl) countEl.textContent = '节点 ' + st.nodes.length;

    const spreadSel = document.getElementById('layoutSpread');
    if (spreadSel) {
      const spread = (st.settings && st.settings.layoutSpread) || 'balanced';
      if (spreadSel.value !== spread) spreadSel.value = spread;
    }
    const wrap = document.querySelector('#canvasWrap');
    if (wrap) R.renderTree(wrap, st, { zoom: canvasZoom, spread: (st.settings && st.settings.layoutSpread) || 'balanced' });
    const empty = document.getElementById('canvasEmpty');
    if (empty) {
      const hasVisible = S.getFilteredTree(st).length > 0;
      if (hasVisible) empty.setAttribute('hidden', ''); else empty.removeAttribute('hidden');
    }

    const domainBox = document.querySelector('#domainChart');
    if (domainBox) {
      const weights = S.getDomainWeights(st);
      R.renderDomainChart(document, weights);
    }
    const totalsEl = document.getElementById('snapshotTotals');
    if (totalsEl) {
      let e = 0, t = 0, m = 0, count = 0;
      st.nodes.forEach(function (n) {
        if (n && n.resourceSnapshot) {
          e += n.resourceSnapshot.energy;
          t += n.resourceSnapshot.time;
          m += n.resourceSnapshot.money;
          count++;
        }
      });
      if (count > 0) {
        const avg = M.normalizeSnapshot(e / count, t / count, m / count);
        totalsEl.innerHTML = '平均权重：精力 <b>' + avg.energy + '%</b>　时间 <b>' + avg.time + '%</b>　金钱 <b>' + avg.money + '%</b>';
      } else {
        totalsEl.innerHTML = '平均权重：—';
      }
    }

    renderSidePanel();

    const view = state().ui.view;
    if (view === 'replay') renderReplayView();
    if (view === 'record') {
      renderRecordList();
      renderEdgeManageList();
    }
  }

  function renderSidePanel() {
    const el = document.getElementById('nodeDetailBody');
    if (!el) return;
    const st = state();
    const id = st.ui.selectedNodeId;
    if (!id) { el.innerHTML = '<span class="empty-hint">点击画布中的节点查看详情。</span>'; return; }
    const detail = S.getNodeDetail(st, id);
    if (!detail) { el.innerHTML = '<span class="empty-hint">节点不存在。</span>'; return; }
    const n = detail.node;
    function row(label, value) {
      return '<div style="margin:6px 0"><span style="color:var(--ink-mute)">' + util.escapeHtml(label) + '</span><br><span style="color:var(--ink-soft)">' + value + '</span></div>';
    }
    let html = '<div class="micro">';
    html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">';
    html += '<span class="badge">' + util.escapeHtml(M.nodeTypeLabel(n.nodeType)) + '</span>';
    if (n.isImplicit === true) html += '<span class="badge">未接通</span>';
    if (n.isImplicit === false && n.resolvedAt !== null) html += '<span class="badge badge-jade">已接通</span>';
    if (detail.isPivot) html += '<span class="badge badge-accent">支点</span>';
    html += '</div>';
    html += row('表述', '<strong style="color:var(--ink);font-weight:600">' + util.escapeHtml(n.statement || '（无表述）') + '</strong>');
    html += row('领域', n.domains && n.domains.length ? n.domains.map(function (d) { return util.escapeHtml(d); }).join('、') : '—');
    if (n.resourceSnapshot) {
      html += row('三要素权重', '精力 ' + n.resourceSnapshot.energy + '%　时间 ' + n.resourceSnapshot.time + '%　金钱 ' + n.resourceSnapshot.money + '%');
    } else {
      html += row('三要素快照', '—（隐性点未记录快照）');
    }
    html += row('上级引用', (n.inputRefs && n.inputRefs.length) ? util.escapeHtml(n.inputRefs.join('、')) : '无');
    html += '<div class="divider" style="height:1px;background:var(--line);margin:10px 0"></div>';
    html += '<div style="margin:6px 0"><span style="color:var(--ink-mute)">关联边（关联理由）</span></div>';
    if (!detail.edges.length) {
      html += '<div style="color:var(--ink-mute);margin:4px 0">无</div>';
    } else {
      detail.edges.forEach(function (e) {
        const dir = e.fromId === n.id ? '→' : '←';
        const other = e.fromId === n.id ? e.toId : e.fromId;
        html += '<div style="margin:6px 0;padding:8px 0;border-bottom:1px dashed var(--line)" data-edge-id="' + e.id + '"><div style="color:var(--ink-soft)">' + util.escapeHtml(e.relationNote) + '</div><div style="color:var(--ink-mute);font-size:11px;margin-top:2px">' + util.escapeHtml(dir + ' ' + edgeNodeLabel(e.fromId === n.id ? e.toId : e.fromId)) + (e.isCrossDomain ? ' · 跨领域' : '') + '</div>'
          + '<div style="margin-top:6px;display:flex;gap:6px"><button class="btn btn-sm btn-ghost" data-edge-action="edit" data-edge-id="' + e.id + '" type="button">修改</button><button class="btn btn-sm btn-danger-ghost" data-edge-action="delete" data-edge-id="' + e.id + '" type="button">删除</button></div></div>';
      });
    }
    html += '<div class="divider" style="height:1px;background:var(--line);margin:10px 0"></div>';
    html += row('上游溯源', detail.upstream.length ? detail.upstream.map(function (u) { return util.escapeHtml(u.statement || M.nodeTypeLabel(u.nodeType)); }).join('、') : '无');
    html += row('下游连接', detail.downstream.length ? detail.downstream.map(function (u) { return util.escapeHtml(u.statement || M.nodeTypeLabel(u.nodeType)); }).join('、') : '无');
    html += row('密度指标', '关联边数量 ' + detail.density.edgeCount + '　跨领域边数量 ' + detail.density.crossDomainEdgeCount + '　被引用数量 ' + detail.density.citedByCount);
    if (n.isImplicit === false && n.resolvedAt) {
      html += row('隐性点接通', '接通时间 ' + util.fmtTime(n.resolvedAt) + (n.resolvedByEdgeId ? '<br>触发边 ' + util.escapeHtml(n.resolvedByEdgeId) : ''));
    }
    html += '</div>';
    el.innerHTML = html;
  }

  function renderReplayView() {
    const st = state();
    const sel = document.getElementById('replayPivotSelect');
    if (sel) {
      const pivots = S.getPivotNodes(st);
      sel.innerHTML = '<option value="">选择一个支点</option>';
      pivots.forEach(function (n) {
        const opt = document.createElement('option');
        opt.value = n.id;
        opt.textContent = n.statement || M.nodeTypeLabel(n.nodeType);
        sel.appendChild(opt);
      });
    }
    const id = (sel && sel.value) || st.ui.replayNodeId;
    const body = document.getElementById('replayBody');
    if (body) {
      if (!id) { body.innerHTML = '选择一个支点查看时间轴。'; return; }
      const data = S.getReplayData(st, id);
      R.renderReplay(document, data);
    }
  }

  /* ---------- 视图切换 ---------- */

  function initTabs() {
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const tab = btn.getAttribute('data-tab');
        document.querySelectorAll('.step').forEach(function (s) {
          const is = s.getAttribute('data-tab') === tab;
          s.classList.toggle('is-active', is);
          s.setAttribute('aria-selected', is ? 'true' : 'false');
        });
        document.querySelectorAll('.view').forEach(function (v) {
          v.classList.toggle('is-active', v.getAttribute('data-view') === tab);
        });
        state().ui.view = tab;
        U.Store.savePersistedState(state());
      });
    });
  }

  function applyInitialView() {
    const view = state().ui.view || 'main';
    document.querySelectorAll('.step').forEach(function (s) {
      const is = s.getAttribute('data-tab') === view;
      s.classList.toggle('is-active', is);
      s.setAttribute('aria-selected', is ? 'true' : 'false');
    });
    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('is-active', v.getAttribute('data-view') === view);
    });
  }

  /* ---------- 筛选 ---------- */

  function initFilters() {
    const box = document.getElementById('filterDomains');
    if (!box) return;
    M.DOMAINS.forEach(function (d) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-suggest';
      btn.textContent = '+' + d;
      btn.addEventListener('click', function () {
        const f = state().ui.filters;
        const idx = f.domains.indexOf(d);
        if (idx === -1) f.domains.push(d); else f.domains.splice(idx, 1);
        btn.classList.toggle('is-used', idx !== -1);
        refresh();
      });
      box.appendChild(btn);
    });
    const sel = document.getElementById('filterTypes');
    if (sel) {
      sel.addEventListener('change', function () {
        const f = state().ui.filters;
        f.types = sel.value ? [sel.value] : [];
        refresh();
      });
    }
  }

  /* ---------- 记录表单 ---------- */

  function initRecordDomainChips() {
    const box = document.getElementById('rfDomains');
    if (!box) return;
    M.DOMAINS.forEach(function (d) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-suggest';
      btn.textContent = '+' + d;
      btn.addEventListener('click', function () {
        btn.classList.toggle('is-used');
      });
      box.appendChild(btn);
    });
  }

  let editingNodeId = null;
  let editingEdgeId = null;
  let canvasZoom = 1;

  function setCanvasZoom(next) {
    canvasZoom = Math.max(0.5, Math.min(2, Math.round(next * 10) / 10));
    const label = document.getElementById('zoomLevel');
    if (label) label.textContent = Math.round(canvasZoom * 100) + '%';
    refresh();
  }

  function refreshInputRefs() {
    const box = document.getElementById('rfInputRefs');
    const typeSel = document.getElementById('rfType');
    if (!box || !typeSel) return;
    box.innerHTML = '';
    if (typeSel.value === 'source') return;
    state().nodes.forEach(function (n) {
      if (n.nodeType !== 'output') return;
      const label = document.createElement('label');
      label.className = 'chip-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'input-check';
      cb.dataset.nodeId = n.id;
      const span = document.createElement('span');
      span.textContent = n.statement || M.nodeTypeLabel(n.nodeType);
      label.appendChild(cb);
      label.appendChild(span);
      box.appendChild(label);
    });
  }

  function setEditingState(id) {
    editingNodeId = id || null;
    const title = document.getElementById('recordFormTitle');
    const sub = document.getElementById('recordFormSub');
    const submit = document.getElementById('btnRecordSubmit');
    const cancelEdit = document.getElementById('btnRecordEditCancel');
    if (title) title.textContent = editingNodeId ? '编辑记录' : '记录表单';
    if (sub) sub.textContent = editingNodeId ? '修改表述、领域与三要素快照后保存。' : '三要素默认继承上级快照；用户逐项调整后保存。';
    if (submit) submit.textContent = editingNodeId ? '保存修改' : '保存记录';
    if (cancelEdit) cancelEdit.hidden = !editingNodeId;
  }

  function resetRecordForm() {
    const form = document.getElementById('recordForm');
    if (form) form.reset();
    document.querySelectorAll('#rfDomains .chip-suggest').forEach(function (c) { c.classList.remove('is-used'); });
    setEditingState(null);
    const typeSel = document.getElementById('rfType');
    if (typeSel) typeSel.dispatchEvent(new Event('change'));
    updateSnapPreview();
    showFormError('recordFormError', '');
    refreshInputRefs();
  }

  function renderRecordList() {
    const list = document.getElementById('recordList');
    if (!list) return;
    const searchEl = document.getElementById('recordSearch');
    const typeEl = document.getElementById('recordFilterType');
    const countEl = document.getElementById('recordCount');
    const keyword = (searchEl ? searchEl.value : '').trim().toLowerCase();
    const typeFilter = typeEl ? typeEl.value : '';
    let nodes = state().nodes.slice();
    if (typeFilter) nodes = nodes.filter(function (n) { return n.nodeType === typeFilter; });
    if (keyword) {
      nodes = nodes.filter(function (n) {
        const hay = [n.statement, n.detail, M.nodeTypeLabel(n.nodeType), (n.domains || []).join(' ')].join(' ').toLowerCase();
        return hay.indexOf(keyword) !== -1;
      });
    }
    if (countEl) countEl.textContent = nodes.length + ' 条';
    if (!nodes.length) {
      list.innerHTML = '<div class="record-empty">没有匹配的记录。</div>';
      return;
    }
    list.innerHTML = '';
    nodes.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }).forEach(function (n) {
      const row = document.createElement('div');
      row.className = 'record-row';
      const badge = document.createElement('span');
      badge.className = 'badge' + (n.isImplicit ? ' badge-muted' : '');
      badge.textContent = M.nodeTypeLabel(n.nodeType) + (n.isImplicit ? '·未接通' : '');
      const main = document.createElement('div');
      main.className = 'record-row-main';
      const title = document.createElement('div');
      title.className = 'record-row-title';
      title.textContent = n.statement || '（无表述）';
      const meta = document.createElement('div');
      meta.className = 'record-row-meta';
      meta.textContent = (n.domains && n.domains.length ? n.domains.join('、') : '未定') + ' · ' + util.fmtTime(n.createdAt);
      main.appendChild(title); main.appendChild(meta);
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-sm btn-ghost';
      editBtn.textContent = '修改';
      editBtn.disabled = n.nodeType === 'implicit';
      editBtn.addEventListener('click', function () { startEditRecord(n.id); });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-sm btn-danger-ghost';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', function () {
        if (!window.confirm('删除该记录？关联的边也会一并移除。')) return;
        const result = Cmds.deleteNode(state(), n.id);
        if (!result.ok) { showToast(result.error); return; }
        if (editingNodeId === n.id) resetRecordForm();
        store().setState(result.state);
        refresh();
        showToast('已删除记录');
      });
      row.appendChild(badge); row.appendChild(main); row.appendChild(editBtn); row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  function startEditRecord(id) {
    const node = state().nodes.find(function (n) { return n.id === id; });
    if (!node || node.nodeType === 'implicit') return;
    setEditingState(id);
    const typeSel = document.getElementById('rfType');
    if (typeSel) { typeSel.value = node.nodeType; typeSel.dispatchEvent(new Event('change')); }
    const statement = document.getElementById('rfStatement');
    const detail = document.getElementById('rfDetail');
    if (statement) statement.value = node.statement || '';
    if (detail) detail.value = node.detail || '';
    document.querySelectorAll('#rfDomains .chip-suggest').forEach(function (c) {
      const d = c.textContent.replace(/^\+/, '');
      c.classList.toggle('is-used', (node.domains || []).indexOf(d) !== -1);
    });
    const type2Sel = document.getElementById('rfType2');
    if (type2Sel && node.sourceRef && node.sourceRef.type) type2Sel.value = node.sourceRef.type;
    if (node.resourceSnapshot) {
      const e = document.getElementById('rfEnergy');
      const t = document.getElementById('rfTime');
      const m = document.getElementById('rfMoney');
      if (e) e.value = node.resourceSnapshot.energy;
      if (t) t.value = node.resourceSnapshot.time;
      if (m) m.value = node.resourceSnapshot.money;
    }
    updateSnapPreview();
    document.querySelectorAll('#rfInputRefs .chip-check input.input-check').forEach(function (cb) {
      cb.checked = (node.inputRefs || []).indexOf(cb.dataset.nodeId) !== -1;
    });
    showFormError('recordFormError', '');
    const formTitle = document.getElementById('recordFormTitle');
    if (formTitle) formTitle.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateSnapPreview() {
    const el = document.getElementById('snapPreview');
    if (!el) return;
    const e = util.num(document.getElementById('rfEnergy').value, 0);
    const t = util.num(document.getElementById('rfTime').value, 0);
    const m = util.num(document.getElementById('rfMoney').value, 0);
    const snap = M.normalizeSnapshot(e, t, m);
    el.textContent = snap
      ? snap.energy + '% / ' + snap.time + '% / ' + snap.money + '%'
      : '0% / 0% / 0%';
  }

  function edgeNodeLabel(id) {
    const n = state().nodes.find(function (x) { return x.id === id; });
    return n ? (n.statement || M.nodeTypeLabel(n.nodeType)) : id;
  }

  function populateEdgeManageSelects() {
    ['emFrom', 'emTo'].forEach(function (id) {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = '<option value="">选择</option>';
      state().nodes.forEach(function (n) {
        const o = document.createElement('option');
        o.value = n.id;
        o.textContent = n.statement || M.nodeTypeLabel(n.nodeType);
        sel.appendChild(o);
      });
    });
  }

  function resetEdgeManageForm() {
    editingEdgeId = null;
    const form = document.getElementById('edgeManageForm');
    if (form) form.reset();
    const mode = document.getElementById('edgeManageMode');
    const cancel = document.getElementById('emCancelEdit');
    const submit = document.getElementById('emSubmit');
    if (mode) mode.textContent = '新建关联边';
    if (cancel) cancel.hidden = true;
    if (submit) submit.textContent = '保存边';
    showFormError('edgeManageError', '');
    populateEdgeManageSelects();
  }

  function startEditEdge(id) {
    const edge = state().edges.find(function (e) { return e.id === id; });
    if (!edge) return;
    editingEdgeId = id;
    populateEdgeManageSelects();
    const from = document.getElementById('emFrom');
    const to = document.getElementById('emTo');
    const note = document.getElementById('emNote');
    if (from) from.value = edge.fromId;
    if (to) to.value = edge.toId;
    if (note) note.value = edge.relationNote || '';
    const mode = document.getElementById('edgeManageMode');
    const cancel = document.getElementById('emCancelEdit');
    const submit = document.getElementById('emSubmit');
    if (mode) mode.textContent = '修改关联边';
    if (cancel) cancel.hidden = false;
    if (submit) submit.textContent = '保存修改';
    showFormError('edgeManageError', '');
  }

  function renderEdgeManageList() {
    const list = document.getElementById('edgeManageList');
    if (!list) return;
    if (!editingEdgeId) populateEdgeManageSelects();
    const edges = state().edges.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    if (!edges.length) {
      list.innerHTML = '<div class="edge-manage-empty">暂无关联边。</div>';
      return;
    }
    list.innerHTML = '';
    edges.forEach(function (e) {
      const row = document.createElement('div');
      row.className = 'edge-row';
      const main = document.createElement('div');
      main.className = 'edge-row-main';
      const title = document.createElement('div');
      title.className = 'edge-row-title';
      title.innerHTML = '<span>' + util.escapeHtml(edgeNodeLabel(e.fromId)) + '</span><span class="edge-arrow">→</span><span>' + util.escapeHtml(edgeNodeLabel(e.toId)) + '</span>';
      const meta = document.createElement('div');
      meta.className = 'edge-row-meta';
      meta.textContent = (e.relationNote || '（无理由）') + (e.isCrossDomain ? ' · 跨领域' : '');
      main.appendChild(title); main.appendChild(meta);
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-sm btn-ghost';
      editBtn.textContent = '修改';
      editBtn.addEventListener('click', function () { startEditEdge(e.id); });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-sm btn-danger-ghost';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', function () {
        if (!window.confirm('删除这条关联边？')) return;
        const result = Cmds.deleteEdge(state(), e.id);
        if (!result.ok) { showToast(result.error); return; }
        if (editingEdgeId === e.id) resetEdgeManageForm();
        store().setState(result.state);
        refresh();
        showToast('已删除关联边');
      });
      row.appendChild(main); row.appendChild(editBtn); row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  function setupEdgeManage() {
    const form = document.getElementById('edgeManageForm');
    if (!form) return;
    populateEdgeManageSelects();
    const cancel = document.getElementById('emCancelEdit');
    if (cancel) cancel.addEventListener('click', function () {
      resetEdgeManageForm();
      showToast('已取消修改');
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const fromId = document.getElementById('emFrom').value;
      const toId = document.getElementById('emTo').value;
      const note = document.getElementById('emNote').value.trim();
      if (!fromId || !toId || fromId === toId) return showFormError('edgeManageError', '请选择两个不同的节点');
      if (!note) return showFormError('edgeManageError', '关联理由必填');
      const st = state();
      const result = editingEdgeId
        ? Cmds.updateEdge(st, editingEdgeId, { fromId: fromId, toId: toId, relationNote: note })
        : Cmds.createEdge(st, { fromId: fromId, toId: toId, relationNote: note });
      if (!result.ok) { showFormError('edgeManageError', result.error); return; }
      const wasEditing = !!editingEdgeId;
      store().setState(result.state);
      resetEdgeManageForm();
      refresh();
      showToast(wasEditing ? '已修改关联边' : '已建立关联边');
    });
  }

  function setupRecordForm() {
    ['rfEnergy', 'rfTime', 'rfMoney'].forEach(function (id) {
      const input = document.getElementById(id);
      if (input) input.addEventListener('input', updateSnapPreview);
    });
    const typeSel = document.getElementById('rfType');
    const type2Sel = document.getElementById('rfType2');
    const inputRefsBox = document.getElementById('rfInputRefs');
    function refreshSourceTypes() {
      type2Sel.innerHTML = '<option value="">选择</option>';
      if (typeSel.value === 'source') {
        M.SOURCE_TYPES.forEach(function (t) {
          const o = document.createElement('option');
          o.value = t;
          o.textContent = M.sourceTypeLabel(t);
          type2Sel.appendChild(o);
        });
      }
    }
    typeSel.addEventListener('change', function () {
      refreshSourceTypes();
      refreshInputRefs();
    });
    refreshSourceTypes();
    refreshInputRefs();
    initRecordDomainChips();

    const searchEl = document.getElementById('recordSearch');
    if (searchEl) searchEl.addEventListener('input', renderRecordList);
    const filterEl = document.getElementById('recordFilterType');
    if (filterEl) filterEl.addEventListener('change', renderRecordList);
    renderRecordList();

    const editCancel = document.getElementById('btnRecordEditCancel');
    if (editCancel) editCancel.addEventListener('click', function () {
      resetRecordForm();
      showToast('已取消编辑');
    });

    const form = document.getElementById('recordForm');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        const payload = gatherRecordForm();
        if (payload.error) { showFormError('recordFormError', payload.error); return; }
        const result = submitRecordForm(payload);
        if (result && result.error) { showFormError('recordFormError', result.error); return; }
        resetRecordForm();
      });
    }
  }

  function gatherRecordForm() {
    const type = document.getElementById('rfType').value;
    const domains = [];
    document.querySelectorAll('#rfDomains .chip-suggest').forEach(function (c) {
      if (c.classList.contains('is-used')) domains.push(c.textContent.replace(/^\+/, ''));
    });
    const statement = document.getElementById('rfStatement').value.trim();
    const detail = document.getElementById('rfDetail').value.trim();
    const inputRefs = [];
    document.querySelectorAll('#rfInputRefs .chip-check input.input-check').forEach(function (cb) {
      if (cb.checked) inputRefs.push(cb.dataset.nodeId);
    });
    let resourceSnapshot = null;
    if (type === 'source') {
      const e = util.num(document.getElementById('rfEnergy').value, 0);
      const t = util.num(document.getElementById('rfTime').value, 0);
      const m = util.num(document.getElementById('rfMoney').value, 0);
      resourceSnapshot = M.normalizeSnapshot(e, t, m);
      if (!resourceSnapshot) return { error: '三要素快照至少填写一项非负值' };
    }
    if (!statement) return { error: '表述不能为空' };
    return { type: type, domains: domains, statement: statement, detail: detail, inputRefs: inputRefs, resourceSnapshot: resourceSnapshot };
  }

  function submitRecordForm(payload) {
    const st = state();
    let result;
    if (editingNodeId) {
      result = Cmds.updateNode(st, editingNodeId, {
        statement: payload.statement,
        detail: payload.detail,
        domains: payload.domains,
        resourceSnapshot: payload.resourceSnapshot
      });
      if (!result.ok) return result;
      store().setState(result.state);
      refresh();
      showToast('已保存修改');
      return { ok: true };
    }
    if (payload.type === 'source') {
      result = Cmds.createSource(st, {
        nodeType: 'source',
        domains: payload.domains,
        statement: payload.statement,
        detail: payload.detail,
        resourceSnapshot: payload.resourceSnapshot
      });
    } else {
      result = Cmds.createAcquisition(st, {
        nodeType: payload.type,
        domains: payload.domains,
        statement: payload.statement,
        detail: payload.detail,
        inputRefs: payload.inputRefs,
        resourceSnapshot: payload.resourceSnapshot
      });
    }
    if (!result.ok) return result;
    store().setState(result.state);
    refresh();
    showToast('已保存记录');
    return { ok: true };
  }

  function showFormError(id, msg) {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
  }

  /* ---------- 边表单 ---------- */

  function openEdgeModal() {
    const emask = document.getElementById('edgeModalMask');
    if (emask) emask.hidden = false;
    const fromSel = document.getElementById('edgeFrom');
    const toSel = document.getElementById('edgeTo');
    const noteInput = document.getElementById('edgeNote');
    if (!fromSel || !toSel) return;
    fromSel.innerHTML = '<option value="">选择</option>';
    toSel.innerHTML = '<option value="">选择</option>';
    state().nodes.forEach(function (n) {
      const label = n.statement || M.nodeTypeLabel(n.nodeType);
      const opt1 = document.createElement('option');
      opt1.value = n.id;
      opt1.textContent = label;
      fromSel.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = n.id;
      opt2.textContent = label;
      toSel.appendChild(opt2);
    });
    fromSel.value = '';
    toSel.value = '';
    if (noteInput) noteInput.value = '';
    showFormError('edgeFormError', '');
  }

  function closeEdgeModal() {
    const emask = document.getElementById('edgeModalMask');
    if (emask) emask.hidden = true;
  }

  function setupEdgeForm() {
    const form = document.getElementById('edgeForm');
    const btnOpenEdge = document.getElementById('btnOpenEdge');
    if (btnOpenEdge) btnOpenEdge.addEventListener('click', openEdgeModal);
    const closeBtn = document.getElementById('edgeModalClose');
    if (closeBtn) closeBtn.addEventListener('click', closeEdgeModal);
    if (!form) return;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const fromId = document.getElementById('edgeFrom').value;
      const toId = document.getElementById('edgeTo').value;
      const note = document.getElementById('edgeNote').value.trim();
      if (!fromId || !toId || fromId === toId) return showFormError('edgeFormError', '请选择两个不同的节点');
      if (!note) return showFormError('edgeFormError', '关联理由必填');
      const st = state();
      const result = Cmds.createEdge(st, { fromId: fromId, toId: toId, relationNote: note });
      if (!result.ok) { showFormError('edgeFormError', result.error); return; }
      store().setState(result.state);
      refresh();
      closeEdgeModal();
      showToast('已建立关联边');
    });
  }

  /* ---------- 设置控件 ---------- */

  function setupSettings() {
    function patchForWeight() {
      const st = state();
      return { domainWeightDefaults: Object.assign({}, st.settings.domainWeightDefaults) };
    }
    function bindWeight(id, key) {
      document.getElementById(id).addEventListener('input', function () {
        const st = state();
        const patch = patchForWeight();
        const v = util.num(document.getElementById(id).value, st.settings.domainWeightDefaults[key]);
        patch.domainWeightDefaults[key] = v;
        store().setState(Cmds.updateSettings(st, patch));
        const out = document.getElementById(id + 'Out');
        if (out) out.textContent = v;
        refresh();
      });
    }
    function bindThreshold(id, key) {
      document.getElementById(id).addEventListener('input', function () {
        const st = state();
        const patch = { pivotThresholds: Object.assign({}, st.settings.pivotThresholds) };
        const v = util.num(document.getElementById(id).value, st.settings.pivotThresholds[key]);
        patch.pivotThresholds[key] = v;
        store().setState(Cmds.updateSettings(st, patch));
        const out = document.getElementById(id + 'Out');
        if (out) out.textContent = v;
        refresh();
      });
    }
    bindWeight('wSrc', 'source');
    bindWeight('wOut', 'output');
    bindWeight('wAcq', 'acquisition');
    document.getElementById('implicitW').addEventListener('input', function () {
      const st = state();
      const patch = { implicitWeight: util.num(document.getElementById('implicitW').value, st.settings.implicitWeight) };
      store().setState(Cmds.updateSettings(st, patch));
      const out = document.getElementById('implicitWOut');
      if (out) out.textContent = patch.implicitWeight;
      refresh();
    });
    bindThreshold('ptEdge', 'edgeCount');
    bindThreshold('ptCross', 'crossDomainEdgeCount');
    bindThreshold('ptCited', 'citedByCount');
    const strat = document.getElementById('inheritStrategy');
    if (strat) {
      strat.addEventListener('change', function () {
        const st = state();
        const next = Cmds.updateSettings(st, { snapshotInheritStrategy: strat.value });
        store().setState(next);
        refresh();
      });
    }
  }

  /* ---------- 导入 / 导出 ---------- */

  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function setupExport() {
    const btn = document.getElementById('btnExport');
    if (btn) {
      btn.addEventListener('click', function () {
        const st = state();
        const exported = U.Store.exportState(st);
        downloadJson('ltes-export-' + new Date().toISOString().slice(0, 10) + '.json', exported);
      });
    }
    const btnDemo = document.getElementById('btnLoadDemo');
    if (btnDemo) {
      btnDemo.addEventListener('click', function () {
        if (!window.confirm('加载示例数据将替换当前所有数据。')) return;
        const st = state();
        const demo = global.LTES.Demo;
        st.ui.view = 'main';
        const next = Object.assign({}, st, {
          nodes: demo.nodes.slice(),
          edges: demo.edges.slice(),
          settings: U.Store.cloneSettings(demo.settings)
        });
        store().setState(next);
        refresh();
        showToast('已载入示例数据');
      });
    }
    const btnClear = document.getElementById('btnClearAll');
    if (btnClear) {
      btnClear.addEventListener('click', function () {
        if (!window.confirm('确定清除全部数据？此操作不可恢复，建议先导出 JSON 备份。')) return;
        const st = state();
        const next = Cmds.clearAll(st);
        store().setState(next);
        U.Store.clearPersisted();
        resetRecordForm();
        resetEdgeManageForm();
        refresh();
        showToast('已清除全部数据');
      });
    }
    const btnImport = document.getElementById('btnImport');
    if (btnImport) {
      btnImport.addEventListener('click', function () {
        document.getElementById('importFile').click();
      });
    }
    const input = document.getElementById('importFile');
    if (input) {
      input.addEventListener('change', function () {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const st = state();
            st.ui.view = 'main';
            const next = Cmds.importState(st, JSON.parse(reader.result));
            store().setState(next);
            refresh();
            showToast('已导入');
          } catch (err) {
            showToast('导入失败：' + err.message);
          }
        };
        reader.readAsText(file);
      });
    }
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add('is-in');
    setTimeout(function () { el.hidden = true; }, 2000);
  }

  /* ---------- 本地目录实时保存 ---------- */

  function renderLocalSync() {
    const FS = global.LTES.fsSync;
    if (!FS) return;
    const st = FS.getState();
    const badge = document.getElementById('localSyncBadge');
    const title = document.getElementById('localSyncTitle');
    const detail = document.getElementById('localSyncDetail');
    const meta = document.getElementById('localSyncMeta');
    const err = document.getElementById('localSyncError');
    const pick = document.getElementById('btnPickDir');
    const grant = document.getElementById('btnGrantDir');
    const syncNow = document.getElementById('btnSyncNow');
    const unbind = document.getElementById('btnUnbindDir');
    if (!badge || !title) return;

    const name = st.dirName || '本地目录';
    let badgeText = '未绑定';
    let titleText = '未绑定本地目录';
    let detailText = '建议选择项目内的 date/ 目录。浏览器只会在 localhost / HTTPS 下开放该能力。';
    if (st.status === 'unsupported') { badgeText = '不支持'; titleText = '当前浏览器不支持'; detailText = 'File System Access API 不可用（需 Chrome/Edge + localhost/HTTPS）。localStorage 仍正常工作。'; }
    else if (st.status === 'ready') { badgeText = '已同步'; titleText = '已绑定：' + name; detailText = '每次保存会自动写入该目录的 ltes-data.json。'; }
    else if (st.status === 'needs-permission') { badgeText = '待授权'; titleText = '需要重新授权：' + name; detailText = '目录句柄已保存，但当前没有写入权限。'; }
    else if (st.status === 'error') { badgeText = '异常'; titleText = '同步异常'; detailText = '可尝试重新授权或重新绑定目录。'; }

    badge.textContent = badgeText;
    title.textContent = titleText;
    if (detail) detail.textContent = detailText;
    if (meta) meta.textContent = '最近同步：' + (st.lastSync ? util.fmtTime(new Date(st.lastSync).getTime()) : '尚未同步');
    if (err) {
      if (st.error) { err.hidden = false; err.textContent = '错误：' + st.error; }
      else { err.hidden = true; err.textContent = ''; }
    }
    if (pick) pick.hidden = !st.supported || st.status === 'ready' || st.status === 'needs-permission';
    if (grant) grant.hidden = !(st.status === 'needs-permission' || st.status === 'error' && st.dirName);
    if (syncNow) syncNow.hidden = !(st.status === 'ready');
    if (unbind) unbind.hidden = !(st.dirName);
  }

  function setupLocalSync() {
    const FS = global.LTES.fsSync;
    const pick = document.getElementById('btnPickDir');
    const grant = document.getElementById('btnGrantDir');
    const syncNow = document.getElementById('btnSyncNow');
    const unbind = document.getElementById('btnUnbindDir');
    if (pick) pick.addEventListener('click', function () { if (FS && FS.connect) FS.connect().then(renderLocalSync); });
    if (grant) grant.addEventListener('click', function () { if (FS && FS.grant) FS.grant().then(renderLocalSync); });
    if (syncNow) syncNow.addEventListener('click', function () { if (FS && FS.syncNow) FS.syncNow().then(function(){ renderLocalSync(); showToast('已同步到本地目录'); }); });
    if (unbind) unbind.addEventListener('click', function () { if (FS && FS.disconnect) FS.disconnect().then(renderLocalSync); });
    if (FS) FS.onStateChange = renderLocalSync;
    if (FS && FS.restore) FS.restore().then(renderLocalSync); else renderLocalSync();
  }

  /* ---------- 初始化 ---------- */

  function init() {
    initTabs();
    applyInitialView();
    initFilters();
    setupRecordForm();
    setupEdgeManage();
    setupEdgeForm();
    setupSettings();
    setupExport();
    setupLocalSync();
    const btnOpenRecord = document.getElementById('btnOpenRecord');
    if (btnOpenRecord) {
      btnOpenRecord.addEventListener('click', function () {
        const step = document.querySelector('.step[data-tab="record"]');
        if (step) step.click();
      });
    }
    const detailBody = document.getElementById('nodeDetailBody');
    if (detailBody) {
      detailBody.addEventListener('click', function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest('[data-edge-action]') : null;
        if (!btn) return;
        const edgeId = btn.getAttribute('data-edge-id');
        const action = btn.getAttribute('data-edge-action');
        if (action === 'edit') {
          startEditEdge(edgeId);
          const step = document.querySelector('.step[data-tab="record"]');
          if (step) step.click();
        } else if (action === 'delete') {
          if (!window.confirm('删除这条关联边？')) return;
          const result = Cmds.deleteEdge(state(), edgeId);
          if (!result.ok) { showToast(result.error); return; }
          store().setState(result.state);
          refresh();
          showToast('已删除关联边');
        }
      });
    }
    const btnExportJpg = document.getElementById('btnExportJpg');
    if (btnExportJpg) btnExportJpg.addEventListener('click', exportCanvasJpg);

    const spreadSel = document.getElementById('layoutSpread');
    if (spreadSel) {
      spreadSel.value = (state().settings && state().settings.layoutSpread) || 'balanced';
      spreadSel.addEventListener('change', function () {
        const st = state();
        const next = Cmds.updateSettings(st, { layoutSpread: spreadSel.value });
        store().setState(next);
        refresh();
      });
    }

    const zoomIn = document.getElementById('btnZoomIn');
    const zoomOut = document.getElementById('btnZoomOut');
    const zoomReset = document.getElementById('btnZoomReset');
    if (zoomIn) zoomIn.addEventListener('click', function () { setCanvasZoom(canvasZoom + 0.1); });
    if (zoomOut) zoomOut.addEventListener('click', function () { setCanvasZoom(canvasZoom - 0.1); });
    if (zoomReset) zoomReset.addEventListener('click', function () {
      setCanvasZoom(1);
      const wrap = document.getElementById('canvasWrap');
      if (wrap) { wrap.scrollLeft = 0; wrap.scrollTop = 0; }
    });
    const cancelRec = document.getElementById('btnRecordCancel');
    if (cancelRec) cancelRec.addEventListener('click', function () {
      const step = document.querySelector('.step[data-tab="main"]');
      if (step) step.click();
    });
    initCanvasPan();
    const zoomLabel = document.getElementById('zoomLevel');
    if (zoomLabel) zoomLabel.textContent = Math.round(canvasZoom * 100) + '%';
    let resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { refresh(); }, 120);
    });
    refresh();
  }

  function initCanvasPan() {
    const wrap = document.getElementById('canvasWrap');
    if (!wrap) return;
    let panning = false;
    let startX = 0, startY = 0, startLeft = 0, startTop = 0;

    wrap.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      if (ev.target.closest && ev.target.closest('[data-node-id]')) return;
      panning = true;
      startX = ev.clientX;
      startY = ev.clientY;
      startLeft = wrap.scrollLeft;
      startTop = wrap.scrollTop;
      wrap.classList.add('is-panning');
      if (wrap.setPointerCapture) wrap.setPointerCapture(ev.pointerId);
    });

    wrap.addEventListener('pointermove', function (ev) {
      if (!panning) return;
      wrap.scrollLeft = startLeft - (ev.clientX - startX);
      wrap.scrollTop = startTop - (ev.clientY - startY);
    });

    function endPan() {
      if (!panning) return;
      panning = false;
      wrap.classList.remove('is-panning');
    }
    wrap.addEventListener('pointerup', endPan);
    wrap.addEventListener('pointercancel', endPan);
    wrap.addEventListener('lostpointercapture', endPan);
  }

  function exportCanvasJpg() {
    const svg = document.querySelector('#treeSvg');
    if (!svg) { showToast('画布尚未就绪'); return; }
    try {
      const width = parseInt(svg.getAttribute('width'), 10) || 1100;
      const height = parseInt(svg.getAttribute('height'), 10) || 720;
      const clone = svg.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(width));
      clone.setAttribute('height', String(height));
      clone.removeAttribute('style');
      clone.querySelectorAll('[data-node-id]').forEach(function (el) { el.removeAttribute('data-node-id'); });
      const xml = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = function () {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = 'LTES-结构画布-' + Date.now() + '.jpg';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast('已导出 JPG');
        } catch (e) {
          URL.revokeObjectURL(url);
          showToast('导出失败：' + e.message);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        showToast('导出失败：图片加载错误');
      };
      img.src = url;
    } catch (e) {
      showToast('导出失败：' + e.message);
    }
  }

  U.Bindings = { refresh: refresh, init: init, openEdgeModal: openEdgeModal, closeEdgeModal: closeEdgeModal, exportCanvasJpg: exportCanvasJpg, toast: showToast };
})(window);
