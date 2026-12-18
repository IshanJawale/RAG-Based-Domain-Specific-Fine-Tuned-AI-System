import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Phone } from '../api/types';
import { REPO_URL } from './data';
import { gsap, ScrollTrigger, useScene } from './scene';

/** Shown only when /api/phone returns links. */
export function PhoneSection({ phone }: { phone: Phone | undefined }) {
  const [picked, setPicked] = useState(0);
  const ref = useScene<HTMLElement>((root) => {
    ScrollTrigger.create({ id: 'phone', trigger: root, start: 'top top' });
    gsap.from('.phone-scene > *', {
      opacity: 0,
      y: 40,
      duration: 0.9,
      stagger: 0.12,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 70%' },
    });
  });
  const link = phone?.links[picked] ?? phone?.links[0];
  if (!phone?.enabled || !link) return null;
  return (
    <section
      ref={ref}
      id="phone"
      className="scene phone-scene-wrap wash"
      aria-labelledby="phone-title"
    >
      <div className="phone-scene">
        <div className="phone-scene__copy">
          <p className="hud-label">Same page, your phone</p>
          <h2 id="phone-title" className="display">
            Take it
            <br />
            with you.
          </h2>
          <p>
            The laptop stays the backend: models, index and GPU. Scan the code with your phone
            camera and ask from anywhere on the same Wi-Fi or hotspot.
          </p>
          {phone.links.length > 1 ? (
            <div className="seg" role="radiogroup" aria-label="Link">
              {phone.links.map((l, i) => (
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
          <p className="phone-scene__url">
            <a href={link.url} target="_blank" rel="noopener noreferrer">
              {link.url}
            </a>
          </p>
        </div>
        <div className="qr">
          <img src={link.qr} alt={`QR code for ${link.url}`} width={224} height={224} />
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="lfoot wash">
      <div className="lfoot__word outline-word" aria-hidden="true">
        SEVA
      </div>
      <div className="lfoot__cols">
        <div>
          <h2 className="hud-label">SEVA AI</h2>
          <p>
            Domain-adapted AI on your own hardware: one pipeline, one fine-tuned model per field.
            Legal is live; medicine, engineering and finance are next.
          </p>
          <Link to="/legal" className="cta cta--small">
            Open the legal assistant
          </Link>
        </div>
        <div>
          <h2 className="hud-label">Stack</h2>
          <p>
            Qwen3-VL &middot; RS-LoRA fine-tuning &middot; LanceDB &middot; cross-encoder reranking
            &middot; llama.cpp
          </p>
        </div>
        <div>
          <h2 className="hud-label">Project</h2>
          <p>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
              Source on GitHub <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </p>
        </div>
      </div>
      <p className="lfoot__legal">
        SEVA AI is a research and drafting aid, not legal advice. Check statutory references against
        the current law and have a qualified advocate review any document before it is filed or
        sent.
      </p>
    </footer>
  );
}

/** The floating "Ask SEVA" pill, bottom right. */
export function AskPill() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.6);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <Link
      to="/legal"
      className="askpill"
      data-show={show || undefined}
      aria-label="Ask SEVA: open the legal assistant"
      tabIndex={show ? 0 : -1}
    >
      <MessageCircle size={18} aria-hidden="true" /> Ask SEVA
    </Link>
  );
}
