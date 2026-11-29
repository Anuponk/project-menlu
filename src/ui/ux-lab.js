const preferenceKey = (owner) => 'lumenUxVariantV1:' + owner;

// A capability holder's grant is re-read at safe navigation points (boot, return
// to the foreground), at most once per interval; ordinary accounts have no context
// and are never polled (Free-first #995).
export const UX_LAB_RECHECK_MS = 5 * 60 * 1000;

// Public rollout is a presentation flag, not a user grant. A missing RPC or
// an offline cold start keeps the pre-rollout behavior. A transient failure
// must not reverse a surface already authorized in this document.
export function createPublicV2Rollout({
  getClient,
  onChange = () => {},
  now = () => Date.now(),
  timeout = 1600,
}) {
  let enabled = false;
  let nextRead = -Infinity;
  let pending = null;

  function ensure() {
    const client = getClient();
    if (pending) return pending;
    if (!client || now() < nextRead) return Promise.resolve(enabled);
    pending = (async () => {
      let timer;
      const controller = new AbortController();
      let data;
      try {
        const query = client.rpc('lumen_ux_v2_public');
        const response = await Promise.race([
          typeof query?.abortSignal === 'function' ? query.abortSignal(controller.signal) : query,
          new Promise((resolve) => {
            timer = setTimeout(() => {
              resolve(null);
              controller.abort();
            }, timeout);
          }),
        ]);
        if (!response?.error && typeof response?.data === 'boolean') data = response.data;
      } catch {
        // Continue offline or against an older server; only a boolean can change the mode.
      } finally {
        clearTimeout(timer);
      }
      nextRead = now() + (data === undefined ? 60 * 1000 : UX_LAB_RECHECK_MS);
      if (data !== undefined && data !== enabled) {
        enabled = data;
        onChange();
      }
      return enabled;
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  return { ensure, enabled: () => enabled };
}

export function createUxLab({
  getContext,
  storage,
  busy,
  onChange = () => {},
  now = () => Date.now(),
}) {
  let scope;
  let granted = false;
  let generation = 0;
  let checkedAt = -Infinity;

  function reset() {
    generation++;
    granted = false;
    checkedAt = -Infinity;
    scope = getContext();
    onChange();
  }

  function syncScope() {
    const current = getContext();
    if (current?.owner !== scope?.owner || current?.client !== scope?.client) reset();
  }

  function ready() {
    const current = getContext();
    return (
      granted && !!current && current.owner === scope?.owner && current.client === scope.client
    );
  }

  function preference() {
    if (ready()) {
      try {
        if (storage.getItem(preferenceKey(scope.owner)) === 'v2') return 'v2';
      } catch {}
    }
    return 'v1';
  }

  async function refresh() {
    const current = getContext();
    syncScope();
    if (!current) return false;

    const request = ++generation;
    let allowed = false;
    try {
      const response = await current.client.rpc('lumen_ux_v2_access');
      allowed = !response?.error && response?.data === true;
    } catch {}

    const latest = getContext();
    if (
      request !== generation ||
      !latest ||
      current.owner !== latest.owner ||
      current.client !== latest.client
    ) {
      return false;
    }
    granted = allowed;
    checkedAt = now();
    onChange();
    return granted;
  }

  // Safe-point check: no request without a capability context or within the interval.
  let pending = null;
  async function ensure() {
    syncScope();
    if (!getContext() || now() - checkedAt < UX_LAB_RECHECK_MS) return ready();
    pending ??= refresh().finally(() => {
      pending = null;
    });
    return pending;
  }

  async function select(variant) {
    if (!['v1', 'v2'].includes(variant) || busy() || !ready()) return false;
    if (!(await refresh()) || busy() || !ready()) return false;
    try {
      storage.setItem(preferenceKey(scope.owner), variant);
    } catch {
      return false;
    }
    onChange();
    return true;
  }

  // The rendered variant: V2 only under a fresh grant and an explicit V2 choice.
  const variant = () => (ready() && preference() === 'v2' ? 'v2' : 'v1');

  return { reset, syncScope, refresh, ensure, ready, preference, select, variant };
}

export function mountUxLab({
  host,
  getContext,
  storage,
  busy,
  t,
  publicDefault = () => false,
  onVariant = () => {},
}) {
  if (!host) return null;
  const document = host.ownerDocument;
  const field = document.createElement('fieldset');
  field.hidden = true;
  const name = document.createElement('legend');
  name.dataset.gameText = 'uxLab.title';
  name.textContent = t('uxLab.title');
  const label = document.createElement('label');
  label.dataset.gameText = 'uxLab.preference';
  label.textContent = t('uxLab.preference');
  label.htmlFor = 'uxLabPreference';
  const input = document.createElement('select');
  input.id = label.htmlFor;
  for (const value of ['v1', 'v2']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value.toUpperCase();
    input.append(option);
  }
  const status = document.createElement('small');
  status.setAttribute('role', 'status');
  field.append(name, label, input, status);
  host.append(field);

  function render() {
    field.hidden = publicDefault() || !lab.ready();
    input.disabled = busy();
    input.value = lab.preference();
    status.dataset.gameText = busy() ? 'uxLab.activeAttempt' : 'uxLab.previewActive';
    status.textContent = t(status.dataset.gameText);
    onVariant(lab.variant());
  }

  const lab = createUxLab({ getContext, storage, busy, onChange: render });
  input.addEventListener('change', async () => {
    const value = input.value;
    input.disabled = true;
    await lab.select(value);
    render();
  });
  return { ...lab, render };
}
