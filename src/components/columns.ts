// The Passwords page's three columns, by name: the shell's phone bar
// (src/App.tsx) shows them as tabs before the page itself has loaded.

import { plain } from '../lib/messages';
import { panelId } from './controls';

export type Column = 'options' | 'suggestions' | 'list';
/** The three columns in order, each with its class; its label (shell.column.<id>) is the button it shrinks to when there is no room for all three. */
const COLUMNS: { id: Column; className: string }[] = [
  { id: 'options', className: 'sidebar' },
  { id: 'suggestions', className: 'results' },
  { id: 'list', className: 'aside' },
];
/** The columns with their labels, as the phone bar's tabs and the strips name them. */
export const columnTabs = () => COLUMNS.map((c) => ({ ...c, label: plain(`shell.column.${c.id}`) }));
/** A column's element id: the panel the matching tab in the phone bar controls. */
export const columnId = (id: Column) => panelId('section', id);
