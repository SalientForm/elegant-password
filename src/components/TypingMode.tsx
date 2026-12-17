import { TYPING_MODES } from '../lib/difficulty';
import { changedFromProfile } from '../lib/modeProfiles';
import { usePasswords } from '../state/PasswordsProvider';
import { Segmented } from './NumberField';

/**
 * How the passwords will be typed: the first part of the Presets card. Picking a mode fills in the options that
 * suit it (strength, comfort and style; never the site's rules) in the
 * Requirement options, as a draft: every difficulty score on screen (cards,
 * My list, the typing test) previews the mode at once, and Submit applies
 * the mode and its options together, drawing a new sentence (the options
 * reshape it). The options may then be changed freely, even against the
 * mode: it stays picked, marked as changed ("Ten-finger (changed)"), and
 * each option that differs says so beside it, with a button that puts it
 * back (ModeChanged.tsx).
 */
export function TypingMode() {
  const { typingMode, setTypingMode, draft } = usePasswords();
  const changed = changedFromProfile(draft.req, typingMode).length > 0;
  return (
    <section className="typing-mode" aria-labelledby="typing-mode-heading">
      <h3 id="typing-mode-heading">Typing mode</h3>
      <Segmented className="segmented two" labelledBy="typing-mode-heading" options={TYPING_MODES.map((m) => ({ value: m.id, label: typingMode === m.id && changed ? `${m.label} (changed)` : m.label }))} value={typingMode} onPick={setTypingMode} />
      <p className="hint">
        {TYPING_MODES.find((m) => m.id === typingMode)!.hint} Difficulty scores are for this mode. Picking a mode fills in its options under Requirement
        options; Submit applies them and generates a new sentence (a custom one stays).
        {changed && ' Some options differ from this mode\'s: each says so beside it.'}
      </p>
    </section>
  );
}
