function connectSharedGuide({ snapshot, validate, display, seed, hasDraft, setReadOnly }) {
  const endpoint = 'https://api.github.com/repos/Felix-Chan-12/beijing-family-trip/contents/shared-guide.json';
  const branch = 'main';
  const modeKey = 'bj-family-2027-edit-device';
  const byId = id => document.getElementById(id);
  const status = byId('shared-status');
  const dialog = byId('publish-dialog');
  const form = byId('publish-form');
  const tokenInput = byId('github-token');
  const submit = byId('confirm-publish');
  let prepared;
  let publishing = false;
  let latest;
  let editor = new URLSearchParams(location.search).get('edit') === '1';
  try {
    editor ||= localStorage.getItem(modeKey) === 'true';
  } catch {}
  if (new URLSearchParams(location.search).get('view') === 'shared') editor = false;

  function request(url, options = {}) {
    return fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(120000), ...options });
  }

  async function load() {
    try {
      const response = await request(endpoint + '?ref=' + branch + '&t=' + Date.now(), {
        headers: { Accept: 'application/vnd.github.raw+json' },
      });
      if (response.ok) return await response.json();
      if (response.status !== 404) throw Error('无法连接 GitHub，请稍后重试。');
    } catch {
      // Pages can still serve the published copy if the API is unavailable.
      const cached = await request('./shared-guide.json?t=' + Date.now());
      if (cached.ok) return await cached.json();
      throw Error('暂时无法获取已发布的攻略，请检查网络后刷新。');
    }
    return null;
  }

  function switchURL(editing) {
    const url = new URL(location.href);
    url.searchParams.delete('edit');
    url.searchParams.delete('view');
    url.searchParams.set(editing ? 'edit' : 'view', editing ? '1' : 'shared');
    return url;
  }

  byId('local-edit').onclick = async () => {
    byId('local-edit').disabled = true;
    try {
      if (latest && !(await hasDraft())) await seed(latest);
      localStorage.setItem(modeKey, 'true');
      location.href = switchURL(true);
    } catch {
      status.textContent = '未能启用本机编辑，请检查浏览器储存空间。';
      byId('local-edit').disabled = false;
    }
  };
  byId('shared-view').href = switchURL(false);
  byId('shared-view').target = '_blank';
  byId('shared-view').rel = 'noopener';
  byId('refresh-shared').onclick = () => location.reload();
  byId('shared-view').hidden = !editor;
  byId('publish-guide').hidden = !editor;
  byId('local-edit').hidden = editor;
  byId('local-edit').disabled = !editor;
  byId('refresh-shared').hidden = editor;
  setReadOnly(!editor);

  byId('publish-guide').onclick = async () => {
    status.textContent = '正在准备发布本机攻略…';
    prepared = null;
    submit.disabled = true;
    byId('publish-status').textContent = '正在整理本机攻略和图片…';
    dialog.showModal();
    try {
      const data = await snapshot();
      if (!dialog.open) return;
      prepared = { ...data, publishedAt: new Date().toISOString() };
      byId('publish-status').textContent = '本次将发布 ' + data.images.length + ' 张图片及当前全部攻略。';
      submit.disabled = false;
      tokenInput.focus();
    } catch {
      byId('publish-status').textContent = '未能读取本机攻略或图片，本次尚未发布。请重试。';
    }
  };
  byId('close-publish').onclick = () => dialog.close();
  dialog.addEventListener('cancel', event => { if (publishing) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    tokenInput.value = '';
    prepared = null;
  });

  async function base64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (publishing || !prepared || !tokenInput.value.trim()) return;
    publishing = true;
    submit.disabled = true;
    byId('close-publish').disabled = true;
    const credential = tokenInput.value.trim();
    tokenInput.value = '';
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + credential,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    byId('publish-status').textContent = '正在上传，请保持窗口打开…';
    try {
      const metadata = await request(endpoint + '?ref=' + branch, { headers });
      if (!metadata.ok && metadata.status !== 404) throw new Error(apiError(metadata.status));
      const previous = metadata.ok ? await metadata.json() : null;
      const blob = new Blob([JSON.stringify(prepared)], { type: 'application/json' });
      if (blob.size > 100000000) throw Error('攻略和图片超过 GitHub 单文件的 100 MB 限制，请减少图片后重试。');
      const content = await base64(blob);
      const result = await request(endpoint, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'Publish family trip guide',
          branch, content,
          ...(previous ? { sha: previous.sha } : {}),
        }),
      });
      if (!result.ok) throw Error(apiError(result.status));
      dialog.close();
      status.textContent = '发布成功。手机打开分享链接或刷新页面即可查看。';
    } catch (error) {
      status.textContent = '本次发布未完成，请在发布窗口查看原因。';
      byId('publish-status').textContent = error instanceof TypeError || error.name === 'TimeoutError'
        ? '上传连接中断，请重试。若已提交成功，重试将发布相同内容。'
        : error.message;
      submit.disabled = false;
      tokenInput.focus();
    } finally {
      publishing = false;
      byId('close-publish').disabled = false;
    }
  };

  function apiError(code) {
    if (code === 401 || code === 403) return 'GitHub 授权失败，请确认令牌有效，并允许此仓库的 Contents 读写权限。';
    if (code === 404) return '找不到仓库或没有写入权限，请检查令牌的仓库授权。';
    if (code === 409) return '发布期间仓库有更新，本次未覆盖。请重试发布。';
    if (code === 422) return 'GitHub 未接受更新，请检查仓库的分支规则或图片总大小。';
    return '发布失败（' + code + '），请稍后重试。';
  }

  (async () => {
    status.textContent = editor ? '本机编辑模式，修改后请点「发布更新」。' : '正在读取已发布的攻略…';
    try {
      const raw = await load();
      if (!raw) {
        if (!editor) status.textContent = '还没有已发布的攻略。请在电脑进入本机编辑后发布。';
        return;
      }
      latest = validate(raw);
      if (!editor) {
        await display(latest);
        status.textContent = '已发布版本 · ' + new Date(raw.publishedAt).toLocaleString('zh-CN');
      }
    } catch (error) {
      if (!editor) status.textContent = error.message + ' 当前显示页面内置行程。';
    } finally {
      byId('local-edit').disabled = false;
    }
  })();
}
