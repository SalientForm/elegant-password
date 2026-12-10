import { TYPING_MODES } from '../lib/difficulty';
import { changedFromProfile } from '../lib/modeProfiles';
import { usePasswords } from '../state/PasswordsProvider';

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
      <div className="segmented two" role="group" aria-labelledby="typing-mode-heading">
        {TYPING_MODES.map((m) => (
          <button type="button" key={m.id} className={typingMode === m.id ? 'active' : ''} aria-pressed={typingMode === m.id} onClick={() => setTypingMode(m.id)}>
            {typingMode === m.id && changed ? `${m.label} (changed)` : m.label}
          </button>
        ))}
      </div>
      <p className="hint">
        {TYPING_MODES.find((m) => m.id === typingMode)!.hint} Difficulty scores are for this mode. Picking a mode fills in its options under Requirement
        options; Submit applies them and generates a new sentence (a custom one stays).
        {changed && ' Some options differ from this mode\'s: each says so beside it.'}
      </p>
    </section>
  );
}
