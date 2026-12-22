(() => {
  const KEY = 'workMemos.v1', $ = id => document.getElementById(id);
  let memos = [], trash = false, cur = null, store = null, stop = null, timer = null;
  const status = t => { $('wmState').textContent = t; };
  const fail = e => { status('저장 실패: 내용을 복사해 두세요'); alert('메모 저장 실패: ' + e.message); };
  const ref = id => store.fb.doc(store.db, 'users', store.uid, 'wmemos', String(id));
  const put = m => store && store.fb.setDoc(ref(m.id), { ...m, id: String(m.id) });
  const save = m => put(m)?.catch(fail);
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer); timer = null;
    put(cur)?.then(() => status('저장됨'), fail);
  };

  // 이 브라우저에만 있던 메모를 계정으로 옮김 (성공한 뒤에만 원본 삭제)
  async function migrate() {
    try {
      const old = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (!old.length) return;
      for (const m of old) if (!(await store.fb.getDoc(ref(m.id))).exists()) await put(m);
      localStorage.removeItem(KEY);
    } catch (e) { alert('기존 메모를 옮기지 못했습니다. 다음 로그인 때 다시 시도합니다: ' + e.message); }
  }

  document.addEventListener('memo-auth', e => {
    stop?.(); stop = null;
    clearTimeout(timer); timer = null;
    store = e.detail; memos = [];
    if (!store) { $('wm').close(); $('wmTitle').value = $('wmText').value = ''; cur = null; return render(); }
    stop = store.fb.onSnapshot(store.fb.collection(store.db, 'users', store.uid, 'wmemos'), s => {
      memos = s.docs.map(d => d.data());
      const m = cur && memos.find(x => x.id === cur.id);
      if (m && !timer) {
        cur = m;
        for (const [id, v] of [['wmTitle', m.title], ['wmText', m.text]]) if ($(id).value !== v) $(id).value = v;
      }
      render();
    }, err => alert('메모 불러오기 실패: ' + err.message));
    migrate(); render();
  });
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls; n.textContent = text || '';
    return n;
  };
  const btn = (text, fn) => {
    const b = el('button', 'sm', text);
    b.type = 'button';
    b.onclick = e => { e.stopPropagation(); fn(); };
    return b;
  };

  function render() {
    const q = $('wmQ').value.trim().toLowerCase(), box = $('wmList');
    $('wmTrash').textContent = trash ? '목록으로' : `휴지통 ${memos.filter(m => m.del).length}`;
    $('wmNew').hidden = trash || !store;
    const list = memos
      .filter(m => !!m.del === trash && (m.title + '\n' + m.text).toLowerCase().includes(q))
      .sort((a, b) => b.at - a.at);
    box.replaceChildren(...list.map(m => {
      const row = el('div', 'item cs'), head = el('div', 'cl');
      head.append(el('b', 'one', m.title || '제목 없음'), el('small', '', new Date(m.at).toLocaleDateString('ko-KR')));
      let at = q ? m.text.toLowerCase().indexOf(q) : 0;
      at = Math.max(0, at - 20);
      row.append(head, el('div', 'ov', (at ? '…' : '') + m.text.slice(at, at + 120)));
      if (trash) {
        const acts = el('div', 'acts');
        acts.append(
          btn('복원', () => { delete m.del; save(m); render(); }),
          btn('영구 삭제', () => {
            if (!confirm('이 메모를 영구 삭제할까요? 되돌릴 수 없습니다.')) return;
            store.fb.deleteDoc(ref(m.id)).catch(fail);
          }));
        row.append(acts);
      } else {
        row.tabIndex = 0;
        row.onclick = () => open(m);
        row.onkeydown = e => { if (e.key === 'Enter') open(m); };
      }
      return row;
    }));
    if (!list.length) box.append(el('small', '', !store ? 'Google 로그인 후 메모를 볼 수 있습니다.'
      : q ? '검색 결과가 없습니다.' : trash ? '휴지통이 비어 있습니다.' : '새 메모를 눌러 작성하세요.'));
  }

  function open(m) {
    cur = m || { id: String(Date.now()), title: '', text: '', at: Date.now() };
    $('wmTitle').value = cur.title; $('wmText').value = cur.text;
    $('wmState').textContent = '';
    $('wm').showModal(); $('wmText').focus();
  }
  function input() {
    cur.title = $('wmTitle').value; cur.text = $('wmText').value; cur.at = Date.now();
    if (!memos.includes(cur)) memos.push(cur);
    status('저장 중…');
    clearTimeout(timer); timer = setTimeout(flush, 800);
  }

  $('wmNew').onclick = () => open();
  $('wmTrash').onclick = () => { trash = !trash; render(); };
  $('wmQ').oninput = render;
  $('wmTitle').oninput = $('wmText').oninput = input;
  $('wmClose').onclick = $('wmDone').onclick = () => $('wm').close();
  $('wmDel').onclick = () => {
    if (memos.some(x => x.id === cur.id)) { clearTimeout(timer); timer = null; cur.del = Date.now(); save(cur); }
    $('wm').close();
  };
  $('wm').onclose = () => { flush(); cur = null; render(); };
  addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  render();
})();
