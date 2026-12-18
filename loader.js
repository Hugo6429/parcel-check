// 書籤小工具載入程式：公開檔案，不含任何機密。
// 真正的程式在 postal-web.enc（加密），要啟用密碼才能解開。
(async () => {
  const BASE = 'https://hugo6429.github.io/parcel-check/';
  const KEY = 'pk-access';
  const ask = msg => window.prompt(msg);
  try {
    const res = await fetch(BASE + 'postal-web.enc?t=' + Date.now());
    if (!res.ok) throw new Error('下載失敗 ' + res.status);
    const raw = Uint8Array.from(atob((await res.text()).trim().replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

    const decrypt = async password => {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: raw.slice(0, 16), iterations: 200000, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(16, 28) }, aes, raw.slice(28)));
    };

    let password = localStorage.getItem(KEY) || '', code = null;
    for (let msg = '請輸入啟用密碼'; ; msg = '密碼錯誤或已更新，請重新輸入') {
      if (!password) password = ask(msg);
      if (!password) return;
      try { code = await decrypt(password); break; }
      catch (e) { localStorage.removeItem(KEY); password = ''; }
    }
    localStorage.setItem(KEY, password); // 不想記住密碼的話，刪掉這一行
    const store = { // 程式只拿到「清單密碼」的存取方法，且不能與啟用密碼相同
      get: k => localStorage.getItem(k) || '',
      set: (k, v) => (v === password ? false : (localStorage.setItem(k, v), true)),
    };
    new Function('PK_STORE', code)(store);
    document.querySelector('.pk-open')?.click(); // 載入後直接開啟
  } catch (err) {
    console.error(err);
    alert('載入失敗：' + err.message + '\n（若網站限制外部程式，請告訴管理者）');
  }
})();
