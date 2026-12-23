import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { runFightBench } from './fightBench';
import { stageHost } from './stage';
import './perfLog.css';

/** The fight bench's card (R-PHONE-FIGHT-BENCH-01): which run it is on, then every run side by side, with Copy. */
export default function FightBenchCard(): React.ReactElement | null {
  const [step, setStep] = useState('starting');
  const [sum, setSum] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { void runFightBench(setStep).then(setSum); }, []);
  return createPortal(
    <div className="perflog perfbench" role="status">
      <div className="perflog-head">
        <span>{sum ? 'Fight test done. Take a screenshot.' : `Fight test ${step}. Do not touch.`}</span>
        {sum && (
          <button type="button" className="perflog-btn" onClick={() => {
            void navigator.clipboard?.writeText(sum).then(() => setCopied(true), () => setCopied(false));
          }}>{copied ? 'Copied' : 'Copy'}</button>
        )}
      </div>
      {sum && <pre className="perfbench-sum">{sum}</pre>}
    </div>,
    stageHost(),
  );
}
