import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { crumb } from './crashLog';
import {
  INTRO_END_FADE_MS, INTRO_SKIP_FADE_MS, INTRO_START_CAP_MS,
  introAutoPlays, introSource, introUrl, introVolume, markIntroSeen, probeIntro, setIntroShow, useIntroShow, whenIntroReleased, type IntroShow,
} from './introFilm';
import { holdMusic } from './music';
import { stageHost } from './stage';
import { versusEnabled } from './versus/versusFlag';
import { hasResumableVersusMatch } from './versus/versusStore';
import './introFilm.css';

/** Mounted once in Game. Decides on the first mount whether the film greets this player; otherwise renders nothing. */
export function IntroFilm() {
  const show = useIntroShow();
  useEffect(() => {
    if (introAutoPlays(probeIntro(versusEnabled() && hasResumableVersusMatch()))) setIntroShow('auto');
  }, []);
  return show ? createPortal(<Film key={show} show={show} />, stageHost()) : null;
}

/** `tap`: the browser wants a tap before it plays sound (a phone, a web page nobody has clicked yet). */
type Phase = 'waiting' | 'playing' | 'tap' | 'leaving';

function Film({ show }: { show: Exclude<IntroShow, null> }) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [fadeMs, setFadeMs] = useState(INTRO_SKIP_FADE_MS);
  const act = useRef<{ skip: () => void; play: () => void }>({ skip: () => {}, play: () => {} });

  useEffect(() => {
    const el = video.current;
    if (!el) return undefined;
    let alive = true;
    let leaving = false;
    let started = false;
    let cap = 0;
    let ramp = 0;
    let gone = 0;
    let releaseSrc = (): void => {};

    // The film never leaves by itself: it plays out and rests on its last picture, the logo, until Skip or Esc (owner
    // 2026-12-22). Leaving from the logo is the slower fade.
    const skip = (): void => leave(el.ended ? INTRO_END_FADE_MS : INTRO_SKIP_FADE_MS);
    const leave = (ms: number): void => {
      if (!alive || leaving) return;
      leaving = true;
      window.clearTimeout(cap);
      setFadeMs(ms);
      setPhase('leaving');
      const from = el.volume;
      const t0 = performance.now();
      ramp = window.setInterval(() => { el.volume = from * Math.max(0, 1 - (performance.now() - t0) / ms); }, 40);
      holdMusic(false); // the menu theme rises as the film goes
      gone = window.setTimeout(() => setIntroShow(null), ms);
    };
    const drop = (why: string): void => {
      if (!alive || leaving) return;
      crumb('intro dropped', { why });
      leave(INTRO_SKIP_FADE_MS);
    };
    const play = (): void => {
      if (!alive || leaving) return;
      window.clearTimeout(cap);
      cap = window.setTimeout(() => drop('slow'), INTRO_START_CAP_MS);
      setPhase('waiting');
      holdMusic(true);
      el.volume = introVolume();
      void source.then(() => el.play()).catch((e: unknown) => {
        if (!alive || leaving) return;
        if (e instanceof Error && e.name === 'NotAllowedError') { window.clearTimeout(cap); setPhase('tap'); return; }
        if (e instanceof Error && e.name === 'AbortError') return; // paused before it began (the window was hidden)
        drop(String(e).slice(0, 120));
      });
    };
    act.current = { skip, play };

    const source = introSource(introUrl((t) => el.canPlayType(t))).then((s) => {
      if (!alive) { s.release(); return; }
      releaseSrc = s.release;
      el.src = s.src;
    });
    source.catch(() => { /* play() reports it */ });

    const onPlaying = (): void => {
      window.clearTimeout(cap);
      if (leaving) return;
      setPhase('playing');
      if (!started) { started = true; markIntroSeen(); crumb('intro playing', { show }); }
    };
    const onError = (): void => { if (el.src) drop('media error'); };
    const onHidden = (): void => {
      if (!started || leaving || el.ended) return; // over: it rests on the logo, and play() would start it again
      if (document.hidden) el.pause(); else void el.play().catch(() => { setPhase('tap'); });
    };
    // Nothing under the film hears the keyboard while it is up. Esc skips; Tab, Enter and Space work the button; the
    // window's own keys (F11, anything with Ctrl or Alt) go through.
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F11' || e.ctrlKey || e.altKey || e.metaKey) return;
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); skip(); }
    };
    el.addEventListener('playing', onPlaying);
    el.addEventListener('error', onError);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('keydown', onKey, true);
    const cancel = show === 'watch' ? (play(), (): void => {}) : whenIntroReleased(play);
    return () => {
      alive = false;
      cancel();
      window.clearTimeout(cap);
      window.clearTimeout(gone);
      window.clearInterval(ramp);
      el.removeEventListener('playing', onPlaying);
      el.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey, true);
      el.pause();
      el.removeAttribute('src');
      releaseSrc();
      holdMusic(false);
    };
  }, [show]);

  return (
    <div className={`introfilm${phase === 'leaving' ? ' is-leaving' : ''}`} style={{ transitionDuration: `${fadeMs}ms` }} role="dialog" aria-label="Intro film">
      <video ref={video} className="introfilm-video" playsInline preload="auto" disablePictureInPicture />
      {phase === 'tap' && <button type="button" className="introfilm-btn introfilm-play" onClick={() => act.current.play()}>Play intro</button>}
      <button type="button" className="introfilm-btn introfilm-skip" onClick={() => act.current.skip()}>Skip</button>
    </div>
  );
}
