import { useCallback, useState } from 'react';
import { playerLobbySeat, lobbyIsUnrated, lobbyIsUnranked, type RunState } from '@game/sim';
import { Card } from './Card';
import { liveBoardView } from './instView';
import { Icon } from './Icon';
import { useGame } from './store';
import { sfx } from './sfx';
import { startReplay } from './replay/replayPlayer';
import { unratedReasonOf, useRankSource } from './rank/rankSource';
import { ProgressionPostgame } from './progression/ProgressionPostgame';
import { MatchDetailsDialog } from './matchDetails/MatchScoreboard';
import { GauntletEndScreen } from './gauntlet/GauntletEndScreen';
import { PostGameGround, postGameLocation } from './locationReveal/postGame';
import { PostGameScreen } from './postGame/PostGameScreen';
import { clearSimEnding, useSimEnding } from './postGame/simEnding';

/** A live `CardView` for a final-warband minion — shared with the final-board capture (see `liveBoardView`),
 *  so scaling cards show their *accumulated* magnitude at run's end, not the printed base. */
const boardView = liveBoardView;

/** 1st, 2nd, 3rd, 4th… — the only number a lobby result is actually about. */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/**
 * The LOBBY end screen (owner ask 2026-07-29: "literally only show your placement and final board").
 *
 * Where you finished, and what you finished with.
 */
function LobbyEndScreen({ lobby, run, onPlayAgain }: {
  lobby: NonNullable<RunState['lobby']>;
  run: RunState;
  onPlayAgain: () => void;
}): JSX.Element {
  const seat = playerLobbySeat(lobby);
  const place = seat.placement ?? lobby.seats.filter((x) => x.alive).length;
  const won = place === 1;
  // The placement's rating change (the ladder's ONLY rating source since 2026-07-31) — lands a tick after the
  // phase flips, so this renders reactively: nothing, then the number counts in.
  const lastRating = useGame((s) => s.lastRating);
  // REPLAY VIEWER (v2): the just-finished run's state replay — stashed by the run-end block a tick after the
  // phase flips (same deferral as the rating), so the Rewatch button pops in once it lands.
  const lastReplay = useGame((s) => s.lastReplay);
  const canRewatch = !!lastReplay && lastReplay.seed === run.seed;
  // MEDAL RANK (2026-09-20): the store's rank slice (rules branch) — null until it merges, in which case the
  // legacy rating block below still renders. Practice is always unrated, whatever the slice says. The rank
  // screen shows NO warband and no Rewatch (owner 2026-09-20) — Rewatch stays reachable from Recent Games.
  const rankSource = useRankSource();
  // MATCH DETAILS (owner ask 2026-09-28): the table at the moment this run ended, recorded by the run-end block a
  // tick after the phase flips (so the button pops in once it lands). Keyed by seed: never another run's record.
  const match = useGame((s) => (s.lastMatch && s.lastMatch.seed === run.seed ? s.lastMatch.details : null));
  // "Calculating Score" (strength v2): Continue waits while this finished game is scored for the pool.
  const scoring = useGame((s) => s.runScoring);
  const [showMatch, setShowMatch] = useState(false);
  const closeMatch = useCallback(() => setShowMatch(false), []);
  const openMatch = useCallback(() => { sfx.tick(); setShowMatch(true); }, []);
  const matchDialog = showMatch && match ? <MatchDetailsDialog details={match} onClose={closeMatch} /> : null;
  const warband = (
    <>
      <div className="endboardlabel">Final warband</div>
      <div className="endboard">
        {run.board.length === 0
          ? <span className="endempty">— empty —</span>
          : run.board.map((m) => <Card key={m.uid} card={boardView(m, run, true)} suppressPop onBoard />)}
      </div>
    </>
  );
  // OFFLINE = UNRATED (owner 2026-09-28): a ranked lobby with no recorded player run at the table ranks nothing,
  // and says why, the way Practice does.
  const noOpponents = run.mode === 'lobby' && lobbyIsUnrated(lobby);
  // THE POST-GAME SCREEN stands at the place the game was played (postGame.tsx), as hero select did.
  const at = postGameLocation(run);
  const ground = at ? <PostGameGround key={at.id} location={at} /> : null;
  // A SIMULATED ENDING (DEV, the Scene Builder's "Play ending", postGame/simEnding.ts): its made-up rank in place of the real one.
  const sim = useSimEnding();
  if (run.mode === 'practice' || noOpponents || rankSource || sim.active) {
    const practice = sim.active ? !sim.rank : run.mode === 'practice' || noOpponents;
    // THE POST-GAME SCREEN (owner 2026-11-27, postGame/PostGameScreen.tsx): the result (placement, rank, Account XP), then the
    // whole lobby, at Terys Gate. The rank sequence and the Account XP inside it are RankScreen's, as before.
    return (
      <PostGameScreen
        run={run}
        place={place}
        seatCount={lobby.seats.length}
        practice={practice}
        submission={practice ? 'unrated' : sim.active ? 'confirmed' : rankSource!.submission}
        result={practice ? null : sim.active ? sim.rank : rankSource!.result}
        current={practice ? null : sim.active ? sim.rank!.before : rankSource!.current}
        error={practice || sim.active ? undefined : rankSource!.error}
        unratedReason={unratedReasonOf(run.mode, noOpponents, lobbyIsUnranked(lobby))}
        runId={sim.active ? sim.rank?.runId ?? `sim-${run.seed}` : rankSource?.runId ?? rankSource?.result?.runId ?? String(run.seed)}
        onRetry={practice || sim.active ? undefined : rankSource!.retry}
        match={match}
        scoring={scoring}
        onContinue={() => { clearSimEnding(); onPlayAgain(); }} // a simulated ending's made-up rank and XP leave with it
        onRewatch={canRewatch ? () => startReplay(lastReplay!) : undefined}
      />
    );
  }
  return (
    <div className={`heroselect endscreen lobbyend${won ? ' won' : ''}${at ? ' at-place' : ''}`}>
      {ground}
      <div className="hsbox endbox">
        <div className="endplace" aria-label={`Finished ${ordinal(place)} of ${lobby.seats.length}`}>
          <span className="endplace-num">{ordinal(place)}</span>
          <span className="endplace-of">of {lobby.seats.length}</span>
        </div>
        {run.mode === 'lobby' && lastRating && (
          <div className={`endmmr${lastRating.ratingDelta >= 0 ? ' up' : ' down'}`} aria-label="Rating change">
            <span className="endmmr-now">{lastRating.ratingAfter}</span>
            <span className="endmmr-delta">{lastRating.ratingDelta >= 0 ? '+' : ''}{lastRating.ratingDelta}</span>
            <span className="endmmr-label">Rating</span>
          </div>
        )}
        {warband}
        <button className="endplay pressable" onClick={onPlayAgain}>Play Again</button>
        {/* Watch back the run that just ended — exiting the replay restores this end screen untouched. */}
        {canRewatch && (
          <button className="endplay pressable ghost" onClick={() => startReplay(lastReplay!)}>Rewatch</button>
        )}
        {match && (
          <button type="button" className="rankend-details pressable" onClick={openMatch}>
            <Icon name="board" />Match details
          </button>
        )}
      </div>
      {matchDialog}
    </div>
  );
}

/**
 * TUTORIAL GRADUATION — the Learn Ascent course finishes on a note of "you've got this", not a placement.
 * A tutorial run carries a lobby (so it reaches the same end phase), but a rank-of-8 is meaningless here and a
 * "FALLEN" verdict would be actively discouraging — the point was to learn, and the player did. So the course
 * gets its own end card: a congratulation, the warband they built, and a single button into the real game.
 */
function FinalWarbandScreen({ run, title, done, onDone, won = false }: { run: RunState; title: string; done: string; onDone: () => void; won?: boolean }): JSX.Element {
  return (
    <div className={`heroselect endscreen${won ? ' won tutgrad' : ''}`}>
      <div className="hsbox endbox">
        <h1 className="disp hstitle">{title}</h1>
        <div className="endboard">
          {run.board.length === 0
            ? <span className="endempty">— empty —</span>
            : run.board.map((m) => <Card key={m.uid} card={boardView(m, run, true)} suppressPop onBoard />)}
        </div>
        {won && <ProgressionPostgame localKey={String(run.seed)} active />}
        <button className="endplay pressable" onClick={onDone}>{done}</button>
      </div>
    </div>
  );
}

/** The end of a run, whatever it was: every mode's run ends here. */
export function EndScreen() {
  const run = useGame((s) => s.run);
  const openTitle = useGame((s) => s.openTitle);
  // The tutorial and the Gauntlet come before the lobby branch: both runs carry a lobby, but a placement is the wrong
  // verdict for a course you just LEARNED or a stage you cleared.
  if (run.mode === 'tutorial') return <FinalWarbandScreen run={run} title="Tutorial Complete" done="Enter Ascent" onDone={openTitle} won />;
  if (run.mode === 'gauntlet') return <GauntletEndScreen run={run} />;
  if (run.lobby) return <LobbyEndScreen lobby={run.lobby} run={run} onPlayAgain={openTitle} />;
  // A run with no lobby (an old saved scenario; no mode makes one): its warband and a way out.
  return <FinalWarbandScreen run={run} title="Run Complete" done="Play Again" onDone={openTitle} />;
}
