import { useState } from 'react';
import { usePhone } from '../api/queries';
import { useUi } from '../stores/ui';
import { Modal } from './Modal';

export function PhonePanel() {
  const open = useUi((s) => s.phoneOpen);
  const close = useUi((s) => s.setPhoneOpen);
  return (
    <Modal open={open} onClose={() => close(false)} title="Phone access">
      <PhoneBody />
    </Modal>
  );
}

function PhoneBody() {
  const phone = usePhone();
  const [picked, setPicked] = useState(0);
  if (phone.isPending) return <p className="muted">Looking for addresses</p>;
  if (phone.isError) return <p className="form-error">{phone.error.message}</p>;
  const data = phone.data;
  if (!data.enabled) {
    return (
      <p>
        Phone access is turned off. Remove MOBILE_ACCESS=0 from .env and restart the app to turn it
        on.
      </p>
    );
  }
  const link = data.links[picked] ?? data.links[0];
  return (
    <div className="phone">
      {!link ? (
        <p>
          No network address was found. Connect this computer to Wi-Fi, or turn on Mobile hotspot in
          Windows settings.
        </p>
      ) : (
        <>
          {data.links.length > 1 ? (
            <div className="seg" role="radiogroup" aria-label="Link">
              {data.links.map((l, i) => (
                <button
                  key={l.url}
                  type="button"
                  role="radio"
                  aria-checked={i === picked}
                  onClick={() => setPicked(i)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          ) : null}
          <div className="qr">
            <img src={link.qr} alt={`QR code for ${link.url}`} width={224} height={224} />
          </div>
          <p className="phone__url">
            <a href={link.url} target="_blank" rel="noopener noreferrer">
              {link.url}
            </a>
          </p>
          <p className="help">Scan with the phone camera. This link is for a {link.kind}.</p>
        </>
      )}
      {data.tunnel_pending ? (
        <p className="help">
          An internet link is still being opened. Close this panel and open it again in a few
          seconds to see it.
        </p>
      ) : null}
    </div>
  );
}
