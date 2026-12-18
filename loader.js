// 書籤小工具載入程式（防盜強化＋隱藏按鈕＋手機自動跳轉版）
(async () => {
  const BASE = 'https://hugo6429.github.io/parcel-check/';
  const DB = 'pk-vault', ST = 'k';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const openDB = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const dbOp = async (mode, fn) => {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(ST, mode);
      const req = fn(tx.objectStore(ST));
      tx.oncomplete = () => { db.close(); res(req && req.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
    });
  };

  try {
    const res = await fetch(BASE + 'postal-web.enc?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('下載失敗 ' + res.status);
    const raw = Uint8Array.from(
      atob((await res.text()).trim().replace(/-/g, '+').replace(/_/g, '/')),
      c => c.charCodeAt(0)
    );
    const salt = raw.slice(0, 16), iv = raw.slice(16, 28), body = raw.slice(28);
    const decKey = async k => new TextDecoder().decode(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, body)
    );
    const derive = async pw => {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
      );
    };

    let code = null;
    try {
      const saved = await dbOp('readonly', s => s.get('auth'));
      if (saved && saved.key) code = await decKey(saved.key);
    } catch (e) {
      await dbOp('readwrite', s => s.delete('auth')).catch(() => {});
    }

    if (!code) {
      for (let msg = '首次啟用或檔案已更新，請輸入安裝密碼'; ; msg = '安裝密碼錯誤，請重新輸入') {
        const pw = window.prompt(msg);
        if (!pw) return;
        try {
          const aes = await derive(pw);
          code = await decKey(aes);
          await dbOp('readwrite', s => s.put({ key: aes }, 'auth'));
          break;
        } catch (e) {}
      }
    }

    try { localStorage.removeItem('pk-access'); } catch (e) {}

    // 隱藏網頁上多餘的「包裹位置核對」按鈕
    if (!document.getElementById('pk-hide-btn')) {
      const st = document.createElement('style');
      st.id = 'pk-hide-btn';
      st.textContent = '.pk-open{display:none!important}';
      document.head.appendChild(st);
    }

    // 手機模式：攔截產生的網址並直接跳轉到 GitHub 核對頁
    window.__PK_JUMP = isMobile;
    if (isMobile) {
      code = code.replace(
        '_this.addData = function(data, mode) {',
        '_this.addData = function(data, mode) { if (window.__PK_JUMP && /^https:\\/\\//.test(data)) { location.href = data; } '
      );
    }

    const store = {
      get: k => localStorage.getItem(k) || '',
      set: (k, v) => {
        localStorage.setItem(k, v);
        derive(v).then(decKey).then(() => {
          localStorage.removeItem(k);
          document.querySelector('.pk-qr')?.remove();
          alert('清單密碼不可與安裝密碼相同，已自動清除，請按「變更密碼」重設。');
        }).catch(() => {});
        return true;
      },
    };
    new Function('PK_STORE', code)(store);

    const openBtn = document.querySelector('.pk-open');
    if (!openBtn) {
      alert('找不到「信件包裹紀錄」標題或包裹表格，請確認已開啟包裹列表頁面。');
      return;
    }
    openBtn.click();

    // 手機模式：自動按下「手機 QR Code」以觸發資料打包與直接跳轉
    if (isMobile) {
      const qrBtn = [...document.querySelectorAll('#pk-overlay .pk-btn')]
        .find(b => b.textContent.includes('QR Code'));
      if (qrBtn) qrBtn.click();
    }
  } catch (err) {
    console.error(err);
    alert('載入失敗：' + err.message + '\n（若網站限制外部程式，請告訴管理者）');
  }
})();
