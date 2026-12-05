function createNotesImages(editor, activeCard, validCard, text) {
  const gallery = editor.querySelector('#note-images');
  const picker = editor.querySelector('#image-file');
  const status = editor.querySelector('#image-status');
  const types = /^image\/(png|jpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon)$/;
  const maxSize = 20 * 1024 * 1024;
  let database;
  let revision = 0;
  let urls = [];
  let pending = Promise.resolve();
  let shared = null;

  function openDatabase() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open('bj-family-2027-note-images', 1);
        request.onupgradeneeded = () => {
          const store = request.result.createObjectStore('images', { keyPath: 'id' });
          store.createIndex('card', 'card');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => {
        database = undefined;
        throw error;
      });
    }
    return database;
  }

  async function transaction(mode, run) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('images', mode);
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error);
      const request = run(tx.objectStore('images'));
    });
  }

  function enqueue(run) {
    const operation = pending.then(run);
    pending = operation.catch(() => {});
    return operation;
  }

  function clear() {
    revision++;
    gallery.replaceChildren();
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
  }

  async function render(card) {
    clear();
    const current = revision;
    try {
      const images = shared === null
        ? await transaction('readonly', store => store.index('card').getAll(card))
        : shared.filter(image => image.card === card);
      if (current !== revision || activeCard() !== card) return;
      images.sort((a, b) => a.created - b.created);
      images.forEach(({ id, name, blob }, index) => {
        const item = document.createElement('figure');
        const image = document.createElement('img');
        const url = URL.createObjectURL(blob);
        urls.push(url);
        image.src = url;
        image.alt = name || text('note-image-name', '攻略图片') + ' ' + (index + 1);
        const preview = document.createElement('a');
        preview.href = url;
        preview.target = '_blank';
        preview.rel = 'noopener';
        preview.setAttribute('aria-label', text('view-image', '查看原图') + ' · ' + image.alt);
        preview.append(image);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'plain';
        remove.textContent = text('remove-image', '移除图片');
        remove.setAttribute('aria-label', remove.textContent + ' · ' + image.alt);
        remove.onclick = async () => {
          try {
            await enqueue(() => transaction('readwrite', store => store.delete(id)));
            window.dispatchEvent(new Event('guidechange'));
            if (activeCard() !== card) return;
            status.textContent = text('image-removed', '已移除图片。');
            await render(card);
          } catch {
            if (activeCard() === card) status.textContent = text('image-delete-failed', '未能移除图片，请重试。');
          }
        };
        item.append(preview);
        if (shared === null) item.append(remove);
        gallery.append(item);
      });
    } catch {
      if (current === revision && activeCard() === card) status.textContent = text('image-load-failed', '当前浏览器无法读取攻略图片。');
    }
  }

  function acceptable(blob) {
    return types.test(blob.type) && blob.size > 0 && blob.size <= maxSize;
  }

  async function attach(files) {
    if (shared !== null) return;
    const card = activeCard();
    if (!card || !files.length) return;
    const supported = files.filter(acceptable);
    try {
      await enqueue(() => supported.length && transaction('readwrite', store => {
        for (const blob of supported) {
          store.add({ id: crypto.randomUUID(), card, name: blob.name, blob, created: Date.now() });
        }
      }));
      if(supported.length)window.dispatchEvent(new Event('guidechange'));
      if (activeCard() !== card) return;
      status.textContent = supported.length === files.length
        ? text('images-saved', '图片已保存。')
        : text('image-invalid', '已跳过不支持的图片或超过 20 MB 的文件。');
      await render(card);
    } catch {
      if (activeCard() === card) status.textContent = text('image-save-failed', '图片未保存，请检查浏览器储存空间后重试。');
    }
  }

  editor.addEventListener('paste', event => {
    const clipboard = event.clipboardData;
    const files = [...(clipboard?.files ?? [])].filter(file => file.type.startsWith('image/'));
    if (!files.length) {
      for (const item of clipboard?.items ?? []) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
    }
    if (!files.length) return;
    event.preventDefault();
    attach(files);
  });
  editor.querySelector('#choose-image').onclick = () => picker.click();
  picker.onchange = () => {
    attach([...picker.files]);
    picker.value = '';
  };

  function dataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  return {
    open(card) {
      status.textContent = '';
      render(card);
    },
    clear,
    async hasImages() {
      await pending;
      return (await transaction('readonly', store => store.count())) > 0;
    },
    showShared(images) {
      shared = images;
      if (activeCard()) render(activeCard());
    },
    replace(images) {
      return enqueue(() => transaction('readwrite', store => {
        store.clear();
        for (const record of images) store.put(record);
      }));
    },
    async export() {
      await pending;
      const images = shared === null ? await transaction('readonly', store => store.getAll()) : shared;
      return Promise.all(images.map(async ({ blob, ...record }) => ({ ...record, data: await dataURL(blob) })));
    },
    validate(images) {
      if (!Array.isArray(images)) throw Error();
      const seen = new Set();
      return images.map(record => {
        if (!record) throw Error();
        const { id, card, name, created, data } = record;
        if (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id) || seen.has(id) ||
          !validCard(card) || typeof name !== 'string' || !Number.isFinite(created) || typeof data !== 'string') throw Error();
        const match = /^data:(image\/[\w.\-]+);base64,([\s\S]+)$/.exec(data);
        if (!match || !types.test(match[1]) || match[2].length > Math.ceil(maxSize / 3) * 4) throw Error();
        const blob = new Blob([Uint8Array.from(atob(match[2]), char => char.charCodeAt(0))], { type: match[1] });
        if (!acceptable(blob)) throw Error();
        seen.add(id);
        return { id, card, name, created, blob };
      });
    },
    async import(images) {
      await enqueue(() => images.length && transaction('readwrite', store => {
        for (const record of images) store.put(record);
      }));
      if(images.length)window.dispatchEvent(new Event('guidechange'));
    },
  };
}
