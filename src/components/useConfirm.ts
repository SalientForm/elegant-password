import { useState } from 'react';

/**
 * A button that does something that cannot be undone on its second click:
 * the first click arms it, and moving off it disarms it. Returns whether it
 * is armed, and the handlers to spread on the button.
 */
export function useConfirm(act: () => void) {
  const [armed, setArmed] = useState(false);
  const onClick = () => {
    if (armed) act();
    setArmed(!armed);
  };
  return { armed, onClick, onBlur: () => setArmed(false) };
}
