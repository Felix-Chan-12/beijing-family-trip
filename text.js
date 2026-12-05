function createTextEditor(refresh, notify) {
  const key = 'bj-family-2027-text-v1';
  const fields = new Map();
  const dialog = document.getElementById('text-dialog');
  const form = document.getElementById('text-form');
  const list = document.getElementById('text-fields');
  const nodes = [...document.querySelectorAll('[data-text]')];
  const placeholders = [...document.querySelectorAll('[data-placeholder]')];
  let values = {};
  let unsaved = false;

  function text(id, fallback, label) {
    if (!fields.has(id)) fields.set(id, { fallback, label: label ?? fallback });
    return values[id] ?? fallback;
  }
  for (const element of nodes) text(element.dataset.text, element.textContent, element.dataset.label);
  for (const element of placeholders) text(element.dataset.placeholder, element.placeholder);

  function apply() {
    for (const element of nodes) element.textContent = text(element.dataset.text, fields.get(element.dataset.text).fallback);
    for (const element of placeholders) element.placeholder = text(element.dataset.placeholder, fields.get(element.dataset.placeholder).fallback);
    document.title = text('page-title', '陪爸妈游北京');
  }

  function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    const result = {};
    for (const [id, value] of Object.entries(data)) {
      if (!fields.has(id) || typeof value !== 'string') throw Error();
      if (id.startsWith('color-') && value !== '' && !/^#[0-9a-f]{6}$/i.test(value)) throw Error();
      result[id] = value;
    }
    return result;
  }

  function load() {
    const raw = localStorage.getItem(key);
    return raw ? validate(JSON.parse(raw)) : {};
  }

  function save(changes) {
    try {
      if (!unsaved) values = load();
    } catch {}
    for (const [id, value] of Object.entries(changes)) {
      if (value === fields.get(id).fallback) delete values[id];
      else values[id] = value;
    }
    let saved = false;
    try {
      localStorage.setItem(key, JSON.stringify(values));
      saved = true;
    } catch {}
    unsaved = !saved;
    apply();
    refresh();
    if(saved)window.dispatchEvent(new Event('guidechange'));
    return saved;
  }

  function open() {
    list.replaceChildren();
    for (const [id, { fallback, label }] of fields) {
      if (id.startsWith('color-') || /^card-(\d|return-|weather-)/.test(id)) continue;
      const field = document.createElement('label');
      const input = document.createElement(fallback.length > 42 ? 'textarea' : 'input');
      input.name = id;
      input.value = values[id] ?? fallback;
      field.append(label, input);
      list.append(field);
    }
    dialog.showModal();
  }
  document.getElementById('edit-page').onclick = open;
  document.getElementById('close-text').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const changes = {};
    for (const [id, value] of new FormData(form)) {
      if (value !== text(id, fields.get(id).fallback)) changes[id] = value;
    }
    dialog.close();
    if (Object.keys(changes).length) notify(save(changes));
  };
  window.addEventListener('storage', event => {
    if (document.body.classList.contains('shared-view')) return;
    if (event.key !== key || unsaved || dialog.open || document.getElementById('editor').open) return;
    try {
      values = load();
      apply();
      refresh();
    } catch {}
  });
  return {
    text, validate, save,
    display(next) {
      values = next;
      apply();
      refresh();
    },
    init() {
      try { values = load(); } catch {}
      apply();
      refresh();
    },
    get values() { return values; },
  };
}
