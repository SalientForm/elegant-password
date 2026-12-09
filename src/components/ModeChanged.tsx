import type { TypingMode } from '../lib/difficulty';
import type { Requirements } from '../lib/generate';
import { modeLabel, optionValueText, PROFILE_LABELS, profileValues, type ProfileKey } from '../lib/modeProfiles';

interface Props {
  /** The option this warning sits beside. */
  option: ProfileKey;
  req: Requirements;
  typingMode: TypingMode;
  onChange: (next: Requirements) => void;
}

/**
 * Beside an option whose value differs from the typing mode's own: the
 * mode's value ("Ten-finger sets this to Moderate") and a button that puts
 * it back. Nothing while they agree. The mode stays picked, marked as
 * changed (TypingMode.tsx); Difficulty is still scored for it.
 */
export function ModeChanged({ option, req, typingMode, onChange }: Props) {
  const own = profileValues(typingMode, req)[option];
  if (req[option] === own) return null;
  const mode = modeLabel(typingMode);
  return (
    <p className="mode-changed">
      <span>
        {mode} sets this to {optionValueText(option, own)}.
      </span>
      <button type="button" className="ghost" aria-label={`Put back ${PROFILE_LABELS[option]} to ${mode}'s`} onClick={() => onChange({ ...req, [option]: own })}>
        Put back
      </button>
    </p>
  );
}
