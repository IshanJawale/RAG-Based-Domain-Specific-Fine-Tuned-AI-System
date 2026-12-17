// Phone access panel: links and QR codes served by /api/phone.
import { h, clear } from './dom.js';
import { api } from './api.js';
import { openLayer } from './ui.js';

export async function openPhone() {
  const body = h('div', { class: 'panel-body' }, h('p', { text: 'Looking for addresses' }));
  openLayer({ title: 'Phone access', body });
  let data;
  try {
    data = await api.get('/api/phone');
  } catch (e) {
    clear(body).append(h('p', { class: 'form-error', text: e.message }));
    return;
  }
  clear(body);
  if (!data.enabled) {
    body.append(h('p', { text: 'Phone access is turned off. Remove MOBILE_ACCESS=0 from .env and restart the app to turn it on.' }));
    return;
  }
  const view = h('div');
  const show = (link) => clear(view).append(
    h('img', { class: 'qr', src: link.qr, alt: `QR code for ${link.url}`, width: 224, height: 224 }),
    h('p', { class: 'qr-url' }, h('a', { href: link.url, target: '_blank', rel: 'noopener noreferrer', text: link.url })),
    h('p', { class: 'help', text: `Scan with the phone camera. This link is for a ${link.kind}.` }));

  if (!data.links.length) {
    body.append(h('p', { text: 'No network address was found. Connect this computer to Wi-Fi, or turn on Mobile hotspot in Windows settings.' }));
  } else {
    if (data.links.length > 1) {
      const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Link' });
      data.links.forEach((link, i) => {
        const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(i === 0), text: link.label });
        b.addEventListener('click', () => {
          seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          show(link);
        });
        seg.append(b);
      });
      body.append(seg);
    }
    show(data.links[0]);
    body.append(view);
  }
  if (data.tunnel_pending) {
    body.append(h('p', { class: 'help', text: 'An internet link is still being opened. Close this panel and open it again in a few seconds to see it.' }));
  }
}
