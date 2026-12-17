// A message of the catalogue on screen (docs/specs/2026-12-17-configuration-library-design.md §5.5): its text, and its
// tags drawn as the elements they name. It draws from the message's parts (msgNodes, src/lib/messages.ts), never
// from msg()'s string, which cannot tell a tag from a value or an escaped \<code> that only looks like one: a value
// is always text here, so a password or a pasted rule holding "<em>" shows as typed.
//
// Text with no tags needs no component: plain(id, params) is the text, for a text node or an attribute (a title, an
// aria-label, a placeholder).

import { createElement, Fragment, type ReactNode } from 'react';
import { msgNodes, type MessageNode, type MessageParams } from '../lib/messages';

/**
 * What a link in a message is besides its href. Every link in the app's text
 * goes to another site (the licence, zxcvbn, SecLists), so it opens in a new
 * tab and sends no referrer.
 */
const LINK = { target: '_blank', rel: 'noreferrer' } as const;

/** The nodes drawn as React children: text as text, each tag as its element, keyed by its place. */
function draw(nodes: readonly MessageNode[]): ReactNode[] {
  return nodes.map((node, i) =>
    typeof node === 'string' ? node : createElement(node.tag, node.tag === 'a' ? { key: i, href: node.href, ...LINK } : { key: i }, ...draw(node.children)),
  );
}

/** A message by id, filled in with `params`, its <code>, <strong>, <em> and <a href> drawn as elements. */
export function Message({ id, params }: { id: string; params?: MessageParams }) {
  return createElement(Fragment, null, ...draw(msgNodes(id, params)));
}
