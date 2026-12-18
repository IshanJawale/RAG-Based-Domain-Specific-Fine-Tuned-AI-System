import { useEffect } from 'react';
import { usePhone } from '../api/queries';
import '../styles/app.css';
import '../styles/art.css';
import '../styles/landing.css';
import { Benchmarks } from '../landing/Benchmarks';
import { Domains } from '../landing/Domains';
import { AskPill, Footer, PhoneSection } from '../landing/Footer';
import { Hero } from '../landing/Hero';
import { LegalScene } from '../landing/LegalScene';
import { LocalPanel } from '../landing/LocalPanel';
import { Nav } from '../landing/Nav';
import { goToScene, ScrollTrigger } from '../landing/scene';
import { Viewfinder } from '../landing/Viewfinder';
import { Wordmark } from '../landing/Wordmark';

export default function Landing() {
  const phone = usePhone();

  useEffect(() => {
    document.documentElement.classList.add('is-landing');
    document.title = 'SEVA AI: domain-adapted AI on your own hardware';
    // pinned scenes measure the page: measure again once the display font is in
    let alive = true;
    void document.fonts.ready.then(() => {
      if (!alive) return;
      ScrollTrigger.refresh();
      // /#how and friends: land on the scene's start once the pinned scenes have measured the page
      const id = window.location.hash.slice(1);
      if (id && document.getElementById(id)) goToScene(id, 'auto');
    });
    return () => {
      alive = false;
      document.documentElement.classList.remove('is-landing');
      document.title = 'SEVA AI';
    };
  }, []);

  // the phone section changes the page height: refresh the triggers after it appears
  const hasPhone = Boolean(phone.data?.enabled && phone.data.links.length > 0);
  useEffect(() => {
    const id = setTimeout(() => ScrollTrigger.refresh(), 200);
    return () => clearTimeout(id);
  }, [hasPhone]);

  return (
    <div className="landing">
      <a className="skip" href="#domains">
        Skip to the domains
      </a>
      <Nav hasPhone={hasPhone} />
      <main>
        <Hero />
        <Wordmark />
        <div id="domains" className="domains">
          <LegalScene />
          <Domains />
        </div>
        <Viewfinder />
        <LocalPanel />
        <Benchmarks />
        <PhoneSection phone={phone.data} />
      </main>
      <Footer />
      <AskPill />
    </div>
  );
}
