#!/usr/bin/env node
/**
 * The check of the process documents: the roadmap, the TODO list, the log and the architecture document, the front matter and
 * the Item line of every spec and plan, and the document set. Node and git alone: it runs in a repository without
 * Workspace Wayfinder, and in a worktree that leaves the workspace out.
 *
 * This file is the same in each process skill (`document-repo`, `roadmap`, `spec-and-plan`, `todo`), and is built from the
 * kit's `check/process/`: do not edit an installed copy. `document-repo`'s other scripts import from it.
 *
 * Where the repository runs the workspace, all eight documents are required. Elsewhere one that is missing, or not in the
 * format, is a note. Placeholders are printed after the OK line and do not fail it; --strict fails on them.
 *
 * Usage (from the repository): node .agents/skills/todo/scripts/check-process.mjs [--strict]
 * These check nothing, and do one thing each:
 *   --paths                                 where the repository keeps each document, its specs and its plans
 *   --new-id todo | milestone | phase <M>   a new id; <M> is the phase's milestone
 *   --renumber <phase id> [--to <n>]        the phase under the milestone it stands in, everywhere it is named
 *   --move [--answers <file>]               the lists from before 0.8.0 in the format since; what the documents do not say
 *                                           it prints as questions first, for <file> to give back with every answer filled in
 *   --hook <event>                          what the git hooks run (hook.mjs): the planning documents as they are committed
 *   --pointer                               the pointer of a workspace that is a submodule, set to what its repository has pushed
 * --renumber and --move only say what they would write; with --write they write it.
 */

/*
 * It holds the package yaml (https://eemeli.org/yaml):
 *
 * Copyright Eemeli Aro <eemeli@gmail.com>
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */
import { existsSync, readFileSync, realpathSync, readdirSync, statSync, writeFileSync, mkdtempSync, mkdirSync, symlinkSync, rmSync, renameSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import require$$0 from "process";
import require$$0$1 from "buffer";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
function localDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const today = localDate(/* @__PURE__ */ new Date());
function modifiedDateRule(problems, label, value2) {
  if (!value2 || Number.isNaN(Date.parse(value2))) {
    problems.push(`${label} missing or not an ISO date`);
    return;
  }
  if (value2 > today) problems.push(`${label}=${value2} is in the future (today is ${today})`);
}
var dist = {};
var composer = {};
var directives = {};
var identity = {};
var hasRequiredIdentity;
function requireIdentity() {
  if (hasRequiredIdentity) return identity;
  hasRequiredIdentity = 1;
  const ALIAS = Symbol.for("yaml.alias");
  const DOC = Symbol.for("yaml.document");
  const MAP = Symbol.for("yaml.map");
  const PAIR = Symbol.for("yaml.pair");
  const SCALAR = Symbol.for("yaml.scalar");
  const SEQ = Symbol.for("yaml.seq");
  const NODE_TYPE = Symbol.for("yaml.node.type");
  const isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
  const isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
  const isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
  const isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
  const isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
  const isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
  function isCollection(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case MAP:
        case SEQ:
          return true;
      }
    return false;
  }
  function isNode(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case ALIAS:
        case MAP:
        case SCALAR:
        case SEQ:
          return true;
      }
    return false;
  }
  const hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;
  identity.ALIAS = ALIAS;
  identity.DOC = DOC;
  identity.MAP = MAP;
  identity.NODE_TYPE = NODE_TYPE;
  identity.PAIR = PAIR;
  identity.SCALAR = SCALAR;
  identity.SEQ = SEQ;
  identity.hasAnchor = hasAnchor;
  identity.isAlias = isAlias;
  identity.isCollection = isCollection;
  identity.isDocument = isDocument;
  identity.isMap = isMap;
  identity.isNode = isNode;
  identity.isPair = isPair;
  identity.isScalar = isScalar;
  identity.isSeq = isSeq;
  return identity;
}
var visit = {};
var hasRequiredVisit;
function requireVisit() {
  if (hasRequiredVisit) return visit;
  hasRequiredVisit = 1;
  var identity2 = requireIdentity();
  const BREAK = Symbol("break visit");
  const SKIP = Symbol("skip children");
  const REMOVE = Symbol("remove node");
  function visit$1(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (identity2.isDocument(node)) {
      const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      visit_(null, node, visitor_, Object.freeze([]));
  }
  visit$1.BREAK = BREAK;
  visit$1.SKIP = SKIP;
  visit$1.REMOVE = REMOVE;
  function visit_(key, node, visitor, path2) {
    const ctrl = callVisitor(key, node, visitor, path2);
    if (identity2.isNode(ctrl) || identity2.isPair(ctrl)) {
      replaceNode(key, path2, ctrl);
      return visit_(key, ctrl, visitor, path2);
    }
    if (typeof ctrl !== "symbol") {
      if (identity2.isCollection(node)) {
        path2 = Object.freeze(path2.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = visit_(i, node.items[i], visitor, path2);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (identity2.isPair(node)) {
        path2 = Object.freeze(path2.concat(node));
        const ck = visit_("key", node.key, visitor, path2);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = visit_("value", node.value, visitor, path2);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  async function visitAsync(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (identity2.isDocument(node)) {
      const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      await visitAsync_(null, node, visitor_, Object.freeze([]));
  }
  visitAsync.BREAK = BREAK;
  visitAsync.SKIP = SKIP;
  visitAsync.REMOVE = REMOVE;
  async function visitAsync_(key, node, visitor, path2) {
    const ctrl = await callVisitor(key, node, visitor, path2);
    if (identity2.isNode(ctrl) || identity2.isPair(ctrl)) {
      replaceNode(key, path2, ctrl);
      return visitAsync_(key, ctrl, visitor, path2);
    }
    if (typeof ctrl !== "symbol") {
      if (identity2.isCollection(node)) {
        path2 = Object.freeze(path2.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = await visitAsync_(i, node.items[i], visitor, path2);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (identity2.isPair(node)) {
        path2 = Object.freeze(path2.concat(node));
        const ck = await visitAsync_("key", node.key, visitor, path2);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = await visitAsync_("value", node.value, visitor, path2);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  function initVisitor(visitor) {
    if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
      return Object.assign({
        Alias: visitor.Node,
        Map: visitor.Node,
        Scalar: visitor.Node,
        Seq: visitor.Node
      }, visitor.Value && {
        Map: visitor.Value,
        Scalar: visitor.Value,
        Seq: visitor.Value
      }, visitor.Collection && {
        Map: visitor.Collection,
        Seq: visitor.Collection
      }, visitor);
    }
    return visitor;
  }
  function callVisitor(key, node, visitor, path2) {
    if (typeof visitor === "function")
      return visitor(key, node, path2);
    if (identity2.isMap(node))
      return visitor.Map?.(key, node, path2);
    if (identity2.isSeq(node))
      return visitor.Seq?.(key, node, path2);
    if (identity2.isPair(node))
      return visitor.Pair?.(key, node, path2);
    if (identity2.isScalar(node))
      return visitor.Scalar?.(key, node, path2);
    if (identity2.isAlias(node))
      return visitor.Alias?.(key, node, path2);
    return void 0;
  }
  function replaceNode(key, path2, node) {
    const parent = path2[path2.length - 1];
    if (identity2.isCollection(parent)) {
      parent.items[key] = node;
    } else if (identity2.isPair(parent)) {
      if (key === "key")
        parent.key = node;
      else
        parent.value = node;
    } else if (identity2.isDocument(parent)) {
      parent.contents = node;
    } else {
      const pt = identity2.isAlias(parent) ? "alias" : "scalar";
      throw new Error(`Cannot replace node with ${pt} parent`);
    }
  }
  visit.visit = visit$1;
  visit.visitAsync = visitAsync;
  return visit;
}
var hasRequiredDirectives;
function requireDirectives() {
  if (hasRequiredDirectives) return directives;
  hasRequiredDirectives = 1;
  var identity2 = requireIdentity();
  var visit2 = requireVisit();
  const escapeChars = {
    "!": "%21",
    ",": "%2C",
    "[": "%5B",
    "]": "%5D",
    "{": "%7B",
    "}": "%7D"
  };
  const escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
  class Directives {
    constructor(yaml, tags2) {
      this.docStart = null;
      this.docEnd = false;
      this.yaml = Object.assign({}, Directives.defaultYaml, yaml);
      this.tags = Object.assign({}, Directives.defaultTags, tags2);
    }
    clone() {
      const copy = new Directives(this.yaml, this.tags);
      copy.docStart = this.docStart;
      return copy;
    }
    /**
     * During parsing, get a Directives instance for the current document and
     * update the stream state according to the current version's spec.
     */
    atDocument() {
      const res = new Directives(this.yaml, this.tags);
      switch (this.yaml.version) {
        case "1.1":
          this.atNextDocument = true;
          break;
        case "1.2":
          this.atNextDocument = false;
          this.yaml = {
            explicit: Directives.defaultYaml.explicit,
            version: "1.2"
          };
          this.tags = Object.assign({}, Directives.defaultTags);
          break;
      }
      return res;
    }
    /**
     * @param onError - May be called even if the action was successful
     * @returns `true` on success
     */
    add(line, onError) {
      if (this.atNextDocument) {
        this.yaml = { explicit: Directives.defaultYaml.explicit, version: "1.1" };
        this.tags = Object.assign({}, Directives.defaultTags);
        this.atNextDocument = false;
      }
      const parts = line.trim().split(/[ \t]+/);
      const name = parts.shift();
      switch (name) {
        case "%TAG": {
          if (parts.length !== 2) {
            onError(0, "%TAG directive should contain exactly two parts");
            if (parts.length < 2)
              return false;
          }
          const [handle, prefix] = parts;
          this.tags[handle] = prefix;
          return true;
        }
        case "%YAML": {
          this.yaml.explicit = true;
          if (parts.length !== 1) {
            onError(0, "%YAML directive should contain exactly one part");
            return false;
          }
          const [version] = parts;
          if (version === "1.1" || version === "1.2") {
            this.yaml.version = version;
            return true;
          } else {
            const isValid = /^\d+\.\d+$/.test(version);
            onError(6, `Unsupported YAML version ${version}`, isValid);
            return false;
          }
        }
        default:
          onError(0, `Unknown directive ${name}`, true);
          return false;
      }
    }
    /**
     * Resolves a tag, matching handles to those defined in %TAG directives.
     *
     * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
     *   `'!local'` tag, or `null` if unresolvable.
     */
    tagName(source, onError) {
      if (source === "!")
        return "!";
      if (source[0] !== "!") {
        onError(`Not a valid tag: ${source}`);
        return null;
      }
      if (source[1] === "<") {
        const verbatim = source.slice(2, -1);
        if (verbatim === "!" || verbatim === "!!") {
          onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
          return null;
        }
        if (source[source.length - 1] !== ">")
          onError("Verbatim tags must end with a >");
        return verbatim;
      }
      const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
      if (!suffix)
        onError(`The ${source} tag has no suffix`);
      const prefix = this.tags[handle];
      if (prefix) {
        try {
          return prefix + decodeURIComponent(suffix);
        } catch (error) {
          onError(String(error));
          return null;
        }
      }
      if (handle === "!")
        return source;
      onError(`Could not resolve tag: ${source}`);
      return null;
    }
    /**
     * Given a fully resolved tag, returns its printable string form,
     * taking into account current tag prefixes and defaults.
     */
    tagString(tag) {
      for (const [handle, prefix] of Object.entries(this.tags)) {
        if (tag.startsWith(prefix))
          return handle + escapeTagName(tag.substring(prefix.length));
      }
      return tag[0] === "!" ? tag : `!<${tag}>`;
    }
    toString(doc) {
      const lines2 = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
      const tagEntries = Object.entries(this.tags);
      let tagNames;
      if (doc && tagEntries.length > 0 && identity2.isNode(doc.contents)) {
        const tags2 = {};
        visit2.visit(doc.contents, (_key, node) => {
          if (identity2.isNode(node) && node.tag)
            tags2[node.tag] = true;
        });
        tagNames = Object.keys(tags2);
      } else
        tagNames = [];
      for (const [handle, prefix] of tagEntries) {
        if (handle === "!!" && prefix === "tag:yaml.org,2002:")
          continue;
        if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
          lines2.push(`%TAG ${handle} ${prefix}`);
      }
      return lines2.join("\n");
    }
  }
  Directives.defaultYaml = { explicit: false, version: "1.2" };
  Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
  directives.Directives = Directives;
  return directives;
}
var Document = {};
var Alias = {};
var anchors = {};
var hasRequiredAnchors;
function requireAnchors() {
  if (hasRequiredAnchors) return anchors;
  hasRequiredAnchors = 1;
  var identity2 = requireIdentity();
  var visit2 = requireVisit();
  function anchorIsValid(anchor) {
    if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
      const sa = JSON.stringify(anchor);
      const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
      throw new Error(msg);
    }
    return true;
  }
  function anchorNames(root) {
    const anchors2 = /* @__PURE__ */ new Set();
    visit2.visit(root, {
      Value(_key, node) {
        if (node.anchor)
          anchors2.add(node.anchor);
      }
    });
    return anchors2;
  }
  function findNewAnchor(prefix, exclude) {
    for (let i = 1; true; ++i) {
      const name = `${prefix}${i}`;
      if (!exclude.has(name))
        return name;
    }
  }
  function createNodeAnchors(doc, prefix) {
    const aliasObjects = [];
    const sourceObjects = /* @__PURE__ */ new Map();
    let prevAnchors = null;
    return {
      onAnchor: (source) => {
        aliasObjects.push(source);
        prevAnchors ?? (prevAnchors = anchorNames(doc));
        const anchor = findNewAnchor(prefix, prevAnchors);
        prevAnchors.add(anchor);
        return anchor;
      },
      /**
       * With circular references, the source node is only resolved after all
       * of its child nodes are. This is why anchors are set only after all of
       * the nodes have been created.
       */
      setAnchors: () => {
        for (const source of aliasObjects) {
          const ref = sourceObjects.get(source);
          if (typeof ref === "object" && ref.anchor && (identity2.isScalar(ref.node) || identity2.isCollection(ref.node))) {
            ref.node.anchor = ref.anchor;
          } else {
            const error = new Error("Failed to resolve repeated object (this should not happen)");
            error.source = source;
            throw error;
          }
        }
      },
      sourceObjects
    };
  }
  anchors.anchorIsValid = anchorIsValid;
  anchors.anchorNames = anchorNames;
  anchors.createNodeAnchors = createNodeAnchors;
  anchors.findNewAnchor = findNewAnchor;
  return anchors;
}
var Node = {};
var applyReviver = {};
var hasRequiredApplyReviver;
function requireApplyReviver() {
  if (hasRequiredApplyReviver) return applyReviver;
  hasRequiredApplyReviver = 1;
  function applyReviver$1(reviver, obj, key, val) {
    if (val && typeof val === "object") {
      if (Array.isArray(val)) {
        for (let i = 0, len = val.length; i < len; ++i) {
          const v0 = val[i];
          const v1 = applyReviver$1(reviver, val, String(i), v0);
          if (v1 === void 0)
            delete val[i];
          else if (v1 !== v0)
            val[i] = v1;
        }
      } else if (val instanceof Map) {
        for (const k of Array.from(val.keys())) {
          const v0 = val.get(k);
          const v1 = applyReviver$1(reviver, val, k, v0);
          if (v1 === void 0)
            val.delete(k);
          else if (v1 !== v0)
            val.set(k, v1);
        }
      } else if (val instanceof Set) {
        for (const v0 of Array.from(val)) {
          const v1 = applyReviver$1(reviver, val, v0, v0);
          if (v1 === void 0)
            val.delete(v0);
          else if (v1 !== v0) {
            val.delete(v0);
            val.add(v1);
          }
        }
      } else {
        for (const [k, v0] of Object.entries(val)) {
          const v1 = applyReviver$1(reviver, val, k, v0);
          if (v1 === void 0)
            delete val[k];
          else if (v1 !== v0)
            val[k] = v1;
        }
      }
    }
    return reviver.call(obj, key, val);
  }
  applyReviver.applyReviver = applyReviver$1;
  return applyReviver;
}
var toJS = {};
var hasRequiredToJS;
function requireToJS() {
  if (hasRequiredToJS) return toJS;
  hasRequiredToJS = 1;
  var identity2 = requireIdentity();
  function toJS$1(value2, arg, ctx) {
    if (Array.isArray(value2))
      return value2.map((v, i) => toJS$1(v, String(i), ctx));
    if (value2 && typeof value2.toJSON === "function") {
      if (!ctx || !identity2.hasAnchor(value2))
        return value2.toJSON(arg, ctx);
      const data = { aliasCount: 0, count: 1, res: void 0 };
      ctx.anchors.set(value2, data);
      ctx.onCreate = (res2) => {
        data.res = res2;
        delete ctx.onCreate;
      };
      const res = value2.toJSON(arg, ctx);
      if (ctx.onCreate)
        ctx.onCreate(res);
      return res;
    }
    if (typeof value2 === "bigint" && !ctx?.keep)
      return Number(value2);
    return value2;
  }
  toJS.toJS = toJS$1;
  return toJS;
}
var hasRequiredNode;
function requireNode() {
  if (hasRequiredNode) return Node;
  hasRequiredNode = 1;
  var applyReviver2 = requireApplyReviver();
  var identity2 = requireIdentity();
  var toJS2 = requireToJS();
  class NodeBase {
    constructor(type) {
      Object.defineProperty(this, identity2.NODE_TYPE, { value: type });
    }
    /** Create a copy of this node.  */
    clone() {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** A plain JavaScript representation of this node. */
    toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      if (!identity2.isDocument(doc))
        throw new TypeError("A document argument is required");
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc,
        keep: true,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS2.toJS(this, "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver2.applyReviver(reviver, { "": res }, "", res) : res;
    }
  }
  Node.NodeBase = NodeBase;
  return Node;
}
var hasRequiredAlias;
function requireAlias() {
  if (hasRequiredAlias) return Alias;
  hasRequiredAlias = 1;
  var anchors2 = requireAnchors();
  var visit2 = requireVisit();
  var identity2 = requireIdentity();
  var Node2 = requireNode();
  var toJS2 = requireToJS();
  let Alias$1 = class Alias extends Node2.NodeBase {
    constructor(source) {
      super(identity2.ALIAS);
      this.source = source;
      Object.defineProperty(this, "tag", {
        set() {
          throw new Error("Alias nodes cannot have tags");
        }
      });
    }
    /**
     * Resolve the value of this alias within `doc`, finding the last
     * instance of the `source` anchor before this node.
     */
    resolve(doc, ctx) {
      if (ctx?.maxAliasCount === 0)
        throw new ReferenceError("Alias resolution is disabled");
      let nodes;
      if (ctx?.aliasResolveCache) {
        nodes = ctx.aliasResolveCache;
      } else {
        nodes = [];
        visit2.visit(doc, {
          Node: (_key, node) => {
            if (identity2.isAlias(node) || identity2.hasAnchor(node))
              nodes.push(node);
          }
        });
        if (ctx)
          ctx.aliasResolveCache = nodes;
      }
      let found = void 0;
      for (const node of nodes) {
        if (node === this)
          break;
        if (node.anchor === this.source)
          found = node;
      }
      if (found && ctx) {
        const { anchors: anchors3, doc: doc2, maxAliasCount } = ctx;
        let data = anchors3.get(found);
        if (!data) {
          toJS2.toJS(found, null, ctx);
          data = anchors3.get(found);
        }
        if (data?.res === void 0) {
          const msg = "This should not happen: Alias anchor was not resolved?";
          throw new ReferenceError(msg);
        }
        if (maxAliasCount >= 0) {
          data.count += 1;
          if (data.aliasCount === 0)
            data.aliasCount = getAliasCount(doc2, found, anchors3);
          if (data.count * data.aliasCount > maxAliasCount) {
            const msg = "Excessive alias count indicates a resource exhaustion attack";
            throw new ReferenceError(msg);
          }
        }
      }
      return found;
    }
    toJSON(_arg, ctx) {
      if (!ctx)
        return { source: this.source };
      const source = this.resolve(ctx.doc, ctx);
      if (!source) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new ReferenceError(msg);
      }
      return ctx.anchors.get(source).res;
    }
    toString(ctx, _onComment, _onChompKeep) {
      const src = `*${this.source}`;
      if (ctx) {
        anchors2.anchorIsValid(this.source);
        if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new Error(msg);
        }
        if (ctx.implicitKey)
          return `${src} `;
      }
      return src;
    }
  };
  function getAliasCount(doc, node, anchors3) {
    if (identity2.isAlias(node)) {
      const source = node.resolve(doc);
      const anchor = anchors3 && source && anchors3.get(source);
      return anchor ? anchor.count * anchor.aliasCount : 0;
    } else if (identity2.isCollection(node)) {
      let count = 0;
      for (const item of node.items) {
        const c = getAliasCount(doc, item, anchors3);
        if (c > count)
          count = c;
      }
      return count;
    } else if (identity2.isPair(node)) {
      const kc = getAliasCount(doc, node.key, anchors3);
      const vc = getAliasCount(doc, node.value, anchors3);
      return Math.max(kc, vc);
    }
    return 1;
  }
  Alias.Alias = Alias$1;
  return Alias;
}
var Collection = {};
var createNode = {};
var Scalar = {};
var hasRequiredScalar;
function requireScalar() {
  if (hasRequiredScalar) return Scalar;
  hasRequiredScalar = 1;
  var identity2 = requireIdentity();
  var Node2 = requireNode();
  var toJS2 = requireToJS();
  const isScalarValue = (value2) => !value2 || typeof value2 !== "function" && typeof value2 !== "object";
  let Scalar$1 = class Scalar extends Node2.NodeBase {
    constructor(value2) {
      super(identity2.SCALAR);
      this.value = value2;
    }
    toJSON(arg, ctx) {
      return ctx?.keep ? this.value : toJS2.toJS(this.value, arg, ctx);
    }
    toString() {
      return String(this.value);
    }
  };
  Scalar$1.BLOCK_FOLDED = "BLOCK_FOLDED";
  Scalar$1.BLOCK_LITERAL = "BLOCK_LITERAL";
  Scalar$1.PLAIN = "PLAIN";
  Scalar$1.QUOTE_DOUBLE = "QUOTE_DOUBLE";
  Scalar$1.QUOTE_SINGLE = "QUOTE_SINGLE";
  Scalar.Scalar = Scalar$1;
  Scalar.isScalarValue = isScalarValue;
  return Scalar;
}
var hasRequiredCreateNode;
function requireCreateNode() {
  if (hasRequiredCreateNode) return createNode;
  hasRequiredCreateNode = 1;
  var Alias2 = requireAlias();
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  const defaultTagPrefix = "tag:yaml.org,2002:";
  function findTagObject(value2, tagName, tags2) {
    if (tagName) {
      const match = tags2.filter((t) => t.tag === tagName);
      const tagObj = match.find((t) => !t.format) ?? match[0];
      if (!tagObj)
        throw new Error(`Tag ${tagName} not found`);
      return tagObj;
    }
    return tags2.find((t) => t.identify?.(value2) && !t.format);
  }
  function createNode$1(value2, tagName, ctx) {
    if (identity2.isDocument(value2))
      value2 = value2.contents;
    if (identity2.isNode(value2))
      return value2;
    if (identity2.isPair(value2)) {
      const map2 = ctx.schema[identity2.MAP].createNode?.(ctx.schema, null, ctx);
      map2.items.push(value2);
      return map2;
    }
    if (value2 instanceof String || value2 instanceof Number || value2 instanceof Boolean || typeof BigInt !== "undefined" && value2 instanceof BigInt) {
      value2 = value2.valueOf();
    }
    const { aliasDuplicateObjects, onAnchor, onTagObj, schema: schema2, sourceObjects } = ctx;
    let ref = void 0;
    if (aliasDuplicateObjects && value2 && typeof value2 === "object") {
      ref = sourceObjects.get(value2);
      if (ref) {
        ref.anchor ?? (ref.anchor = onAnchor(value2));
        return new Alias2.Alias(ref.anchor);
      } else {
        ref = { anchor: null, node: null };
        sourceObjects.set(value2, ref);
      }
    }
    if (tagName?.startsWith("!!"))
      tagName = defaultTagPrefix + tagName.slice(2);
    let tagObj = findTagObject(value2, tagName, schema2.tags);
    if (!tagObj) {
      if (value2 && typeof value2.toJSON === "function") {
        value2 = value2.toJSON();
      }
      if (!value2 || typeof value2 !== "object") {
        const node2 = new Scalar2.Scalar(value2);
        if (ref)
          ref.node = node2;
        return node2;
      }
      tagObj = value2 instanceof Map ? schema2[identity2.MAP] : Symbol.iterator in Object(value2) ? schema2[identity2.SEQ] : schema2[identity2.MAP];
    }
    if (onTagObj) {
      onTagObj(tagObj);
      delete ctx.onTagObj;
    }
    const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value2, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value2, ctx) : new Scalar2.Scalar(value2);
    if (tagName)
      node.tag = tagName;
    else if (!tagObj.default)
      node.tag = tagObj.tag;
    if (ref)
      ref.node = node;
    return node;
  }
  createNode.createNode = createNode$1;
  return createNode;
}
var hasRequiredCollection;
function requireCollection() {
  if (hasRequiredCollection) return Collection;
  hasRequiredCollection = 1;
  var createNode2 = requireCreateNode();
  var identity2 = requireIdentity();
  var Node2 = requireNode();
  function collectionFromPath(schema2, path2, value2) {
    let v = value2;
    for (let i = path2.length - 1; i >= 0; --i) {
      const k = path2[i];
      if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
        const a = [];
        a[k] = v;
        v = a;
      } else {
        v = /* @__PURE__ */ new Map([[k, v]]);
      }
    }
    return createNode2.createNode(v, void 0, {
      aliasDuplicateObjects: false,
      keepUndefined: false,
      onAnchor: () => {
        throw new Error("This should not happen, please report a bug.");
      },
      schema: schema2,
      sourceObjects: /* @__PURE__ */ new Map()
    });
  }
  const isEmptyPath = (path2) => path2 == null || typeof path2 === "object" && !!path2[Symbol.iterator]().next().done;
  let Collection$1 = class Collection extends Node2.NodeBase {
    constructor(type, schema2) {
      super(type);
      Object.defineProperty(this, "schema", {
        value: schema2,
        configurable: true,
        enumerable: false,
        writable: true
      });
    }
    /**
     * Create a copy of this collection.
     *
     * @param schema - If defined, overwrites the original's schema
     */
    clone(schema2) {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (schema2)
        copy.schema = schema2;
      copy.items = copy.items.map((it) => identity2.isNode(it) || identity2.isPair(it) ? it.clone(schema2) : it);
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /**
     * Adds a value to the collection. For `!!map` and `!!omap` the value must
     * be a Pair instance or a `{ key, value }` object, which may not have a key
     * that already exists in the map.
     */
    addIn(path2, value2) {
      if (isEmptyPath(path2))
        this.add(value2);
      else {
        const [key, ...rest] = path2;
        const node = this.get(key, true);
        if (identity2.isCollection(node))
          node.addIn(rest, value2);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value2));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
    /**
     * Removes a value from the collection.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path2) {
      const [key, ...rest] = path2;
      if (rest.length === 0)
        return this.delete(key);
      const node = this.get(key, true);
      if (identity2.isCollection(node))
        return node.deleteIn(rest);
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path2, keepScalar) {
      const [key, ...rest] = path2;
      const node = this.get(key, true);
      if (rest.length === 0)
        return !keepScalar && identity2.isScalar(node) ? node.value : node;
      else
        return identity2.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
    }
    hasAllNullValues(allowScalar) {
      return this.items.every((node) => {
        if (!identity2.isPair(node))
          return false;
        const n = node.value;
        return n == null || allowScalar && identity2.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
      });
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     */
    hasIn(path2) {
      const [key, ...rest] = path2;
      if (rest.length === 0)
        return this.has(key);
      const node = this.get(key, true);
      return identity2.isCollection(node) ? node.hasIn(rest) : false;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path2, value2) {
      const [key, ...rest] = path2;
      if (rest.length === 0) {
        this.set(key, value2);
      } else {
        const node = this.get(key, true);
        if (identity2.isCollection(node))
          node.setIn(rest, value2);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value2));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
  };
  Collection.Collection = Collection$1;
  Collection.collectionFromPath = collectionFromPath;
  Collection.isEmptyPath = isEmptyPath;
  return Collection;
}
var Pair = {};
var stringifyPair = {};
var stringify = {};
var stringifyComment = {};
var hasRequiredStringifyComment;
function requireStringifyComment() {
  if (hasRequiredStringifyComment) return stringifyComment;
  hasRequiredStringifyComment = 1;
  const stringifyComment$1 = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
  function indentComment(comment, indent) {
    if (/^\n+$/.test(comment))
      return comment.substring(1);
    return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
  }
  const lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
  stringifyComment.indentComment = indentComment;
  stringifyComment.lineComment = lineComment;
  stringifyComment.stringifyComment = stringifyComment$1;
  return stringifyComment;
}
var stringifyString = {};
var foldFlowLines = {};
var hasRequiredFoldFlowLines;
function requireFoldFlowLines() {
  if (hasRequiredFoldFlowLines) return foldFlowLines;
  hasRequiredFoldFlowLines = 1;
  const FOLD_FLOW = "flow";
  const FOLD_BLOCK = "block";
  const FOLD_QUOTED = "quoted";
  function foldFlowLines$1(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
    if (!lineWidth || lineWidth < 0)
      return text;
    if (lineWidth < minContentWidth)
      minContentWidth = 0;
    const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
    if (text.length <= endStep)
      return text;
    const folds = [];
    const escapedFolds = {};
    let end = lineWidth - indent.length;
    if (typeof indentAtStart === "number") {
      if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
        folds.push(0);
      else
        end = lineWidth - indentAtStart;
    }
    let split = void 0;
    let prev = void 0;
    let overflow = false;
    let i = -1;
    let escStart = -1;
    let escEnd = -1;
    if (mode === FOLD_BLOCK) {
      i = consumeMoreIndentedLines(text, i, indent.length);
      if (i !== -1)
        end = i + endStep;
    }
    for (let ch; ch = text[i += 1]; ) {
      if (mode === FOLD_QUOTED && ch === "\\") {
        escStart = i;
        switch (text[i + 1]) {
          case "x":
            i += 3;
            break;
          case "u":
            i += 5;
            break;
          case "U":
            i += 9;
            break;
          default:
            i += 1;
        }
        escEnd = i;
      }
      if (ch === "\n") {
        if (mode === FOLD_BLOCK)
          i = consumeMoreIndentedLines(text, i, indent.length);
        end = i + indent.length + endStep;
        split = void 0;
      } else {
        if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
          const next = text[i + 1];
          if (next && next !== " " && next !== "\n" && next !== "	")
            split = i;
        }
        if (i >= end) {
          if (split) {
            folds.push(split);
            end = split + endStep;
            split = void 0;
          } else if (mode === FOLD_QUOTED) {
            while (prev === " " || prev === "	") {
              prev = ch;
              ch = text[i += 1];
              overflow = true;
            }
            const j = i > escEnd + 1 ? i - 2 : escStart - 1;
            if (escapedFolds[j])
              return text;
            folds.push(j);
            escapedFolds[j] = true;
            end = j + endStep;
            split = void 0;
          } else {
            overflow = true;
          }
        }
      }
      prev = ch;
    }
    if (overflow && onOverflow)
      onOverflow();
    if (folds.length === 0)
      return text;
    if (onFold)
      onFold();
    let res = text.slice(0, folds[0]);
    for (let i2 = 0; i2 < folds.length; ++i2) {
      const fold = folds[i2];
      const end2 = folds[i2 + 1] || text.length;
      if (fold === 0)
        res = `
${indent}${text.slice(0, end2)}`;
      else {
        if (mode === FOLD_QUOTED && escapedFolds[fold])
          res += `${text[fold]}\\`;
        res += `
${indent}${text.slice(fold + 1, end2)}`;
      }
    }
    return res;
  }
  function consumeMoreIndentedLines(text, i, indent) {
    let end = i;
    let start = i + 1;
    let ch = text[start];
    while (ch === " " || ch === "	") {
      if (i < start + indent) {
        ch = text[++i];
      } else {
        do {
          ch = text[++i];
        } while (ch && ch !== "\n");
        end = i;
        start = i + 1;
        ch = text[start];
      }
    }
    return end;
  }
  foldFlowLines.FOLD_BLOCK = FOLD_BLOCK;
  foldFlowLines.FOLD_FLOW = FOLD_FLOW;
  foldFlowLines.FOLD_QUOTED = FOLD_QUOTED;
  foldFlowLines.foldFlowLines = foldFlowLines$1;
  return foldFlowLines;
}
var hasRequiredStringifyString;
function requireStringifyString() {
  if (hasRequiredStringifyString) return stringifyString;
  hasRequiredStringifyString = 1;
  var Scalar2 = requireScalar();
  var foldFlowLines2 = requireFoldFlowLines();
  const getFoldOptions = (ctx, isBlock) => ({
    indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
    lineWidth: ctx.options.lineWidth,
    minContentWidth: ctx.options.minContentWidth
  });
  const containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
  function lineLengthOverLimit(str, lineWidth, indentLength) {
    if (!lineWidth || lineWidth < 0)
      return false;
    const limit = lineWidth - indentLength;
    const strLen = str.length;
    if (strLen <= limit)
      return false;
    for (let i = 0, start = 0; i < strLen; ++i) {
      if (str[i] === "\n") {
        if (i - start > limit)
          return true;
        start = i + 1;
        if (strLen - start <= limit)
          return false;
      }
    }
    return true;
  }
  function doubleQuotedString(value2, ctx) {
    const json = JSON.stringify(value2);
    if (ctx.options.doubleQuotedAsJSON)
      return json;
    const { implicitKey } = ctx;
    const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
    const indent = ctx.indent || (containsDocumentMarker(value2) ? "  " : "");
    let str = "";
    let start = 0;
    for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
      if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
        str += json.slice(start, i) + "\\ ";
        i += 1;
        start = i;
        ch = "\\";
      }
      if (ch === "\\")
        switch (json[i + 1]) {
          case "u":
            {
              str += json.slice(start, i);
              const code = json.substr(i + 2, 4);
              switch (code) {
                case "0000":
                  str += "\\0";
                  break;
                case "0007":
                  str += "\\a";
                  break;
                case "000b":
                  str += "\\v";
                  break;
                case "001b":
                  str += "\\e";
                  break;
                case "0085":
                  str += "\\N";
                  break;
                case "00a0":
                  str += "\\_";
                  break;
                case "2028":
                  str += "\\L";
                  break;
                case "2029":
                  str += "\\P";
                  break;
                default:
                  if (code.substr(0, 2) === "00")
                    str += "\\x" + code.substr(2);
                  else
                    str += json.substr(i, 6);
              }
              i += 5;
              start = i + 1;
            }
            break;
          case "n":
            if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
              i += 1;
            } else {
              str += json.slice(start, i) + "\n\n";
              while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                str += "\n";
                i += 2;
              }
              str += indent;
              if (json[i + 2] === " ")
                str += "\\";
              i += 1;
              start = i + 1;
            }
            break;
          default:
            i += 1;
        }
    }
    str = start ? str + json.slice(start) : json;
    return implicitKey ? str : foldFlowLines2.foldFlowLines(str, indent, foldFlowLines2.FOLD_QUOTED, getFoldOptions(ctx, false));
  }
  function singleQuotedString(value2, ctx) {
    if (ctx.options.singleQuote === false || ctx.implicitKey && value2.includes("\n") || /[ \t]\n|\n[ \t]/.test(value2))
      return doubleQuotedString(value2, ctx);
    const indent = ctx.indent || (containsDocumentMarker(value2) ? "  " : "");
    const res = "'" + value2.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
    return ctx.implicitKey ? res : foldFlowLines2.foldFlowLines(res, indent, foldFlowLines2.FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function quotedString(value2, ctx) {
    const { singleQuote } = ctx.options;
    let qs;
    if (singleQuote === false)
      qs = doubleQuotedString;
    else {
      const hasDouble = value2.includes('"');
      const hasSingle = value2.includes("'");
      if (hasDouble && !hasSingle)
        qs = singleQuotedString;
      else if (hasSingle && !hasDouble)
        qs = doubleQuotedString;
      else
        qs = singleQuote ? singleQuotedString : doubleQuotedString;
    }
    return qs(value2, ctx);
  }
  let blockEndNewlines;
  try {
    blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
  } catch {
    blockEndNewlines = /\n+(?!\n|$)/g;
  }
  function blockString({ comment, type, value: value2 }, ctx, onComment, onChompKeep) {
    const { blockQuote, commentString, lineWidth } = ctx.options;
    if (!blockQuote || /\n[\t ]+$/.test(value2)) {
      return quotedString(value2, ctx);
    }
    const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value2) ? "  " : "");
    const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar2.Scalar.BLOCK_FOLDED ? false : type === Scalar2.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value2, lineWidth, indent.length);
    if (!value2)
      return literal ? "|\n" : ">\n";
    let chomp;
    let endStart;
    for (endStart = value2.length; endStart > 0; --endStart) {
      const ch = value2[endStart - 1];
      if (ch !== "\n" && ch !== "	" && ch !== " ")
        break;
    }
    let end = value2.substring(endStart);
    const endNlPos = end.indexOf("\n");
    if (endNlPos === -1) {
      chomp = "-";
    } else if (value2 === end || endNlPos !== end.length - 1) {
      chomp = "+";
      if (onChompKeep)
        onChompKeep();
    } else {
      chomp = "";
    }
    if (end) {
      value2 = value2.slice(0, -end.length);
      if (end[end.length - 1] === "\n")
        end = end.slice(0, -1);
      end = end.replace(blockEndNewlines, `$&${indent}`);
    }
    let startWithSpace = false;
    let startEnd;
    let startNlPos = -1;
    for (startEnd = 0; startEnd < value2.length; ++startEnd) {
      const ch = value2[startEnd];
      if (ch === " ")
        startWithSpace = true;
      else if (ch === "\n")
        startNlPos = startEnd;
      else
        break;
    }
    let start = value2.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
    if (start) {
      value2 = value2.substring(start.length);
      start = start.replace(/\n+/g, `$&${indent}`);
    }
    const indentSize = indent ? "2" : "1";
    let header = (startWithSpace ? indentSize : "") + chomp;
    if (comment) {
      header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
      if (onComment)
        onComment();
    }
    if (!literal) {
      const foldedValue = value2.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
      let literalFallback = false;
      const foldOptions = getFoldOptions(ctx, true);
      if (blockQuote !== "folded" && type !== Scalar2.Scalar.BLOCK_FOLDED) {
        foldOptions.onOverflow = () => {
          literalFallback = true;
        };
      }
      const body = foldFlowLines2.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines2.FOLD_BLOCK, foldOptions);
      if (!literalFallback)
        return `>${header}
${indent}${body}`;
    }
    value2 = value2.replace(/\n+/g, `$&${indent}`);
    return `|${header}
${indent}${start}${value2}${end}`;
  }
  function plainString(item, ctx, onComment, onChompKeep) {
    const { type, value: value2 } = item;
    const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
    if (implicitKey && value2.includes("\n") || inFlow && /[[\]{},]/.test(value2)) {
      return quotedString(value2, ctx);
    }
    if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value2)) {
      return implicitKey || inFlow || !value2.includes("\n") ? quotedString(value2, ctx) : blockString(item, ctx, onComment, onChompKeep);
    }
    if (!implicitKey && !inFlow && type !== Scalar2.Scalar.PLAIN && value2.includes("\n")) {
      return blockString(item, ctx, onComment, onChompKeep);
    }
    if (containsDocumentMarker(value2)) {
      if (indent === "") {
        ctx.forceBlockIndent = true;
        return blockString(item, ctx, onComment, onChompKeep);
      } else if (implicitKey && indent === indentStep) {
        return quotedString(value2, ctx);
      }
    }
    const str = value2.replace(/\n+/g, `$&
${indent}`);
    if (actualString) {
      const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
      const { compat, tags: tags2 } = ctx.doc.schema;
      if (tags2.some(test) || compat?.some(test))
        return quotedString(value2, ctx);
    }
    return implicitKey ? str : foldFlowLines2.foldFlowLines(str, indent, foldFlowLines2.FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function stringifyString$1(item, ctx, onComment, onChompKeep) {
    const { implicitKey, inFlow } = ctx;
    const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
    let { type } = item;
    if (type !== Scalar2.Scalar.QUOTE_DOUBLE) {
      if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
        type = Scalar2.Scalar.QUOTE_DOUBLE;
    }
    const _stringify = (_type) => {
      switch (_type) {
        case Scalar2.Scalar.BLOCK_FOLDED:
        case Scalar2.Scalar.BLOCK_LITERAL:
          return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
        case Scalar2.Scalar.QUOTE_DOUBLE:
          return doubleQuotedString(ss.value, ctx);
        case Scalar2.Scalar.QUOTE_SINGLE:
          return singleQuotedString(ss.value, ctx);
        case Scalar2.Scalar.PLAIN:
          return plainString(ss, ctx, onComment, onChompKeep);
        default:
          return null;
      }
    };
    let res = _stringify(type);
    if (res === null) {
      const { defaultKeyType, defaultStringType } = ctx.options;
      const t = implicitKey && defaultKeyType || defaultStringType;
      res = _stringify(t);
      if (res === null)
        throw new Error(`Unsupported default string type ${t}`);
    }
    return res;
  }
  stringifyString.stringifyString = stringifyString$1;
  return stringifyString;
}
var hasRequiredStringify;
function requireStringify() {
  if (hasRequiredStringify) return stringify;
  hasRequiredStringify = 1;
  var anchors2 = requireAnchors();
  var identity2 = requireIdentity();
  var stringifyComment2 = requireStringifyComment();
  var stringifyString2 = requireStringifyString();
  function createStringifyContext(doc, options) {
    const opt = Object.assign({
      blockQuote: true,
      commentString: stringifyComment2.stringifyComment,
      defaultKeyType: null,
      defaultStringType: "PLAIN",
      directives: null,
      doubleQuotedAsJSON: false,
      doubleQuotedMinMultiLineLength: 40,
      falseStr: "false",
      flowCollectionPadding: true,
      indentSeq: true,
      lineWidth: 80,
      minContentWidth: 20,
      nullStr: "null",
      simpleKeys: false,
      singleQuote: null,
      trailingComma: false,
      trueStr: "true",
      verifyAliasOrder: true
    }, doc.schema.toStringOptions, options);
    let inFlow;
    switch (opt.collectionStyle) {
      case "block":
        inFlow = false;
        break;
      case "flow":
        inFlow = true;
        break;
      default:
        inFlow = null;
    }
    return {
      anchors: /* @__PURE__ */ new Set(),
      doc,
      flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
      indent: "",
      indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
      inFlow,
      options: opt
    };
  }
  function getTagObject(tags2, item) {
    if (item.tag) {
      const match = tags2.filter((t) => t.tag === item.tag);
      if (match.length > 0)
        return match.find((t) => t.format === item.format) ?? match[0];
    }
    let tagObj = void 0;
    let obj;
    if (identity2.isScalar(item)) {
      obj = item.value;
      let match = tags2.filter((t) => t.identify?.(obj));
      if (match.length > 1) {
        const testMatch = match.filter((t) => t.test);
        if (testMatch.length > 0)
          match = testMatch;
      }
      tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
    } else {
      obj = item;
      tagObj = tags2.find((t) => t.nodeClass && obj instanceof t.nodeClass);
    }
    if (!tagObj) {
      const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
      throw new Error(`Tag not resolved for ${name} value`);
    }
    return tagObj;
  }
  function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
    if (!doc.directives)
      return "";
    const props = [];
    const anchor = (identity2.isScalar(node) || identity2.isCollection(node)) && node.anchor;
    if (anchor && anchors2.anchorIsValid(anchor)) {
      anchors$1.add(anchor);
      props.push(`&${anchor}`);
    }
    const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
    if (tag)
      props.push(doc.directives.tagString(tag));
    return props.join(" ");
  }
  function stringify$1(item, ctx, onComment, onChompKeep) {
    if (identity2.isPair(item))
      return item.toString(ctx, onComment, onChompKeep);
    if (identity2.isAlias(item)) {
      if (ctx.doc.directives)
        return item.toString(ctx);
      if (ctx.resolvedAliases?.has(item)) {
        throw new TypeError(`Cannot stringify circular structure without alias nodes`);
      } else {
        if (ctx.resolvedAliases)
          ctx.resolvedAliases.add(item);
        else
          ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
        item = item.resolve(ctx.doc);
      }
    }
    let tagObj = void 0;
    const node = identity2.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
    tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
    const props = stringifyProps(node, tagObj, ctx);
    if (props.length > 0)
      ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
    const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity2.isScalar(node) ? stringifyString2.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
    if (!props)
      return str;
    return identity2.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
  }
  stringify.createStringifyContext = createStringifyContext;
  stringify.stringify = stringify$1;
  return stringify;
}
var hasRequiredStringifyPair;
function requireStringifyPair() {
  if (hasRequiredStringifyPair) return stringifyPair;
  hasRequiredStringifyPair = 1;
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  var stringify2 = requireStringify();
  var stringifyComment2 = requireStringifyComment();
  function stringifyPair$1({ key, value: value2 }, ctx, onComment, onChompKeep) {
    const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
    let keyComment = identity2.isNode(key) && key.comment || null;
    if (simpleKeys) {
      if (keyComment) {
        throw new Error("With simple keys, key nodes cannot have comments");
      }
      if (identity2.isCollection(key) || !identity2.isNode(key) && typeof key === "object") {
        const msg = "With simple keys, collection cannot be used as a key value";
        throw new Error(msg);
      }
    }
    let explicitKey = !simpleKeys && (!key || keyComment && value2 == null && !ctx.inFlow || identity2.isCollection(key) || (identity2.isScalar(key) ? key.type === Scalar2.Scalar.BLOCK_FOLDED || key.type === Scalar2.Scalar.BLOCK_LITERAL : typeof key === "object"));
    ctx = Object.assign({}, ctx, {
      allNullValues: false,
      implicitKey: !explicitKey && (simpleKeys || !allNullValues),
      indent: indent + indentStep
    });
    let keyCommentDone = false;
    let chompKeep = false;
    let str = stringify2.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
    if (!explicitKey && !ctx.inFlow && str.length > 1024) {
      if (simpleKeys)
        throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
      explicitKey = true;
    }
    if (ctx.inFlow) {
      if (allNullValues || value2 == null) {
        if (keyCommentDone && onComment)
          onComment();
        return str === "" ? "?" : explicitKey ? `? ${str}` : str;
      }
    } else if (allNullValues && !simpleKeys || value2 == null && explicitKey) {
      str = `? ${str}`;
      if (keyComment && !keyCommentDone) {
        str += stringifyComment2.lineComment(str, ctx.indent, commentString(keyComment));
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    if (keyCommentDone)
      keyComment = null;
    if (explicitKey) {
      if (keyComment)
        str += stringifyComment2.lineComment(str, ctx.indent, commentString(keyComment));
      str = `? ${str}
${indent}:`;
    } else {
      str = `${str}:`;
      if (keyComment)
        str += stringifyComment2.lineComment(str, ctx.indent, commentString(keyComment));
    }
    let vsb, vcb, valueComment;
    if (identity2.isNode(value2)) {
      vsb = !!value2.spaceBefore;
      vcb = value2.commentBefore;
      valueComment = value2.comment;
    } else {
      vsb = false;
      vcb = null;
      valueComment = null;
      if (value2 && typeof value2 === "object")
        value2 = doc.createNode(value2);
    }
    ctx.implicitKey = false;
    if (!explicitKey && !keyComment && identity2.isScalar(value2))
      ctx.indentAtStart = str.length + 1;
    chompKeep = false;
    if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity2.isSeq(value2) && !value2.flow && !value2.tag && !value2.anchor) {
      ctx.indent = ctx.indent.substring(2);
    }
    let valueCommentDone = false;
    const valueStr = stringify2.stringify(value2, ctx, () => valueCommentDone = true, () => chompKeep = true);
    let ws = " ";
    if (keyComment || vsb || vcb) {
      ws = vsb ? "\n" : "";
      if (vcb) {
        const cs = commentString(vcb);
        ws += `
${stringifyComment2.indentComment(cs, ctx.indent)}`;
      }
      if (valueStr === "" && !ctx.inFlow) {
        if (ws === "\n" && valueComment)
          ws = "\n\n";
      } else {
        ws += `
${ctx.indent}`;
      }
    } else if (!explicitKey && identity2.isCollection(value2)) {
      const vs0 = valueStr[0];
      const nl0 = valueStr.indexOf("\n");
      const hasNewline = nl0 !== -1;
      const flow = ctx.inFlow ?? value2.flow ?? value2.items.length === 0;
      if (hasNewline || !flow) {
        let hasPropsLine = false;
        if (hasNewline && (vs0 === "&" || vs0 === "!")) {
          let sp0 = valueStr.indexOf(" ");
          if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
            sp0 = valueStr.indexOf(" ", sp0 + 1);
          }
          if (sp0 === -1 || nl0 < sp0)
            hasPropsLine = true;
        }
        if (!hasPropsLine)
          ws = `
${ctx.indent}`;
      }
    } else if (valueStr === "" || valueStr[0] === "\n") {
      ws = "";
    }
    str += ws + valueStr;
    if (ctx.inFlow) {
      if (valueCommentDone && onComment)
        onComment();
    } else if (valueComment && !valueCommentDone) {
      str += stringifyComment2.lineComment(str, ctx.indent, commentString(valueComment));
    } else if (chompKeep && onChompKeep) {
      onChompKeep();
    }
    return str;
  }
  stringifyPair.stringifyPair = stringifyPair$1;
  return stringifyPair;
}
var addPairToJSMap = {};
var log = {};
var hasRequiredLog;
function requireLog() {
  if (hasRequiredLog) return log;
  hasRequiredLog = 1;
  var node_process = require$$0;
  function debug(logLevel, ...messages) {
    if (logLevel === "debug")
      console.log(...messages);
  }
  function warn(logLevel, warning) {
    if (logLevel === "debug" || logLevel === "warn") {
      if (typeof node_process.emitWarning === "function")
        node_process.emitWarning(warning);
      else
        console.warn(warning);
    }
  }
  log.debug = debug;
  log.warn = warn;
  return log;
}
var merge = {};
var hasRequiredMerge;
function requireMerge() {
  if (hasRequiredMerge) return merge;
  hasRequiredMerge = 1;
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  const MERGE_KEY = "<<";
  const merge$1 = {
    identify: (value2) => value2 === MERGE_KEY || typeof value2 === "symbol" && value2.description === MERGE_KEY,
    default: "key",
    tag: "tag:yaml.org,2002:merge",
    test: /^<<$/,
    resolve: () => Object.assign(new Scalar2.Scalar(Symbol(MERGE_KEY)), {
      addToJSMap: addMergeToJSMap
    }),
    stringify: () => MERGE_KEY
  };
  const isMergeKey = (ctx, key) => (merge$1.identify(key) || identity2.isScalar(key) && (!key.type || key.type === Scalar2.Scalar.PLAIN) && merge$1.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge$1.tag && tag.default);
  function addMergeToJSMap(ctx, map2, value2) {
    const source = resolveAliasValue(ctx, value2);
    if (identity2.isSeq(source))
      for (const it of source.items)
        mergeValue(ctx, map2, it);
    else if (Array.isArray(source))
      for (const it of source)
        mergeValue(ctx, map2, it);
    else
      mergeValue(ctx, map2, source);
  }
  function mergeValue(ctx, map2, value2) {
    const source = resolveAliasValue(ctx, value2);
    if (!identity2.isMap(source))
      throw new Error("Merge sources must be maps or map aliases");
    const srcMap = source.toJSON(null, ctx, Map);
    for (const [key, value3] of srcMap) {
      if (map2 instanceof Map) {
        if (!map2.has(key))
          map2.set(key, value3);
      } else if (map2 instanceof Set) {
        map2.add(key);
      } else if (!Object.prototype.hasOwnProperty.call(map2, key)) {
        Object.defineProperty(map2, key, {
          value: value3,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    }
    return map2;
  }
  function resolveAliasValue(ctx, value2) {
    return ctx && identity2.isAlias(value2) ? value2.resolve(ctx.doc, ctx) : value2;
  }
  merge.addMergeToJSMap = addMergeToJSMap;
  merge.isMergeKey = isMergeKey;
  merge.merge = merge$1;
  return merge;
}
var hasRequiredAddPairToJSMap;
function requireAddPairToJSMap() {
  if (hasRequiredAddPairToJSMap) return addPairToJSMap;
  hasRequiredAddPairToJSMap = 1;
  var log2 = requireLog();
  var merge2 = requireMerge();
  var stringify2 = requireStringify();
  var identity2 = requireIdentity();
  var toJS2 = requireToJS();
  function addPairToJSMap$1(ctx, map2, { key, value: value2 }) {
    if (identity2.isNode(key) && key.addToJSMap)
      key.addToJSMap(ctx, map2, value2);
    else if (merge2.isMergeKey(ctx, key))
      merge2.addMergeToJSMap(ctx, map2, value2);
    else {
      const jsKey = toJS2.toJS(key, "", ctx);
      if (map2 instanceof Map) {
        map2.set(jsKey, toJS2.toJS(value2, jsKey, ctx));
      } else if (map2 instanceof Set) {
        map2.add(jsKey);
      } else {
        const stringKey = stringifyKey(key, jsKey, ctx);
        const jsValue = toJS2.toJS(value2, stringKey, ctx);
        if (stringKey in map2)
          Object.defineProperty(map2, stringKey, {
            value: jsValue,
            writable: true,
            enumerable: true,
            configurable: true
          });
        else
          map2[stringKey] = jsValue;
      }
    }
    return map2;
  }
  function stringifyKey(key, jsKey, ctx) {
    if (jsKey === null)
      return "";
    if (typeof jsKey !== "object")
      return String(jsKey);
    if (identity2.isNode(key) && ctx?.doc) {
      const strCtx = stringify2.createStringifyContext(ctx.doc, {});
      strCtx.anchors = /* @__PURE__ */ new Set();
      for (const node of ctx.anchors.keys())
        strCtx.anchors.add(node.anchor);
      strCtx.inFlow = true;
      strCtx.inStringifyKey = true;
      const strKey = key.toString(strCtx);
      if (!ctx.mapKeyWarned) {
        let jsonStr = JSON.stringify(strKey);
        if (jsonStr.length > 40)
          jsonStr = jsonStr.substring(0, 36) + '..."';
        log2.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
        ctx.mapKeyWarned = true;
      }
      return strKey;
    }
    return JSON.stringify(jsKey);
  }
  addPairToJSMap.addPairToJSMap = addPairToJSMap$1;
  return addPairToJSMap;
}
var hasRequiredPair;
function requirePair() {
  if (hasRequiredPair) return Pair;
  hasRequiredPair = 1;
  var createNode2 = requireCreateNode();
  var stringifyPair2 = requireStringifyPair();
  var addPairToJSMap2 = requireAddPairToJSMap();
  var identity2 = requireIdentity();
  function createPair(key, value2, ctx) {
    const k = createNode2.createNode(key, void 0, ctx);
    const v = createNode2.createNode(value2, void 0, ctx);
    return new Pair$1(k, v);
  }
  let Pair$1 = class Pair2 {
    constructor(key, value2 = null) {
      Object.defineProperty(this, identity2.NODE_TYPE, { value: identity2.PAIR });
      this.key = key;
      this.value = value2;
    }
    clone(schema2) {
      let { key, value: value2 } = this;
      if (identity2.isNode(key))
        key = key.clone(schema2);
      if (identity2.isNode(value2))
        value2 = value2.clone(schema2);
      return new Pair2(key, value2);
    }
    toJSON(_, ctx) {
      const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      return addPairToJSMap2.addPairToJSMap(ctx, pair, this);
    }
    toString(ctx, onComment, onChompKeep) {
      return ctx?.doc ? stringifyPair2.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
    }
  };
  Pair.Pair = Pair$1;
  Pair.createPair = createPair;
  return Pair;
}
var Schema = {};
var map = {};
var YAMLMap = {};
var stringifyCollection = {};
var hasRequiredStringifyCollection;
function requireStringifyCollection() {
  if (hasRequiredStringifyCollection) return stringifyCollection;
  hasRequiredStringifyCollection = 1;
  var identity2 = requireIdentity();
  var stringify2 = requireStringify();
  var stringifyComment2 = requireStringifyComment();
  function stringifyCollection$1(collection, ctx, options) {
    const flow = ctx.inFlow ?? collection.flow;
    const stringify3 = flow ? stringifyFlowCollection : stringifyBlockCollection;
    return stringify3(collection, ctx, options);
  }
  function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
    const { indent, options: { commentString } } = ctx;
    const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
    let chompKeep = false;
    const lines2 = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment2 = null;
      if (identity2.isNode(item)) {
        if (!chompKeep && item.spaceBefore)
          lines2.push("");
        addCommentBefore(ctx, lines2, item.commentBefore, chompKeep);
        if (item.comment)
          comment2 = item.comment;
      } else if (identity2.isPair(item)) {
        const ik = identity2.isNode(item.key) ? item.key : null;
        if (ik) {
          if (!chompKeep && ik.spaceBefore)
            lines2.push("");
          addCommentBefore(ctx, lines2, ik.commentBefore, chompKeep);
        }
      }
      chompKeep = false;
      let str2 = stringify2.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
      if (comment2)
        str2 += stringifyComment2.lineComment(str2, itemIndent, commentString(comment2));
      if (chompKeep && comment2)
        chompKeep = false;
      lines2.push(blockItemPrefix + str2);
    }
    let str;
    if (lines2.length === 0) {
      str = flowChars.start + flowChars.end;
    } else {
      str = lines2[0];
      for (let i = 1; i < lines2.length; ++i) {
        const line = lines2[i];
        str += line ? `
${indent}${line}` : "\n";
      }
    }
    if (comment) {
      str += "\n" + stringifyComment2.indentComment(commentString(comment), indent);
      if (onComment)
        onComment();
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str;
  }
  function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
    const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
    itemIndent += indentStep;
    const itemCtx = Object.assign({}, ctx, {
      indent: itemIndent,
      inFlow: true,
      type: null
    });
    let reqNewline = false;
    let linesAtValue = 0;
    const lines2 = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment = null;
      if (identity2.isNode(item)) {
        if (item.spaceBefore)
          lines2.push("");
        addCommentBefore(ctx, lines2, item.commentBefore, false);
        if (item.comment)
          comment = item.comment;
      } else if (identity2.isPair(item)) {
        const ik = identity2.isNode(item.key) ? item.key : null;
        if (ik) {
          if (ik.spaceBefore)
            lines2.push("");
          addCommentBefore(ctx, lines2, ik.commentBefore, false);
          if (ik.comment)
            reqNewline = true;
        }
        const iv = identity2.isNode(item.value) ? item.value : null;
        if (iv) {
          if (iv.comment)
            comment = iv.comment;
          if (iv.commentBefore)
            reqNewline = true;
        } else if (item.value == null && ik?.comment) {
          comment = ik.comment;
        }
      }
      if (comment)
        reqNewline = true;
      let str = stringify2.stringify(item, itemCtx, () => comment = null);
      reqNewline || (reqNewline = lines2.length > linesAtValue || str.includes("\n"));
      if (i < items.length - 1) {
        str += ",";
      } else if (ctx.options.trailingComma) {
        if (ctx.options.lineWidth > 0) {
          reqNewline || (reqNewline = lines2.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
        }
        if (reqNewline) {
          str += ",";
        }
      }
      if (comment)
        str += stringifyComment2.lineComment(str, itemIndent, commentString(comment));
      lines2.push(str);
      linesAtValue = lines2.length;
    }
    const { start, end } = flowChars;
    if (lines2.length === 0) {
      return start + end;
    } else {
      if (!reqNewline) {
        const len = lines2.reduce((sum, line) => sum + line.length + 2, 2);
        reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
      }
      if (reqNewline) {
        let str = start;
        for (const line of lines2)
          str += line ? `
${indentStep}${indent}${line}` : "\n";
        return `${str}
${indent}${end}`;
      } else {
        return `${start}${fcPadding}${lines2.join(" ")}${fcPadding}${end}`;
      }
    }
  }
  function addCommentBefore({ indent, options: { commentString } }, lines2, comment, chompKeep) {
    if (comment && chompKeep)
      comment = comment.replace(/^\n+/, "");
    if (comment) {
      const ic = stringifyComment2.indentComment(commentString(comment), indent);
      lines2.push(ic.trimStart());
    }
  }
  stringifyCollection.stringifyCollection = stringifyCollection$1;
  return stringifyCollection;
}
var hasRequiredYAMLMap;
function requireYAMLMap() {
  if (hasRequiredYAMLMap) return YAMLMap;
  hasRequiredYAMLMap = 1;
  var stringifyCollection2 = requireStringifyCollection();
  var addPairToJSMap2 = requireAddPairToJSMap();
  var Collection2 = requireCollection();
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var Scalar2 = requireScalar();
  function findPair(items, key) {
    const k = identity2.isScalar(key) ? key.value : key;
    for (const it of items) {
      if (identity2.isPair(it)) {
        if (it.key === key || it.key === k)
          return it;
        if (identity2.isScalar(it.key) && it.key.value === k)
          return it;
      }
    }
    return void 0;
  }
  let YAMLMap$1 = class YAMLMap extends Collection2.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:map";
    }
    constructor(schema2) {
      super(identity2.MAP, schema2);
      this.items = [];
    }
    /**
     * A generic collection parsing method that can be extended
     * to other node classes that inherit from YAMLMap
     */
    static from(schema2, obj, ctx) {
      const { keepUndefined, replacer } = ctx;
      const map2 = new this(schema2);
      const add = (key, value2) => {
        if (typeof replacer === "function")
          value2 = replacer.call(obj, key, value2);
        else if (Array.isArray(replacer) && !replacer.includes(key))
          return;
        if (value2 !== void 0 || keepUndefined)
          map2.items.push(Pair2.createPair(key, value2, ctx));
      };
      if (obj instanceof Map) {
        for (const [key, value2] of obj)
          add(key, value2);
      } else if (obj && typeof obj === "object") {
        for (const key of Object.keys(obj))
          add(key, obj[key]);
      }
      if (typeof schema2.sortMapEntries === "function") {
        map2.items.sort(schema2.sortMapEntries);
      }
      return map2;
    }
    /**
     * Adds a value to the collection.
     *
     * @param overwrite - If not set `true`, using a key that is already in the
     *   collection will throw. Otherwise, overwrites the previous value.
     */
    add(pair, overwrite) {
      let _pair;
      if (identity2.isPair(pair))
        _pair = pair;
      else if (!pair || typeof pair !== "object" || !("key" in pair)) {
        _pair = new Pair2.Pair(pair, pair?.value);
      } else
        _pair = new Pair2.Pair(pair.key, pair.value);
      const prev = findPair(this.items, _pair.key);
      const sortEntries = this.schema?.sortMapEntries;
      if (prev) {
        if (!overwrite)
          throw new Error(`Key ${_pair.key} already set`);
        if (identity2.isScalar(prev.value) && Scalar2.isScalarValue(_pair.value))
          prev.value.value = _pair.value;
        else
          prev.value = _pair.value;
      } else if (sortEntries) {
        const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
        if (i === -1)
          this.items.push(_pair);
        else
          this.items.splice(i, 0, _pair);
      } else {
        this.items.push(_pair);
      }
    }
    delete(key) {
      const it = findPair(this.items, key);
      if (!it)
        return false;
      const del = this.items.splice(this.items.indexOf(it), 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const it = findPair(this.items, key);
      const node = it?.value;
      return (!keepScalar && identity2.isScalar(node) ? node.value : node) ?? void 0;
    }
    has(key) {
      return !!findPair(this.items, key);
    }
    set(key, value2) {
      this.add(new Pair2.Pair(key, value2), true);
    }
    /**
     * @param ctx - Conversion context, originally set in Document#toJS()
     * @param {Class} Type - If set, forces the returned collection type
     * @returns Instance of Type, Map, or Object
     */
    toJSON(_, ctx, Type) {
      const map2 = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const item of this.items)
        addPairToJSMap2.addPairToJSMap(ctx, map2, item);
      return map2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      for (const item of this.items) {
        if (!identity2.isPair(item))
          throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
      }
      if (!ctx.allNullValues && this.hasAllNullValues(false))
        ctx = Object.assign({}, ctx, { allNullValues: true });
      return stringifyCollection2.stringifyCollection(this, ctx, {
        blockItemPrefix: "",
        flowChars: { start: "{", end: "}" },
        itemIndent: ctx.indent || "",
        onChompKeep,
        onComment
      });
    }
  };
  YAMLMap.YAMLMap = YAMLMap$1;
  YAMLMap.findPair = findPair;
  return YAMLMap;
}
var hasRequiredMap;
function requireMap() {
  if (hasRequiredMap) return map;
  hasRequiredMap = 1;
  var identity2 = requireIdentity();
  var YAMLMap2 = requireYAMLMap();
  const map$1 = {
    collection: "map",
    default: true,
    nodeClass: YAMLMap2.YAMLMap,
    tag: "tag:yaml.org,2002:map",
    resolve(map2, onError) {
      if (!identity2.isMap(map2))
        onError("Expected a mapping for this tag");
      return map2;
    },
    createNode: (schema2, obj, ctx) => YAMLMap2.YAMLMap.from(schema2, obj, ctx)
  };
  map.map = map$1;
  return map;
}
var seq = {};
var YAMLSeq = {};
var hasRequiredYAMLSeq;
function requireYAMLSeq() {
  if (hasRequiredYAMLSeq) return YAMLSeq;
  hasRequiredYAMLSeq = 1;
  var createNode2 = requireCreateNode();
  var stringifyCollection2 = requireStringifyCollection();
  var Collection2 = requireCollection();
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  var toJS2 = requireToJS();
  let YAMLSeq$1 = class YAMLSeq extends Collection2.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:seq";
    }
    constructor(schema2) {
      super(identity2.SEQ, schema2);
      this.items = [];
    }
    add(value2) {
      this.items.push(value2);
    }
    /**
     * Removes a value from the collection.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     *
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return false;
      const del = this.items.splice(idx, 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return void 0;
      const it = this.items[idx];
      return !keepScalar && identity2.isScalar(it) ? it.value : it;
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     */
    has(key) {
      const idx = asItemIndex(key);
      return typeof idx === "number" && idx < this.items.length;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     *
     * If `key` does not contain a representation of an integer, this will throw.
     * It may be wrapped in a `Scalar`.
     */
    set(key, value2) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        throw new Error(`Expected a valid index, not ${key}.`);
      const prev = this.items[idx];
      if (identity2.isScalar(prev) && Scalar2.isScalarValue(value2))
        prev.value = value2;
      else
        this.items[idx] = value2;
    }
    toJSON(_, ctx) {
      const seq2 = [];
      if (ctx?.onCreate)
        ctx.onCreate(seq2);
      let i = 0;
      for (const item of this.items)
        seq2.push(toJS2.toJS(item, String(i++), ctx));
      return seq2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      return stringifyCollection2.stringifyCollection(this, ctx, {
        blockItemPrefix: "- ",
        flowChars: { start: "[", end: "]" },
        itemIndent: (ctx.indent || "") + "  ",
        onChompKeep,
        onComment
      });
    }
    static from(schema2, obj, ctx) {
      const { replacer } = ctx;
      const seq2 = new this(schema2);
      if (obj && Symbol.iterator in Object(obj)) {
        let i = 0;
        for (let it of obj) {
          if (typeof replacer === "function") {
            const key = obj instanceof Set ? it : String(i++);
            it = replacer.call(obj, key, it);
          }
          seq2.items.push(createNode2.createNode(it, void 0, ctx));
        }
      }
      return seq2;
    }
  };
  function asItemIndex(key) {
    let idx = identity2.isScalar(key) ? key.value : key;
    if (idx && typeof idx === "string")
      idx = Number(idx);
    return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
  }
  YAMLSeq.YAMLSeq = YAMLSeq$1;
  return YAMLSeq;
}
var hasRequiredSeq;
function requireSeq() {
  if (hasRequiredSeq) return seq;
  hasRequiredSeq = 1;
  var identity2 = requireIdentity();
  var YAMLSeq2 = requireYAMLSeq();
  const seq$1 = {
    collection: "seq",
    default: true,
    nodeClass: YAMLSeq2.YAMLSeq,
    tag: "tag:yaml.org,2002:seq",
    resolve(seq2, onError) {
      if (!identity2.isSeq(seq2))
        onError("Expected a sequence for this tag");
      return seq2;
    },
    createNode: (schema2, obj, ctx) => YAMLSeq2.YAMLSeq.from(schema2, obj, ctx)
  };
  seq.seq = seq$1;
  return seq;
}
var string = {};
var hasRequiredString;
function requireString() {
  if (hasRequiredString) return string;
  hasRequiredString = 1;
  var stringifyString2 = requireStringifyString();
  const string$1 = {
    identify: (value2) => typeof value2 === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str) => str,
    stringify(item, ctx, onComment, onChompKeep) {
      ctx = Object.assign({ actualString: true }, ctx);
      return stringifyString2.stringifyString(item, ctx, onComment, onChompKeep);
    }
  };
  string.string = string$1;
  return string;
}
var tags = {};
var _null = {};
var hasRequired_null;
function require_null() {
  if (hasRequired_null) return _null;
  hasRequired_null = 1;
  var Scalar2 = requireScalar();
  const nullTag = {
    identify: (value2) => value2 == null,
    createNode: () => new Scalar2.Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^(?:~|[Nn]ull|NULL)?$/,
    resolve: () => new Scalar2.Scalar(null),
    stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
  };
  _null.nullTag = nullTag;
  return _null;
}
var bool$1 = {};
var hasRequiredBool$1;
function requireBool$1() {
  if (hasRequiredBool$1) return bool$1;
  hasRequiredBool$1 = 1;
  var Scalar2 = requireScalar();
  const boolTag = {
    identify: (value2) => typeof value2 === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
    resolve: (str) => new Scalar2.Scalar(str[0] === "t" || str[0] === "T"),
    stringify({ source, value: value2 }, ctx) {
      if (source && boolTag.test.test(source)) {
        const sv = source[0] === "t" || source[0] === "T";
        if (value2 === sv)
          return source;
      }
      return value2 ? ctx.options.trueStr : ctx.options.falseStr;
    }
  };
  bool$1.boolTag = boolTag;
  return bool$1;
}
var float$1 = {};
var stringifyNumber = {};
var hasRequiredStringifyNumber;
function requireStringifyNumber() {
  if (hasRequiredStringifyNumber) return stringifyNumber;
  hasRequiredStringifyNumber = 1;
  function stringifyNumber$1({ format, minFractionDigits, tag, value: value2 }) {
    if (typeof value2 === "bigint")
      return String(value2);
    const num = typeof value2 === "number" ? value2 : Number(value2);
    if (!isFinite(num))
      return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
    let n = Object.is(value2, -0) ? "-0" : JSON.stringify(value2);
    if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
      let i = n.indexOf(".");
      if (i < 0) {
        i = n.length;
        n += ".";
      }
      let d = minFractionDigits - (n.length - i - 1);
      while (d-- > 0)
        n += "0";
    }
    return n;
  }
  stringifyNumber.stringifyNumber = stringifyNumber$1;
  return stringifyNumber;
}
var hasRequiredFloat$1;
function requireFloat$1() {
  if (hasRequiredFloat$1) return float$1;
  hasRequiredFloat$1 = 1;
  var Scalar2 = requireScalar();
  var stringifyNumber2 = requireStringifyNumber();
  const floatNaN = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber2.stringifyNumber
  };
  const floatExp = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber2.stringifyNumber(node);
    }
  };
  const float2 = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
    resolve(str) {
      const node = new Scalar2.Scalar(parseFloat(str));
      const dot = str.indexOf(".");
      if (dot !== -1 && str[str.length - 1] === "0")
        node.minFractionDigits = str.length - dot - 1;
      return node;
    },
    stringify: stringifyNumber2.stringifyNumber
  };
  float$1.float = float2;
  float$1.floatExp = floatExp;
  float$1.floatNaN = floatNaN;
  return float$1;
}
var int$1 = {};
var hasRequiredInt$1;
function requireInt$1() {
  if (hasRequiredInt$1) return int$1;
  hasRequiredInt$1 = 1;
  var stringifyNumber2 = requireStringifyNumber();
  const intIdentify = (value2) => typeof value2 === "bigint" || Number.isInteger(value2);
  const intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
  function intStringify(node, radix, prefix) {
    const { value: value2 } = node;
    if (intIdentify(value2) && value2 >= 0)
      return prefix + value2.toString(radix);
    return stringifyNumber2.stringifyNumber(node);
  }
  const intOct = {
    identify: (value2) => intIdentify(value2) && value2 >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^0o[0-7]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
    stringify: (node) => intStringify(node, 8, "0o")
  };
  const int2 = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber2.stringifyNumber
  };
  const intHex = {
    identify: (value2) => intIdentify(value2) && value2 >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^0x[0-9a-fA-F]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };
  int$1.int = int2;
  int$1.intHex = intHex;
  int$1.intOct = intOct;
  return int$1;
}
var schema$2 = {};
var hasRequiredSchema$3;
function requireSchema$3() {
  if (hasRequiredSchema$3) return schema$2;
  hasRequiredSchema$3 = 1;
  var map2 = requireMap();
  var _null2 = require_null();
  var seq2 = requireSeq();
  var string2 = requireString();
  var bool2 = requireBool$1();
  var float2 = requireFloat$1();
  var int2 = requireInt$1();
  const schema2 = [
    map2.map,
    seq2.seq,
    string2.string,
    _null2.nullTag,
    bool2.boolTag,
    int2.intOct,
    int2.int,
    int2.intHex,
    float2.floatNaN,
    float2.floatExp,
    float2.float
  ];
  schema$2.schema = schema2;
  return schema$2;
}
var schema$1 = {};
var hasRequiredSchema$2;
function requireSchema$2() {
  if (hasRequiredSchema$2) return schema$1;
  hasRequiredSchema$2 = 1;
  var Scalar2 = requireScalar();
  var map2 = requireMap();
  var seq2 = requireSeq();
  function intIdentify(value2) {
    return typeof value2 === "bigint" || Number.isInteger(value2);
  }
  const stringifyJSON = ({ value: value2 }) => JSON.stringify(value2);
  const jsonScalars = [
    {
      identify: (value2) => typeof value2 === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify: stringifyJSON
    },
    {
      identify: (value2) => value2 == null,
      createNode: () => new Scalar2.Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^null$/,
      resolve: () => null,
      stringify: stringifyJSON
    },
    {
      identify: (value2) => typeof value2 === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^true$|^false$/,
      resolve: (str) => str === "true",
      stringify: stringifyJSON
    },
    {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^-?(?:0|[1-9][0-9]*)$/,
      resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
      stringify: ({ value: value2 }) => intIdentify(value2) ? value2.toString() : JSON.stringify(value2)
    },
    {
      identify: (value2) => typeof value2 === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
      resolve: (str) => parseFloat(str),
      stringify: stringifyJSON
    }
  ];
  const jsonError = {
    default: true,
    tag: "",
    test: /^/,
    resolve(str, onError) {
      onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
      return str;
    }
  };
  const schema2 = [map2.map, seq2.seq].concat(jsonScalars, jsonError);
  schema$1.schema = schema2;
  return schema$1;
}
var binary = {};
var hasRequiredBinary;
function requireBinary() {
  if (hasRequiredBinary) return binary;
  hasRequiredBinary = 1;
  var node_buffer = require$$0$1;
  var Scalar2 = requireScalar();
  var stringifyString2 = requireStringifyString();
  const binary$1 = {
    identify: (value2) => value2 instanceof Uint8Array,
    // Buffer inherits from Uint8Array
    default: false,
    tag: "tag:yaml.org,2002:binary",
    /**
     * Returns a Buffer in node and an Uint8Array in browsers
     *
     * To use the resulting buffer as an image, you'll want to do something like:
     *
     *   const blob = new Blob([buffer], { type: 'image/jpeg' })
     *   document.querySelector('#photo').src = URL.createObjectURL(blob)
     */
    resolve(src, onError) {
      if (typeof node_buffer.Buffer === "function") {
        return node_buffer.Buffer.from(src, "base64");
      } else if (typeof atob === "function") {
        const str = atob(src.replace(/[\n\r]/g, ""));
        const buffer = new Uint8Array(str.length);
        for (let i = 0; i < str.length; ++i)
          buffer[i] = str.charCodeAt(i);
        return buffer;
      } else {
        onError("This environment does not support reading binary tags; either Buffer or atob is required");
        return src;
      }
    },
    stringify({ comment, type, value: value2 }, ctx, onComment, onChompKeep) {
      if (!value2)
        return "";
      const buf = value2;
      let str;
      if (typeof node_buffer.Buffer === "function") {
        str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
      } else if (typeof btoa === "function") {
        let s = "";
        for (let i = 0; i < buf.length; ++i)
          s += String.fromCharCode(buf[i]);
        str = btoa(s);
      } else {
        throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
      }
      type ?? (type = Scalar2.Scalar.BLOCK_LITERAL);
      if (type !== Scalar2.Scalar.QUOTE_DOUBLE) {
        const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
        const n = Math.ceil(str.length / lineWidth);
        const lines2 = new Array(n);
        for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
          lines2[i] = str.substr(o, lineWidth);
        }
        str = lines2.join(type === Scalar2.Scalar.BLOCK_LITERAL ? "\n" : " ");
      }
      return stringifyString2.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
    }
  };
  binary.binary = binary$1;
  return binary;
}
var omap = {};
var pairs = {};
var hasRequiredPairs;
function requirePairs() {
  if (hasRequiredPairs) return pairs;
  hasRequiredPairs = 1;
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var Scalar2 = requireScalar();
  var YAMLSeq2 = requireYAMLSeq();
  function resolvePairs(seq2, onError) {
    if (identity2.isSeq(seq2)) {
      for (let i = 0; i < seq2.items.length; ++i) {
        let item = seq2.items[i];
        if (identity2.isPair(item))
          continue;
        else if (identity2.isMap(item)) {
          if (item.items.length > 1)
            onError("Each pair must have its own sequence indicator");
          const pair = item.items[0] || new Pair2.Pair(new Scalar2.Scalar(null));
          if (item.commentBefore)
            pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
          if (item.comment) {
            const cn = pair.value ?? pair.key;
            cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
          }
          item = pair;
        }
        seq2.items[i] = identity2.isPair(item) ? item : new Pair2.Pair(item);
      }
    } else
      onError("Expected a sequence for this tag");
    return seq2;
  }
  function createPairs(schema2, iterable, ctx) {
    const { replacer } = ctx;
    const pairs2 = new YAMLSeq2.YAMLSeq(schema2);
    pairs2.tag = "tag:yaml.org,2002:pairs";
    let i = 0;
    if (iterable && Symbol.iterator in Object(iterable))
      for (let it of iterable) {
        if (typeof replacer === "function")
          it = replacer.call(iterable, String(i++), it);
        let key, value2;
        if (Array.isArray(it)) {
          if (it.length === 2) {
            key = it[0];
            value2 = it[1];
          } else
            throw new TypeError(`Expected [key, value] tuple: ${it}`);
        } else if (it && it instanceof Object) {
          const keys = Object.keys(it);
          if (keys.length === 1) {
            key = keys[0];
            value2 = it[key];
          } else {
            throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
          }
        } else {
          key = it;
        }
        pairs2.items.push(Pair2.createPair(key, value2, ctx));
      }
    return pairs2;
  }
  const pairs$1 = {
    collection: "seq",
    default: false,
    tag: "tag:yaml.org,2002:pairs",
    resolve: resolvePairs,
    createNode: createPairs
  };
  pairs.createPairs = createPairs;
  pairs.pairs = pairs$1;
  pairs.resolvePairs = resolvePairs;
  return pairs;
}
var hasRequiredOmap;
function requireOmap() {
  if (hasRequiredOmap) return omap;
  hasRequiredOmap = 1;
  var identity2 = requireIdentity();
  var toJS2 = requireToJS();
  var YAMLMap2 = requireYAMLMap();
  var YAMLSeq2 = requireYAMLSeq();
  var pairs2 = requirePairs();
  class YAMLOMap extends YAMLSeq2.YAMLSeq {
    constructor() {
      super();
      this.add = YAMLMap2.YAMLMap.prototype.add.bind(this);
      this.delete = YAMLMap2.YAMLMap.prototype.delete.bind(this);
      this.get = YAMLMap2.YAMLMap.prototype.get.bind(this);
      this.has = YAMLMap2.YAMLMap.prototype.has.bind(this);
      this.set = YAMLMap2.YAMLMap.prototype.set.bind(this);
      this.tag = YAMLOMap.tag;
    }
    /**
     * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
     * but TypeScript won't allow widening the signature of a child method.
     */
    toJSON(_, ctx) {
      if (!ctx)
        return super.toJSON(_);
      const map2 = /* @__PURE__ */ new Map();
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const pair of this.items) {
        let key, value2;
        if (identity2.isPair(pair)) {
          key = toJS2.toJS(pair.key, "", ctx);
          value2 = toJS2.toJS(pair.value, key, ctx);
        } else {
          key = toJS2.toJS(pair, "", ctx);
        }
        if (map2.has(key))
          throw new Error("Ordered maps must not include duplicate keys");
        map2.set(key, value2);
      }
      return map2;
    }
    static from(schema2, iterable, ctx) {
      const pairs$1 = pairs2.createPairs(schema2, iterable, ctx);
      const omap2 = new this();
      omap2.items = pairs$1.items;
      return omap2;
    }
  }
  YAMLOMap.tag = "tag:yaml.org,2002:omap";
  const omap$1 = {
    collection: "seq",
    identify: (value2) => value2 instanceof Map,
    nodeClass: YAMLOMap,
    default: false,
    tag: "tag:yaml.org,2002:omap",
    resolve(seq2, onError) {
      const pairs$1 = pairs2.resolvePairs(seq2, onError);
      const seenKeys = [];
      for (const { key } of pairs$1.items) {
        if (identity2.isScalar(key)) {
          if (seenKeys.includes(key.value)) {
            onError(`Ordered maps must not include duplicate keys: ${key.value}`);
          } else {
            seenKeys.push(key.value);
          }
        }
      }
      return Object.assign(new YAMLOMap(), pairs$1);
    },
    createNode: (schema2, iterable, ctx) => YAMLOMap.from(schema2, iterable, ctx)
  };
  omap.YAMLOMap = YAMLOMap;
  omap.omap = omap$1;
  return omap;
}
var schema = {};
var bool = {};
var hasRequiredBool;
function requireBool() {
  if (hasRequiredBool) return bool;
  hasRequiredBool = 1;
  var Scalar2 = requireScalar();
  function boolStringify({ value: value2, source }, ctx) {
    const boolObj = value2 ? trueTag : falseTag;
    if (source && boolObj.test.test(source))
      return source;
    return value2 ? ctx.options.trueStr : ctx.options.falseStr;
  }
  const trueTag = {
    identify: (value2) => value2 === true,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
    resolve: () => new Scalar2.Scalar(true),
    stringify: boolStringify
  };
  const falseTag = {
    identify: (value2) => value2 === false,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
    resolve: () => new Scalar2.Scalar(false),
    stringify: boolStringify
  };
  bool.falseTag = falseTag;
  bool.trueTag = trueTag;
  return bool;
}
var float = {};
var hasRequiredFloat;
function requireFloat() {
  if (hasRequiredFloat) return float;
  hasRequiredFloat = 1;
  var Scalar2 = requireScalar();
  var stringifyNumber2 = requireStringifyNumber();
  const floatNaN = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber2.stringifyNumber
  };
  const floatExp = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str.replace(/_/g, "")),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber2.stringifyNumber(node);
    }
  };
  const float$12 = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
    resolve(str) {
      const node = new Scalar2.Scalar(parseFloat(str.replace(/_/g, "")));
      const dot = str.indexOf(".");
      if (dot !== -1) {
        const f = str.substring(dot + 1).replace(/_/g, "");
        if (f[f.length - 1] === "0")
          node.minFractionDigits = f.length;
      }
      return node;
    },
    stringify: stringifyNumber2.stringifyNumber
  };
  float.float = float$12;
  float.floatExp = floatExp;
  float.floatNaN = floatNaN;
  return float;
}
var int = {};
var hasRequiredInt;
function requireInt() {
  if (hasRequiredInt) return int;
  hasRequiredInt = 1;
  var stringifyNumber2 = requireStringifyNumber();
  const intIdentify = (value2) => typeof value2 === "bigint" || Number.isInteger(value2);
  function intResolve(str, offset, radix, { intAsBigInt }) {
    const sign = str[0];
    if (sign === "-" || sign === "+")
      offset += 1;
    str = str.substring(offset).replace(/_/g, "");
    if (intAsBigInt) {
      switch (radix) {
        case 2:
          str = `0b${str}`;
          break;
        case 8:
          str = `0o${str}`;
          break;
        case 16:
          str = `0x${str}`;
          break;
      }
      const n2 = BigInt(str);
      return sign === "-" ? BigInt(-1) * n2 : n2;
    }
    const n = parseInt(str, radix);
    return sign === "-" ? -1 * n : n;
  }
  function intStringify(node, radix, prefix) {
    const { value: value2 } = node;
    if (intIdentify(value2)) {
      const str = value2.toString(radix);
      return value2 < 0 ? "-" + prefix + str.substr(1) : prefix + str;
    }
    return stringifyNumber2.stringifyNumber(node);
  }
  const intBin = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "BIN",
    test: /^[-+]?0b[0-1_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
    stringify: (node) => intStringify(node, 2, "0b")
  };
  const intOct = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^[-+]?0[0-7_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
    stringify: (node) => intStringify(node, 8, "0")
  };
  const int$12 = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9][0-9_]*$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber2.stringifyNumber
  };
  const intHex = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^[-+]?0x[0-9a-fA-F_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };
  int.int = int$12;
  int.intBin = intBin;
  int.intHex = intHex;
  int.intOct = intOct;
  return int;
}
var set = {};
var hasRequiredSet;
function requireSet() {
  if (hasRequiredSet) return set;
  hasRequiredSet = 1;
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var YAMLMap2 = requireYAMLMap();
  class YAMLSet extends YAMLMap2.YAMLMap {
    constructor(schema2) {
      super(schema2);
      this.tag = YAMLSet.tag;
    }
    add(key) {
      let pair;
      if (identity2.isPair(key))
        pair = key;
      else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
        pair = new Pair2.Pair(key.key, null);
      else
        pair = new Pair2.Pair(key, null);
      const prev = YAMLMap2.findPair(this.items, pair.key);
      if (!prev)
        this.items.push(pair);
    }
    /**
     * If `keepPair` is `true`, returns the Pair matching `key`.
     * Otherwise, returns the value of that Pair's key.
     */
    get(key, keepPair) {
      const pair = YAMLMap2.findPair(this.items, key);
      return !keepPair && identity2.isPair(pair) ? identity2.isScalar(pair.key) ? pair.key.value : pair.key : pair;
    }
    set(key, value2) {
      if (typeof value2 !== "boolean")
        throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value2}`);
      const prev = YAMLMap2.findPair(this.items, key);
      if (prev && !value2) {
        this.items.splice(this.items.indexOf(prev), 1);
      } else if (!prev && value2) {
        this.items.push(new Pair2.Pair(key));
      }
    }
    toJSON(_, ctx) {
      return super.toJSON(_, ctx, Set);
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      if (this.hasAllNullValues(true))
        return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
      else
        throw new Error("Set items must all have null values");
    }
    static from(schema2, iterable, ctx) {
      const { replacer } = ctx;
      const set2 = new this(schema2);
      if (iterable && Symbol.iterator in Object(iterable))
        for (let value2 of iterable) {
          if (typeof replacer === "function")
            value2 = replacer.call(iterable, value2, value2);
          set2.items.push(Pair2.createPair(value2, null, ctx));
        }
      return set2;
    }
  }
  YAMLSet.tag = "tag:yaml.org,2002:set";
  const set$1 = {
    collection: "map",
    identify: (value2) => value2 instanceof Set,
    nodeClass: YAMLSet,
    default: false,
    tag: "tag:yaml.org,2002:set",
    createNode: (schema2, iterable, ctx) => YAMLSet.from(schema2, iterable, ctx),
    resolve(map2, onError) {
      if (identity2.isMap(map2)) {
        if (map2.hasAllNullValues(true))
          return Object.assign(new YAMLSet(), map2);
        else
          onError("Set items must all have null values");
      } else
        onError("Expected a mapping for this tag");
      return map2;
    }
  };
  set.YAMLSet = YAMLSet;
  set.set = set$1;
  return set;
}
var timestamp = {};
var hasRequiredTimestamp;
function requireTimestamp() {
  if (hasRequiredTimestamp) return timestamp;
  hasRequiredTimestamp = 1;
  var stringifyNumber2 = requireStringifyNumber();
  function parseSexagesimal(str, asBigInt) {
    const sign = str[0];
    const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
    const num = (n) => asBigInt ? BigInt(n) : Number(n);
    const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
    return sign === "-" ? num(-1) * res : res;
  }
  function stringifySexagesimal(node) {
    let { value: value2 } = node;
    let num = (n) => n;
    if (typeof value2 === "bigint")
      num = (n) => BigInt(n);
    else if (isNaN(value2) || !isFinite(value2))
      return stringifyNumber2.stringifyNumber(node);
    let sign = "";
    if (value2 < 0) {
      sign = "-";
      value2 *= num(-1);
    }
    const _60 = num(60);
    const parts = [value2 % _60];
    if (value2 < 60) {
      parts.unshift(0);
    } else {
      value2 = (value2 - parts[0]) / _60;
      parts.unshift(value2 % _60);
      if (value2 >= 60) {
        value2 = (value2 - parts[0]) / _60;
        parts.unshift(value2);
      }
    }
    return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
  }
  const intTime = {
    identify: (value2) => typeof value2 === "bigint" || Number.isInteger(value2),
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
    resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
    stringify: stringifySexagesimal
  };
  const floatTime = {
    identify: (value2) => typeof value2 === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
    resolve: (str) => parseSexagesimal(str, false),
    stringify: stringifySexagesimal
  };
  const timestamp$1 = {
    identify: (value2) => value2 instanceof Date,
    default: true,
    tag: "tag:yaml.org,2002:timestamp",
    // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
    // may be omitted altogether, resulting in a date format. In such a case, the time part is
    // assumed to be 00:00:00Z (start of day, UTC).
    test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
    resolve(str) {
      const match = str.match(timestamp$1.test);
      if (!match)
        throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
      const [, year, month, day, hour, minute, second] = match.map(Number);
      const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
      let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
      const tz = match[8];
      if (tz && tz !== "Z") {
        let d = parseSexagesimal(tz, false);
        if (Math.abs(d) < 30)
          d *= 60;
        date -= 6e4 * d;
      }
      return new Date(date);
    },
    stringify: ({ value: value2 }) => value2?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
  };
  timestamp.floatTime = floatTime;
  timestamp.intTime = intTime;
  timestamp.timestamp = timestamp$1;
  return timestamp;
}
var hasRequiredSchema$1;
function requireSchema$1() {
  if (hasRequiredSchema$1) return schema;
  hasRequiredSchema$1 = 1;
  var map2 = requireMap();
  var _null2 = require_null();
  var seq2 = requireSeq();
  var string2 = requireString();
  var binary2 = requireBinary();
  var bool2 = requireBool();
  var float2 = requireFloat();
  var int2 = requireInt();
  var merge2 = requireMerge();
  var omap2 = requireOmap();
  var pairs2 = requirePairs();
  var set2 = requireSet();
  var timestamp2 = requireTimestamp();
  const schema$12 = [
    map2.map,
    seq2.seq,
    string2.string,
    _null2.nullTag,
    bool2.trueTag,
    bool2.falseTag,
    int2.intBin,
    int2.intOct,
    int2.int,
    int2.intHex,
    float2.floatNaN,
    float2.floatExp,
    float2.float,
    binary2.binary,
    merge2.merge,
    omap2.omap,
    pairs2.pairs,
    set2.set,
    timestamp2.intTime,
    timestamp2.floatTime,
    timestamp2.timestamp
  ];
  schema.schema = schema$12;
  return schema;
}
var hasRequiredTags;
function requireTags() {
  if (hasRequiredTags) return tags;
  hasRequiredTags = 1;
  var map2 = requireMap();
  var _null2 = require_null();
  var seq2 = requireSeq();
  var string2 = requireString();
  var bool2 = requireBool$1();
  var float2 = requireFloat$1();
  var int2 = requireInt$1();
  var schema2 = requireSchema$3();
  var schema$12 = requireSchema$2();
  var binary2 = requireBinary();
  var merge2 = requireMerge();
  var omap2 = requireOmap();
  var pairs2 = requirePairs();
  var schema$22 = requireSchema$1();
  var set2 = requireSet();
  var timestamp2 = requireTimestamp();
  const schemas = /* @__PURE__ */ new Map([
    ["core", schema2.schema],
    ["failsafe", [map2.map, seq2.seq, string2.string]],
    ["json", schema$12.schema],
    ["yaml11", schema$22.schema],
    ["yaml-1.1", schema$22.schema]
  ]);
  const tagsByName = {
    binary: binary2.binary,
    bool: bool2.boolTag,
    float: float2.float,
    floatExp: float2.floatExp,
    floatNaN: float2.floatNaN,
    floatTime: timestamp2.floatTime,
    int: int2.int,
    intHex: int2.intHex,
    intOct: int2.intOct,
    intTime: timestamp2.intTime,
    map: map2.map,
    merge: merge2.merge,
    null: _null2.nullTag,
    omap: omap2.omap,
    pairs: pairs2.pairs,
    seq: seq2.seq,
    set: set2.set,
    timestamp: timestamp2.timestamp
  };
  const coreKnownTags = {
    "tag:yaml.org,2002:binary": binary2.binary,
    "tag:yaml.org,2002:merge": merge2.merge,
    "tag:yaml.org,2002:omap": omap2.omap,
    "tag:yaml.org,2002:pairs": pairs2.pairs,
    "tag:yaml.org,2002:set": set2.set,
    "tag:yaml.org,2002:timestamp": timestamp2.timestamp
  };
  function getTags(customTags, schemaName, addMergeTag) {
    const schemaTags = schemas.get(schemaName);
    if (schemaTags && !customTags) {
      return addMergeTag && !schemaTags.includes(merge2.merge) ? schemaTags.concat(merge2.merge) : schemaTags.slice();
    }
    let tags2 = schemaTags;
    if (!tags2) {
      if (Array.isArray(customTags))
        tags2 = [];
      else {
        const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
      }
    }
    if (Array.isArray(customTags)) {
      for (const tag of customTags)
        tags2 = tags2.concat(tag);
    } else if (typeof customTags === "function") {
      tags2 = customTags(tags2.slice());
    }
    if (addMergeTag)
      tags2 = tags2.concat(merge2.merge);
    return tags2.reduce((tags3, tag) => {
      const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
      if (!tagObj) {
        const tagName = JSON.stringify(tag);
        const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
      }
      if (!tags3.includes(tagObj))
        tags3.push(tagObj);
      return tags3;
    }, []);
  }
  tags.coreKnownTags = coreKnownTags;
  tags.getTags = getTags;
  return tags;
}
var hasRequiredSchema;
function requireSchema() {
  if (hasRequiredSchema) return Schema;
  hasRequiredSchema = 1;
  var identity2 = requireIdentity();
  var map2 = requireMap();
  var seq2 = requireSeq();
  var string2 = requireString();
  var tags2 = requireTags();
  const sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  let Schema$1 = class Schema2 {
    constructor({ compat, customTags, merge: merge2, resolveKnownTags, schema: schema2, sortMapEntries, toStringDefaults }) {
      this.compat = Array.isArray(compat) ? tags2.getTags(compat, "compat") : compat ? tags2.getTags(null, compat) : null;
      this.name = typeof schema2 === "string" && schema2 || "core";
      this.knownTags = resolveKnownTags ? tags2.coreKnownTags : {};
      this.tags = tags2.getTags(customTags, this.name, merge2);
      this.toStringOptions = toStringDefaults ?? null;
      Object.defineProperty(this, identity2.MAP, { value: map2.map });
      Object.defineProperty(this, identity2.SCALAR, { value: string2.string });
      Object.defineProperty(this, identity2.SEQ, { value: seq2.seq });
      this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
    }
    clone() {
      const copy = Object.create(Schema2.prototype, Object.getOwnPropertyDescriptors(this));
      copy.tags = this.tags.slice();
      return copy;
    }
  };
  Schema.Schema = Schema$1;
  return Schema;
}
var stringifyDocument = {};
var hasRequiredStringifyDocument;
function requireStringifyDocument() {
  if (hasRequiredStringifyDocument) return stringifyDocument;
  hasRequiredStringifyDocument = 1;
  var identity2 = requireIdentity();
  var stringify2 = requireStringify();
  var stringifyComment2 = requireStringifyComment();
  function stringifyDocument$1(doc, options) {
    const lines2 = [];
    let hasDirectives = options.directives === true;
    if (options.directives !== false && doc.directives) {
      const dir = doc.directives.toString(doc);
      if (dir) {
        lines2.push(dir);
        hasDirectives = true;
      } else if (doc.directives.docStart)
        hasDirectives = true;
    }
    if (hasDirectives)
      lines2.push("---");
    const ctx = stringify2.createStringifyContext(doc, options);
    const { commentString } = ctx.options;
    if (doc.commentBefore) {
      if (lines2.length !== 1)
        lines2.unshift("");
      const cs = commentString(doc.commentBefore);
      lines2.unshift(stringifyComment2.indentComment(cs, ""));
    }
    let chompKeep = false;
    let contentComment = null;
    if (doc.contents) {
      if (identity2.isNode(doc.contents)) {
        if (doc.contents.spaceBefore && hasDirectives)
          lines2.push("");
        if (doc.contents.commentBefore) {
          const cs = commentString(doc.contents.commentBefore);
          lines2.push(stringifyComment2.indentComment(cs, ""));
        }
        ctx.forceBlockIndent = !!doc.comment;
        contentComment = doc.contents.comment;
      }
      const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
      let body = stringify2.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
      if (contentComment)
        body += stringifyComment2.lineComment(body, "", commentString(contentComment));
      if ((body[0] === "|" || body[0] === ">") && lines2[lines2.length - 1] === "---") {
        lines2[lines2.length - 1] = `--- ${body}`;
      } else
        lines2.push(body);
    } else {
      lines2.push(stringify2.stringify(doc.contents, ctx));
    }
    if (doc.directives?.docEnd) {
      if (doc.comment) {
        const cs = commentString(doc.comment);
        if (cs.includes("\n")) {
          lines2.push("...");
          lines2.push(stringifyComment2.indentComment(cs, ""));
        } else {
          lines2.push(`... ${cs}`);
        }
      } else {
        lines2.push("...");
      }
    } else {
      let dc = doc.comment;
      if (dc && chompKeep)
        dc = dc.replace(/^\n+/, "");
      if (dc) {
        if ((!chompKeep || contentComment) && lines2[lines2.length - 1] !== "")
          lines2.push("");
        lines2.push(stringifyComment2.indentComment(commentString(dc), ""));
      }
    }
    return lines2.join("\n") + "\n";
  }
  stringifyDocument.stringifyDocument = stringifyDocument$1;
  return stringifyDocument;
}
var hasRequiredDocument;
function requireDocument() {
  if (hasRequiredDocument) return Document;
  hasRequiredDocument = 1;
  var Alias2 = requireAlias();
  var Collection2 = requireCollection();
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var toJS2 = requireToJS();
  var Schema2 = requireSchema();
  var stringifyDocument2 = requireStringifyDocument();
  var anchors2 = requireAnchors();
  var applyReviver2 = requireApplyReviver();
  var createNode2 = requireCreateNode();
  var directives2 = requireDirectives();
  let Document$1 = class Document2 {
    constructor(value2, replacer, options) {
      this.commentBefore = null;
      this.comment = null;
      this.errors = [];
      this.warnings = [];
      Object.defineProperty(this, identity2.NODE_TYPE, { value: identity2.DOC });
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const opt = Object.assign({
        intAsBigInt: false,
        keepSourceTokens: false,
        logLevel: "warn",
        prettyErrors: true,
        strict: true,
        stringKeys: false,
        uniqueKeys: true,
        version: "1.2"
      }, options);
      this.options = opt;
      let { version } = opt;
      if (options?._directives) {
        this.directives = options._directives.atDocument();
        if (this.directives.yaml.explicit)
          version = this.directives.yaml.version;
      } else
        this.directives = new directives2.Directives({ version });
      this.setSchema(version, options);
      this.contents = value2 === void 0 ? null : this.createNode(value2, _replacer, options);
    }
    /**
     * Create a deep copy of this Document and its contents.
     *
     * Custom Node values that inherit from `Object` still refer to their original instances.
     */
    clone() {
      const copy = Object.create(Document2.prototype, {
        [identity2.NODE_TYPE]: { value: identity2.DOC }
      });
      copy.commentBefore = this.commentBefore;
      copy.comment = this.comment;
      copy.errors = this.errors.slice();
      copy.warnings = this.warnings.slice();
      copy.options = Object.assign({}, this.options);
      if (this.directives)
        copy.directives = this.directives.clone();
      copy.schema = this.schema.clone();
      copy.contents = identity2.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** Adds a value to the document. */
    add(value2) {
      if (assertCollection(this.contents))
        this.contents.add(value2);
    }
    /** Adds a value to the document. */
    addIn(path2, value2) {
      if (assertCollection(this.contents))
        this.contents.addIn(path2, value2);
    }
    /**
     * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
     *
     * If `node` already has an anchor, `name` is ignored.
     * Otherwise, the `node.anchor` value will be set to `name`,
     * or if an anchor with that name is already present in the document,
     * `name` will be used as a prefix for a new unique anchor.
     * If `name` is undefined, the generated anchor will use 'a' as a prefix.
     */
    createAlias(node, name) {
      if (!node.anchor) {
        const prev = anchors2.anchorNames(this);
        node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        !name || prev.has(name) ? anchors2.findNewAnchor(name || "a", prev) : name;
      }
      return new Alias2.Alias(node.anchor);
    }
    createNode(value2, replacer, options) {
      let _replacer = void 0;
      if (typeof replacer === "function") {
        value2 = replacer.call({ "": value2 }, "", value2);
        _replacer = replacer;
      } else if (Array.isArray(replacer)) {
        const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
        const asStr = replacer.filter(keyToStr).map(String);
        if (asStr.length > 0)
          replacer = replacer.concat(asStr);
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
      const { onAnchor, setAnchors, sourceObjects } = anchors2.createNodeAnchors(
        this,
        // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        anchorPrefix || "a"
      );
      const ctx = {
        aliasDuplicateObjects: aliasDuplicateObjects ?? true,
        keepUndefined: keepUndefined ?? false,
        onAnchor,
        onTagObj,
        replacer: _replacer,
        schema: this.schema,
        sourceObjects
      };
      const node = createNode2.createNode(value2, tag, ctx);
      if (flow && identity2.isCollection(node))
        node.flow = true;
      setAnchors();
      return node;
    }
    /**
     * Convert a key and a value into a `Pair` using the current schema,
     * recursively wrapping all values as `Scalar` or `Collection` nodes.
     */
    createPair(key, value2, options = {}) {
      const k = this.createNode(key, null, options);
      const v = this.createNode(value2, null, options);
      return new Pair2.Pair(k, v);
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      return assertCollection(this.contents) ? this.contents.delete(key) : false;
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path2) {
      if (Collection2.isEmptyPath(path2)) {
        if (this.contents == null)
          return false;
        this.contents = null;
        return true;
      }
      return assertCollection(this.contents) ? this.contents.deleteIn(path2) : false;
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    get(key, keepScalar) {
      return identity2.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
    }
    /**
     * Returns item at `path`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path2, keepScalar) {
      if (Collection2.isEmptyPath(path2))
        return !keepScalar && identity2.isScalar(this.contents) ? this.contents.value : this.contents;
      return identity2.isCollection(this.contents) ? this.contents.getIn(path2, keepScalar) : void 0;
    }
    /**
     * Checks if the document includes a value with the key `key`.
     */
    has(key) {
      return identity2.isCollection(this.contents) ? this.contents.has(key) : false;
    }
    /**
     * Checks if the document includes a value at `path`.
     */
    hasIn(path2) {
      if (Collection2.isEmptyPath(path2))
        return this.contents !== void 0;
      return identity2.isCollection(this.contents) ? this.contents.hasIn(path2) : false;
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    set(key, value2) {
      if (this.contents == null) {
        this.contents = Collection2.collectionFromPath(this.schema, [key], value2);
      } else if (assertCollection(this.contents)) {
        this.contents.set(key, value2);
      }
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path2, value2) {
      if (Collection2.isEmptyPath(path2)) {
        this.contents = value2;
      } else if (this.contents == null) {
        this.contents = Collection2.collectionFromPath(this.schema, Array.from(path2), value2);
      } else if (assertCollection(this.contents)) {
        this.contents.setIn(path2, value2);
      }
    }
    /**
     * Change the YAML version and schema used by the document.
     * A `null` version disables support for directives, explicit tags, anchors, and aliases.
     * It also requires the `schema` option to be given as a `Schema` instance value.
     *
     * Overrides all previously set schema options.
     */
    setSchema(version, options = {}) {
      if (typeof version === "number")
        version = String(version);
      let opt;
      switch (version) {
        case "1.1":
          if (this.directives)
            this.directives.yaml.version = "1.1";
          else
            this.directives = new directives2.Directives({ version: "1.1" });
          opt = { resolveKnownTags: false, schema: "yaml-1.1" };
          break;
        case "1.2":
        case "next":
          if (this.directives)
            this.directives.yaml.version = version;
          else
            this.directives = new directives2.Directives({ version });
          opt = { resolveKnownTags: true, schema: "core" };
          break;
        case null:
          if (this.directives)
            delete this.directives;
          opt = null;
          break;
        default: {
          const sv = JSON.stringify(version);
          throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
        }
      }
      if (options.schema instanceof Object)
        this.schema = options.schema;
      else if (opt)
        this.schema = new Schema2.Schema(Object.assign(opt, options));
      else
        throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
    }
    // json & jsonArg are only used from toJSON()
    toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc: this,
        keep: !json,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS2.toJS(this.contents, jsonArg ?? "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver2.applyReviver(reviver, { "": res }, "", res) : res;
    }
    /**
     * A JSON representation of the document `contents`.
     *
     * @param jsonArg Used by `JSON.stringify` to indicate the array index or
     *   property name.
     */
    toJSON(jsonArg, onAnchor) {
      return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
    }
    /** A YAML representation of the document. */
    toString(options = {}) {
      if (this.errors.length > 0)
        throw new Error("Document with errors cannot be stringified");
      if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
        const s = JSON.stringify(options.indent);
        throw new Error(`"indent" option must be a positive integer, not ${s}`);
      }
      return stringifyDocument2.stringifyDocument(this, options);
    }
  };
  function assertCollection(contents) {
    if (identity2.isCollection(contents))
      return true;
    throw new Error("Expected a YAML collection as document contents");
  }
  Document.Document = Document$1;
  return Document;
}
var errors = {};
var hasRequiredErrors;
function requireErrors() {
  if (hasRequiredErrors) return errors;
  hasRequiredErrors = 1;
  class YAMLError extends Error {
    constructor(name, pos, code, message) {
      super();
      this.name = name;
      this.code = code;
      this.message = message;
      this.pos = pos;
    }
  }
  class YAMLParseError extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLParseError", pos, code, message);
    }
  }
  class YAMLWarning extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLWarning", pos, code, message);
    }
  }
  const prettifyError = (src, lc) => (error) => {
    if (error.pos[0] === -1)
      return;
    error.linePos = error.pos.map((pos) => lc.linePos(pos));
    const { line, col } = error.linePos[0];
    error.message += ` at line ${line}, column ${col}`;
    let ci = col - 1;
    let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
    if (ci >= 60 && lineStr.length > 80) {
      const trimStart = Math.min(ci - 39, lineStr.length - 79);
      lineStr = "…" + lineStr.substring(trimStart);
      ci -= trimStart - 1;
    }
    if (lineStr.length > 80)
      lineStr = lineStr.substring(0, 79) + "…";
    if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
      let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
      if (prev.length > 80)
        prev = prev.substring(0, 79) + "…\n";
      lineStr = prev + lineStr;
    }
    if (/[^ ]/.test(lineStr)) {
      let count = 1;
      const end = error.linePos[1];
      if (end?.line === line && end.col > col) {
        count = Math.max(1, Math.min(end.col - col, 80 - ci));
      }
      const pointer2 = " ".repeat(ci) + "^".repeat(count);
      error.message += `:

${lineStr}
${pointer2}
`;
    }
  };
  errors.YAMLError = YAMLError;
  errors.YAMLParseError = YAMLParseError;
  errors.YAMLWarning = YAMLWarning;
  errors.prettifyError = prettifyError;
  return errors;
}
var composeDoc = {};
var composeNode = {};
var composeCollection = {};
var resolveBlockMap = {};
var resolveProps = {};
var hasRequiredResolveProps;
function requireResolveProps() {
  if (hasRequiredResolveProps) return resolveProps;
  hasRequiredResolveProps = 1;
  function resolveProps$1(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
    let spaceBefore = false;
    let atNewline = startOnNewline;
    let hasSpace = startOnNewline;
    let comment = "";
    let commentSep = "";
    let hasNewline = false;
    let reqSpace = false;
    let tab = null;
    let anchor = null;
    let tag = null;
    let newlineAfterProp = null;
    let comma = null;
    let found = null;
    let start = null;
    for (const token of tokens) {
      if (reqSpace) {
        if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
          onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
        reqSpace = false;
      }
      if (tab) {
        if (atNewline && token.type !== "comment" && token.type !== "newline") {
          onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
        }
        tab = null;
      }
      switch (token.type) {
        case "space":
          if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
            tab = token;
          }
          hasSpace = true;
          break;
        case "comment": {
          if (!hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = token.source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += commentSep + cb;
          commentSep = "";
          atNewline = false;
          break;
        }
        case "newline":
          if (atNewline) {
            if (comment)
              comment += token.source;
            else if (!found || indicator !== "seq-item-ind")
              spaceBefore = true;
          } else
            commentSep += token.source;
          atNewline = true;
          hasNewline = true;
          if (anchor || tag)
            newlineAfterProp = token;
          hasSpace = true;
          break;
        case "anchor":
          if (anchor)
            onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
          if (token.source.endsWith(":"))
            onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
          anchor = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        case "tag": {
          if (tag)
            onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
          tag = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        }
        case indicator:
          if (anchor || tag)
            onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
          if (found)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
          found = token;
          atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
          hasSpace = false;
          break;
        case "comma":
          if (flow) {
            if (comma)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
            comma = token;
            atNewline = false;
            hasSpace = false;
            break;
          }
        // else fallthrough
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
          atNewline = false;
          hasSpace = false;
      }
    }
    const last = tokens[tokens.length - 1];
    const end = last ? last.offset + last.source.length : offset;
    if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
      onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
    }
    if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
      onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
    return {
      comma,
      found,
      spaceBefore,
      comment,
      hasNewline,
      anchor,
      tag,
      newlineAfterProp,
      end,
      start: start ?? end
    };
  }
  resolveProps.resolveProps = resolveProps$1;
  return resolveProps;
}
var utilContainsNewline = {};
var hasRequiredUtilContainsNewline;
function requireUtilContainsNewline() {
  if (hasRequiredUtilContainsNewline) return utilContainsNewline;
  hasRequiredUtilContainsNewline = 1;
  function containsNewline(key) {
    if (!key)
      return null;
    switch (key.type) {
      case "alias":
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        if (key.source.includes("\n"))
          return true;
        if (key.end) {
          for (const st of key.end)
            if (st.type === "newline")
              return true;
        }
        return false;
      case "flow-collection":
        for (const it of key.items) {
          for (const st of it.start)
            if (st.type === "newline")
              return true;
          if (it.sep) {
            for (const st of it.sep)
              if (st.type === "newline")
                return true;
          }
          if (containsNewline(it.key) || containsNewline(it.value))
            return true;
        }
        return false;
      default:
        return true;
    }
  }
  utilContainsNewline.containsNewline = containsNewline;
  return utilContainsNewline;
}
var utilFlowIndentCheck = {};
var hasRequiredUtilFlowIndentCheck;
function requireUtilFlowIndentCheck() {
  if (hasRequiredUtilFlowIndentCheck) return utilFlowIndentCheck;
  hasRequiredUtilFlowIndentCheck = 1;
  var utilContainsNewline2 = requireUtilContainsNewline();
  function flowIndentCheck(indent, fc, onError) {
    if (fc?.type === "flow-collection") {
      const end = fc.end[0];
      if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline2.containsNewline(fc)) {
        const msg = "Flow end indicator should be more indented than parent";
        onError(end, "BAD_INDENT", msg, true);
      }
    }
  }
  utilFlowIndentCheck.flowIndentCheck = flowIndentCheck;
  return utilFlowIndentCheck;
}
var utilMapIncludes = {};
var hasRequiredUtilMapIncludes;
function requireUtilMapIncludes() {
  if (hasRequiredUtilMapIncludes) return utilMapIncludes;
  hasRequiredUtilMapIncludes = 1;
  var identity2 = requireIdentity();
  function mapIncludes(ctx, items, search) {
    const { uniqueKeys } = ctx.options;
    if (uniqueKeys === false)
      return false;
    const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity2.isScalar(a) && identity2.isScalar(b) && a.value === b.value;
    return items.some((pair) => isEqual(pair.key, search));
  }
  utilMapIncludes.mapIncludes = mapIncludes;
  return utilMapIncludes;
}
var hasRequiredResolveBlockMap;
function requireResolveBlockMap() {
  if (hasRequiredResolveBlockMap) return resolveBlockMap;
  hasRequiredResolveBlockMap = 1;
  var Pair2 = requirePair();
  var YAMLMap2 = requireYAMLMap();
  var resolveProps2 = requireResolveProps();
  var utilContainsNewline2 = requireUtilContainsNewline();
  var utilFlowIndentCheck2 = requireUtilFlowIndentCheck();
  var utilMapIncludes2 = requireUtilMapIncludes();
  const startColMsg = "All mapping items must start at the same column";
  function resolveBlockMap$1({ composeNode: composeNode2, composeEmptyNode }, ctx, bm, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLMap2.YAMLMap;
    const map2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    let offset = bm.offset;
    let commentEnd = null;
    for (const collItem of bm.items) {
      const { start, key, sep, value: value2 } = collItem;
      const keyProps = resolveProps2.resolveProps(start, {
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: bm.indent,
        startOnNewline: true
      });
      const implicitKey = !keyProps.found;
      if (implicitKey) {
        if (key) {
          if (key.type === "block-seq")
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
          else if ("indent" in key && key.indent !== bm.indent)
            onError(offset, "BAD_INDENT", startColMsg);
        }
        if (!keyProps.anchor && !keyProps.tag && !sep) {
          commentEnd = keyProps.end;
          if (keyProps.comment) {
            if (map2.comment)
              map2.comment += "\n" + keyProps.comment;
            else
              map2.comment = keyProps.comment;
          }
          continue;
        }
        if (keyProps.newlineAfterProp || utilContainsNewline2.containsNewline(key)) {
          onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
        }
      } else if (keyProps.found?.indent !== bm.indent) {
        onError(offset, "BAD_INDENT", startColMsg);
      }
      ctx.atKey = true;
      const keyStart = keyProps.end;
      const keyNode = key ? composeNode2(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
      if (ctx.schema.compat)
        utilFlowIndentCheck2.flowIndentCheck(bm.indent, key, onError);
      ctx.atKey = false;
      if (utilMapIncludes2.mapIncludes(ctx, map2.items, keyNode))
        onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
      const valueProps = resolveProps2.resolveProps(sep ?? [], {
        indicator: "map-value-ind",
        next: value2,
        offset: keyNode.range[2],
        onError,
        parentIndent: bm.indent,
        startOnNewline: !key || key.type === "block-scalar"
      });
      offset = valueProps.end;
      if (valueProps.found) {
        if (implicitKey) {
          if (value2?.type === "block-map" && !valueProps.hasNewline)
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
          if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
            onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
        }
        const valueNode = value2 ? composeNode2(ctx, value2, valueProps, onError) : composeEmptyNode(ctx, offset, sep, null, valueProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck2.flowIndentCheck(bm.indent, value2, onError);
        offset = valueNode.range[2];
        const pair = new Pair2.Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      } else {
        if (implicitKey)
          onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
        if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair2.Pair(keyNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      }
    }
    if (commentEnd && commentEnd < offset)
      onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
    map2.range = [bm.offset, offset, commentEnd ?? offset];
    return map2;
  }
  resolveBlockMap.resolveBlockMap = resolveBlockMap$1;
  return resolveBlockMap;
}
var resolveBlockSeq = {};
var hasRequiredResolveBlockSeq;
function requireResolveBlockSeq() {
  if (hasRequiredResolveBlockSeq) return resolveBlockSeq;
  hasRequiredResolveBlockSeq = 1;
  var YAMLSeq2 = requireYAMLSeq();
  var resolveProps2 = requireResolveProps();
  var utilFlowIndentCheck2 = requireUtilFlowIndentCheck();
  function resolveBlockSeq$1({ composeNode: composeNode2, composeEmptyNode }, ctx, bs, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLSeq2.YAMLSeq;
    const seq2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = bs.offset;
    let commentEnd = null;
    for (const { start, value: value2 } of bs.items) {
      const props = resolveProps2.resolveProps(start, {
        indicator: "seq-item-ind",
        next: value2,
        offset,
        onError,
        parentIndent: bs.indent,
        startOnNewline: true
      });
      if (!props.found) {
        if (props.anchor || props.tag || value2) {
          if (value2?.type === "block-seq")
            onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
          else
            onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
        } else {
          commentEnd = props.end;
          if (props.comment)
            seq2.comment = props.comment;
          continue;
        }
      }
      const node = value2 ? composeNode2(ctx, value2, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
      if (ctx.schema.compat)
        utilFlowIndentCheck2.flowIndentCheck(bs.indent, value2, onError);
      offset = node.range[2];
      seq2.items.push(node);
    }
    seq2.range = [bs.offset, offset, commentEnd ?? offset];
    return seq2;
  }
  resolveBlockSeq.resolveBlockSeq = resolveBlockSeq$1;
  return resolveBlockSeq;
}
var resolveFlowCollection = {};
var resolveEnd = {};
var hasRequiredResolveEnd;
function requireResolveEnd() {
  if (hasRequiredResolveEnd) return resolveEnd;
  hasRequiredResolveEnd = 1;
  function resolveEnd$1(end, offset, reqSpace, onError) {
    let comment = "";
    if (end) {
      let hasSpace = false;
      let sep = "";
      for (const token of end) {
        const { source, type } = token;
        switch (type) {
          case "space":
            hasSpace = true;
            break;
          case "comment": {
            if (reqSpace && !hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += sep + cb;
            sep = "";
            break;
          }
          case "newline":
            if (comment)
              sep += source;
            hasSpace = true;
            break;
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
        }
        offset += source.length;
      }
    }
    return { comment, offset };
  }
  resolveEnd.resolveEnd = resolveEnd$1;
  return resolveEnd;
}
var hasRequiredResolveFlowCollection;
function requireResolveFlowCollection() {
  if (hasRequiredResolveFlowCollection) return resolveFlowCollection;
  hasRequiredResolveFlowCollection = 1;
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var YAMLMap2 = requireYAMLMap();
  var YAMLSeq2 = requireYAMLSeq();
  var resolveEnd2 = requireResolveEnd();
  var resolveProps2 = requireResolveProps();
  var utilContainsNewline2 = requireUtilContainsNewline();
  var utilMapIncludes2 = requireUtilMapIncludes();
  const blockMsg = "Block collections are not allowed within flow collections";
  const isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
  function resolveFlowCollection$1({ composeNode: composeNode2, composeEmptyNode }, ctx, fc, onError, tag) {
    const isMap = fc.start.source === "{";
    const fcName = isMap ? "flow map" : "flow sequence";
    const NodeClass = tag?.nodeClass ?? (isMap ? YAMLMap2.YAMLMap : YAMLSeq2.YAMLSeq);
    const coll = new NodeClass(ctx.schema);
    coll.flow = true;
    const atRoot = ctx.atRoot;
    if (atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = fc.offset + fc.start.source.length;
    for (let i = 0; i < fc.items.length; ++i) {
      const collItem = fc.items[i];
      const { start, key, sep, value: value2 } = collItem;
      const props = resolveProps2.resolveProps(start, {
        flow: fcName,
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (!props.found) {
        if (!props.anchor && !props.tag && !sep && !value2) {
          if (i === 0 && props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
          else if (i < fc.items.length - 1)
            onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
          if (props.comment) {
            if (coll.comment)
              coll.comment += "\n" + props.comment;
            else
              coll.comment = props.comment;
          }
          offset = props.end;
          continue;
        }
        if (!isMap && ctx.options.strict && utilContainsNewline2.containsNewline(key))
          onError(
            key,
            // checked by containsNewline()
            "MULTILINE_IMPLICIT_KEY",
            "Implicit keys of flow sequence pairs need to be on a single line"
          );
      }
      if (i === 0) {
        if (props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
      } else {
        if (!props.comma)
          onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
        if (props.comment) {
          let prevItemComment = "";
          loop: for (const st of start) {
            switch (st.type) {
              case "comma":
              case "space":
                break;
              case "comment":
                prevItemComment = st.source.substring(1);
                break loop;
              default:
                break loop;
            }
          }
          if (prevItemComment) {
            let prev = coll.items[coll.items.length - 1];
            if (identity2.isPair(prev))
              prev = prev.value ?? prev.key;
            if (prev.comment)
              prev.comment += "\n" + prevItemComment;
            else
              prev.comment = prevItemComment;
            props.comment = props.comment.substring(prevItemComment.length + 1);
          }
        }
      }
      if (!isMap && !sep && !props.found) {
        const valueNode = value2 ? composeNode2(ctx, value2, props, onError) : composeEmptyNode(ctx, props.end, sep, null, props, onError);
        coll.items.push(valueNode);
        offset = valueNode.range[2];
        if (isBlock(value2))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else {
        ctx.atKey = true;
        const keyStart = props.end;
        const keyNode = key ? composeNode2(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
        if (isBlock(key))
          onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
        ctx.atKey = false;
        const valueProps = resolveProps2.resolveProps(sep ?? [], {
          flow: fcName,
          indicator: "map-value-ind",
          next: value2,
          offset: keyNode.range[2],
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (valueProps.found) {
          if (!isMap && !props.found && ctx.options.strict) {
            if (sep)
              for (const st of sep) {
                if (st === valueProps.found)
                  break;
                if (st.type === "newline") {
                  onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                  break;
                }
              }
            if (props.start < valueProps.found.offset - 1024)
              onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
          }
        } else if (value2) {
          if ("source" in value2 && value2.source?.[0] === ":")
            onError(value2, "MISSING_CHAR", `Missing space after : in ${fcName}`);
          else
            onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
        }
        const valueNode = value2 ? composeNode2(ctx, value2, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep, null, valueProps, onError) : null;
        if (valueNode) {
          if (isBlock(value2))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair2.Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        if (isMap) {
          const map2 = coll;
          if (utilMapIncludes2.mapIncludes(ctx, map2.items, keyNode))
            onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
          map2.items.push(pair);
        } else {
          const map2 = new YAMLMap2.YAMLMap(ctx.schema);
          map2.flow = true;
          map2.items.push(pair);
          const endRange = (valueNode ?? keyNode).range;
          map2.range = [keyNode.range[0], endRange[1], endRange[2]];
          coll.items.push(map2);
        }
        offset = valueNode ? valueNode.range[2] : valueProps.end;
      }
    }
    const expectedEnd = isMap ? "}" : "]";
    const [ce, ...ee] = fc.end;
    let cePos = offset;
    if (ce?.source === expectedEnd)
      cePos = ce.offset + ce.source.length;
    else {
      const name = fcName[0].toUpperCase() + fcName.substring(1);
      const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
      onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
      if (ce && ce.source.length !== 1)
        ee.unshift(ce);
    }
    if (ee.length > 0) {
      const end = resolveEnd2.resolveEnd(ee, cePos, ctx.options.strict, onError);
      if (end.comment) {
        if (coll.comment)
          coll.comment += "\n" + end.comment;
        else
          coll.comment = end.comment;
      }
      coll.range = [fc.offset, cePos, end.offset];
    } else {
      coll.range = [fc.offset, cePos, cePos];
    }
    return coll;
  }
  resolveFlowCollection.resolveFlowCollection = resolveFlowCollection$1;
  return resolveFlowCollection;
}
var hasRequiredComposeCollection;
function requireComposeCollection() {
  if (hasRequiredComposeCollection) return composeCollection;
  hasRequiredComposeCollection = 1;
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  var YAMLMap2 = requireYAMLMap();
  var YAMLSeq2 = requireYAMLSeq();
  var resolveBlockMap2 = requireResolveBlockMap();
  var resolveBlockSeq2 = requireResolveBlockSeq();
  var resolveFlowCollection2 = requireResolveFlowCollection();
  function resolveCollection(CN, ctx, token, onError, tagName, tag) {
    const coll = token.type === "block-map" ? resolveBlockMap2.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq2.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection2.resolveFlowCollection(CN, ctx, token, onError, tag);
    const Coll = coll.constructor;
    if (tagName === "!" || tagName === Coll.tagName) {
      coll.tag = Coll.tagName;
      return coll;
    }
    if (tagName)
      coll.tag = tagName;
    return coll;
  }
  function composeCollection$1(CN, ctx, token, props, onError) {
    const tagToken = props.tag;
    const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
    if (token.type === "block-seq") {
      const { anchor, newlineAfterProp: nl } = props;
      const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
      if (lastProp && (!nl || nl.offset < lastProp.offset)) {
        const message = "Missing newline after block sequence props";
        onError(lastProp, "MISSING_CHAR", message);
      }
    }
    const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
    if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap2.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq2.YAMLSeq.tagName && expType === "seq") {
      return resolveCollection(CN, ctx, token, onError, tagName);
    }
    let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
    if (!tag) {
      const kt = ctx.schema.knownTags[tagName];
      if (kt?.collection === expType) {
        ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
        tag = kt;
      } else {
        if (kt) {
          onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
        } else {
          onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
        }
        return resolveCollection(CN, ctx, token, onError, tagName);
      }
    }
    const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
    const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
    const node = identity2.isNode(res) ? res : new Scalar2.Scalar(res);
    node.range = coll.range;
    node.tag = tagName;
    if (tag?.format)
      node.format = tag.format;
    return node;
  }
  composeCollection.composeCollection = composeCollection$1;
  return composeCollection;
}
var composeScalar = {};
var resolveBlockScalar = {};
var hasRequiredResolveBlockScalar;
function requireResolveBlockScalar() {
  if (hasRequiredResolveBlockScalar) return resolveBlockScalar;
  hasRequiredResolveBlockScalar = 1;
  var Scalar2 = requireScalar();
  function resolveBlockScalar$1(ctx, scalar, onError) {
    const start = scalar.offset;
    const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
    if (!header)
      return { value: "", type: null, comment: "", range: [start, start, start] };
    const type = header.mode === ">" ? Scalar2.Scalar.BLOCK_FOLDED : Scalar2.Scalar.BLOCK_LITERAL;
    const lines2 = scalar.source ? splitLines(scalar.source) : [];
    let chompStart = lines2.length;
    for (let i = lines2.length - 1; i >= 0; --i) {
      const content = lines2[i][1];
      if (content === "" || content === "\r")
        chompStart = i;
      else
        break;
    }
    if (chompStart === 0) {
      const value3 = header.chomp === "+" && lines2.length > 0 ? "\n".repeat(Math.max(1, lines2.length - 1)) : "";
      let end2 = start + header.length;
      if (scalar.source)
        end2 += scalar.source.length;
      return { value: value3, type, comment: header.comment, range: [start, end2, end2] };
    }
    let trimIndent = scalar.indent + header.indent;
    let offset = scalar.offset + header.length;
    let contentStart = 0;
    for (let i = 0; i < chompStart; ++i) {
      const [indent, content] = lines2[i];
      if (content === "" || content === "\r") {
        if (header.indent === 0 && indent.length > trimIndent)
          trimIndent = indent.length;
      } else {
        if (indent.length < trimIndent) {
          const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
          onError(offset + indent.length, "MISSING_CHAR", message);
        }
        if (header.indent === 0)
          trimIndent = indent.length;
        contentStart = i;
        if (trimIndent === 0 && !ctx.atRoot) {
          const message = "Block scalar values in collections must be indented";
          onError(offset, "BAD_INDENT", message);
        }
        break;
      }
      offset += indent.length + content.length + 1;
    }
    for (let i = lines2.length - 1; i >= chompStart; --i) {
      if (lines2[i][0].length > trimIndent)
        chompStart = i + 1;
    }
    let value2 = "";
    let sep = "";
    let prevMoreIndented = false;
    for (let i = 0; i < contentStart; ++i)
      value2 += lines2[i][0].slice(trimIndent) + "\n";
    for (let i = contentStart; i < chompStart; ++i) {
      let [indent, content] = lines2[i];
      offset += indent.length + content.length + 1;
      const crlf = content[content.length - 1] === "\r";
      if (crlf)
        content = content.slice(0, -1);
      if (content && indent.length < trimIndent) {
        const src = header.indent ? "explicit indentation indicator" : "first line";
        const message = `Block scalar lines must not be less indented than their ${src}`;
        onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
        indent = "";
      }
      if (type === Scalar2.Scalar.BLOCK_LITERAL) {
        value2 += sep + indent.slice(trimIndent) + content;
        sep = "\n";
      } else if (indent.length > trimIndent || content[0] === "	") {
        if (sep === " ")
          sep = "\n";
        else if (!prevMoreIndented && sep === "\n")
          sep = "\n\n";
        value2 += sep + indent.slice(trimIndent) + content;
        sep = "\n";
        prevMoreIndented = true;
      } else if (content === "") {
        if (sep === "\n")
          value2 += "\n";
        else
          sep = "\n";
      } else {
        value2 += sep + content;
        sep = " ";
        prevMoreIndented = false;
      }
    }
    switch (header.chomp) {
      case "-":
        break;
      case "+":
        for (let i = chompStart; i < lines2.length; ++i)
          value2 += "\n" + lines2[i][0].slice(trimIndent);
        if (value2[value2.length - 1] !== "\n")
          value2 += "\n";
        break;
      default:
        value2 += "\n";
    }
    const end = start + header.length + scalar.source.length;
    return { value: value2, type, comment: header.comment, range: [start, end, end] };
  }
  function parseBlockScalarHeader({ offset, props }, strict, onError) {
    if (props[0].type !== "block-scalar-header") {
      onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
      return null;
    }
    const { source } = props[0];
    const mode = source[0];
    let indent = 0;
    let chomp = "";
    let error = -1;
    for (let i = 1; i < source.length; ++i) {
      const ch = source[i];
      if (!chomp && (ch === "-" || ch === "+"))
        chomp = ch;
      else {
        const n = Number(ch);
        if (!indent && n)
          indent = n;
        else if (error === -1)
          error = offset + i;
      }
    }
    if (error !== -1)
      onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
    let hasSpace = false;
    let comment = "";
    let length = source.length;
    for (let i = 1; i < props.length; ++i) {
      const token = props[i];
      switch (token.type) {
        case "space":
          hasSpace = true;
        // fallthrough
        case "newline":
          length += token.source.length;
          break;
        case "comment":
          if (strict && !hasSpace) {
            const message = "Comments must be separated from other tokens by white space characters";
            onError(token, "MISSING_CHAR", message);
          }
          length += token.source.length;
          comment = token.source.substring(1);
          break;
        case "error":
          onError(token, "UNEXPECTED_TOKEN", token.message);
          length += token.source.length;
          break;
        /* istanbul ignore next should not happen */
        default: {
          const message = `Unexpected token in block scalar header: ${token.type}`;
          onError(token, "UNEXPECTED_TOKEN", message);
          const ts = token.source;
          if (ts && typeof ts === "string")
            length += ts.length;
        }
      }
    }
    return { mode, indent, chomp, comment, length };
  }
  function splitLines(source) {
    const split = source.split(/\n( *)/);
    const first = split[0];
    const m = first.match(/^( *)/);
    const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
    const lines2 = [line0];
    for (let i = 1; i < split.length; i += 2)
      lines2.push([split[i], split[i + 1]]);
    return lines2;
  }
  resolveBlockScalar.resolveBlockScalar = resolveBlockScalar$1;
  return resolveBlockScalar;
}
var resolveFlowScalar = {};
var hasRequiredResolveFlowScalar;
function requireResolveFlowScalar() {
  if (hasRequiredResolveFlowScalar) return resolveFlowScalar;
  hasRequiredResolveFlowScalar = 1;
  var Scalar2 = requireScalar();
  var resolveEnd2 = requireResolveEnd();
  function resolveFlowScalar$1(scalar, strict, onError) {
    const { offset, type, source, end } = scalar;
    let _type;
    let value2;
    const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
    switch (type) {
      case "scalar":
        _type = Scalar2.Scalar.PLAIN;
        value2 = plainValue(source, _onError);
        break;
      case "single-quoted-scalar":
        _type = Scalar2.Scalar.QUOTE_SINGLE;
        value2 = singleQuotedValue(source, _onError);
        break;
      case "double-quoted-scalar":
        _type = Scalar2.Scalar.QUOTE_DOUBLE;
        value2 = doubleQuotedValue(source, _onError);
        break;
      /* istanbul ignore next should not happen */
      default:
        onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
        return {
          value: "",
          type: null,
          comment: "",
          range: [offset, offset + source.length, offset + source.length]
        };
    }
    const valueEnd = offset + source.length;
    const re = resolveEnd2.resolveEnd(end, valueEnd, strict, onError);
    return {
      value: value2,
      type: _type,
      comment: re.comment,
      range: [offset, valueEnd, re.offset]
    };
  }
  function plainValue(source, onError) {
    let badChar = "";
    switch (source[0]) {
      /* istanbul ignore next should not happen */
      case "	":
        badChar = "a tab character";
        break;
      case ",":
        badChar = "flow indicator character ,";
        break;
      case "%":
        badChar = "directive indicator character %";
        break;
      case "|":
      case ">": {
        badChar = `block scalar indicator ${source[0]}`;
        break;
      }
      case "@":
      case "`": {
        badChar = `reserved character ${source[0]}`;
        break;
      }
    }
    if (badChar)
      onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
    return unfoldLines(source);
  }
  function singleQuotedValue(source, onError) {
    if (source[source.length - 1] !== "'" || source.length === 1)
      onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
    return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
  }
  function unfoldLines(source) {
    const line = /(.*?)\r?\n/sy;
    let match = line.exec(source);
    if (!match)
      return source;
    let trimEnd, trimBoth;
    try {
      trimEnd = new RegExp("(?<![ 	])[ 	]+$");
      trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
    } catch {
      trimEnd = /[ \t]+$/;
      trimBoth = /^[ \t]+|[ \t]+$/g;
    }
    let res = match[1].replace(trimEnd, "");
    let sep = " ";
    let pos = line.lastIndex;
    while (match = line.exec(source)) {
      const lm = match[1].replace(trimBoth, "");
      if (lm === "") {
        if (sep === "\n")
          res += sep;
        else
          sep = "\n";
      } else {
        res += sep + lm;
        sep = " ";
      }
      pos = line.lastIndex;
    }
    const last = /[ \t]*(.*)/sy;
    last.lastIndex = pos;
    match = last.exec(source);
    return res + sep + (match?.[1] ?? "");
  }
  function doubleQuotedValue(source, onError) {
    let res = "";
    for (let i = 1; i < source.length - 1; ++i) {
      const ch = source[i];
      if (ch === "\r" && source[i + 1] === "\n")
        continue;
      if (ch === "\n") {
        const { fold, offset } = foldNewline(source, i);
        res += fold;
        i = offset;
      } else if (ch === "\\") {
        let next = source[++i];
        const cc = escapeCodes[next];
        if (cc)
          res += cc;
        else if (next === "\n") {
          next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "\r" && source[i + 1] === "\n") {
          next = source[++i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "x" || next === "u" || next === "U") {
          const length = next === "x" ? 2 : next === "u" ? 4 : 8;
          res += parseCharCode(source, i + 1, length, onError);
          i += length;
        } else {
          const raw = source.substr(i - 1, 2);
          onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
          res += raw;
        }
      } else if (ch === " " || ch === "	") {
        const wsStart = i;
        let next = source[i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
        if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
          res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
      } else {
        res += ch;
      }
    }
    if (source[source.length - 1] !== '"' || source.length === 1)
      onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
    return res;
  }
  function foldNewline(source, offset) {
    let fold = "";
    let ch = source[offset + 1];
    while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[offset + 2] !== "\n")
        break;
      if (ch === "\n")
        fold += "\n";
      offset += 1;
      ch = source[offset + 1];
    }
    if (!fold)
      fold = " ";
    return { fold, offset };
  }
  const escapeCodes = {
    "0": "\0",
    // null character
    a: "\x07",
    // bell character
    b: "\b",
    // backspace
    e: "\x1B",
    // escape character
    f: "\f",
    // form feed
    n: "\n",
    // line feed
    r: "\r",
    // carriage return
    t: "	",
    // horizontal tab
    v: "\v",
    // vertical tab
    N: "",
    // Unicode next line
    _: " ",
    // Unicode non-breaking space
    L: "\u2028",
    // Unicode line separator
    P: "\u2029",
    // Unicode paragraph separator
    " ": " ",
    '"': '"',
    "/": "/",
    "\\": "\\",
    "	": "	"
  };
  function parseCharCode(source, offset, length, onError) {
    const cc = source.substr(offset, length);
    const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
    const code = ok ? parseInt(cc, 16) : NaN;
    try {
      return String.fromCodePoint(code);
    } catch {
      const raw = source.substr(offset - 2, length + 2);
      onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
      return raw;
    }
  }
  resolveFlowScalar.resolveFlowScalar = resolveFlowScalar$1;
  return resolveFlowScalar;
}
var hasRequiredComposeScalar;
function requireComposeScalar() {
  if (hasRequiredComposeScalar) return composeScalar;
  hasRequiredComposeScalar = 1;
  var identity2 = requireIdentity();
  var Scalar2 = requireScalar();
  var resolveBlockScalar2 = requireResolveBlockScalar();
  var resolveFlowScalar2 = requireResolveFlowScalar();
  function composeScalar$1(ctx, token, tagToken, onError) {
    const { value: value2, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar2.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar2.resolveFlowScalar(token, ctx.options.strict, onError);
    const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
    let tag;
    if (ctx.options.stringKeys && ctx.atKey) {
      tag = ctx.schema[identity2.SCALAR];
    } else if (tagName)
      tag = findScalarTagByName(ctx.schema, value2, tagName, tagToken, onError);
    else if (token.type === "scalar")
      tag = findScalarTagByTest(ctx, value2, token, onError);
    else
      tag = ctx.schema[identity2.SCALAR];
    let scalar;
    try {
      const res = tag.resolve(value2, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
      scalar = identity2.isScalar(res) ? res : new Scalar2.Scalar(res);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
      scalar = new Scalar2.Scalar(value2);
    }
    scalar.range = range;
    scalar.source = value2;
    if (type)
      scalar.type = type;
    if (tagName)
      scalar.tag = tagName;
    if (tag.format)
      scalar.format = tag.format;
    if (comment)
      scalar.comment = comment;
    return scalar;
  }
  function findScalarTagByName(schema2, value2, tagName, tagToken, onError) {
    if (tagName === "!")
      return schema2[identity2.SCALAR];
    const matchWithTest = [];
    for (const tag of schema2.tags) {
      if (!tag.collection && tag.tag === tagName) {
        if (tag.default && tag.test)
          matchWithTest.push(tag);
        else
          return tag;
      }
    }
    for (const tag of matchWithTest)
      if (tag.test?.test(value2))
        return tag;
    const kt = schema2.knownTags[tagName];
    if (kt && !kt.collection) {
      schema2.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
      return kt;
    }
    onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
    return schema2[identity2.SCALAR];
  }
  function findScalarTagByTest({ atKey, directives: directives2, schema: schema2 }, value2, token, onError) {
    const tag = schema2.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value2)) || schema2[identity2.SCALAR];
    if (schema2.compat) {
      const compat = schema2.compat.find((tag2) => tag2.default && tag2.test?.test(value2)) ?? schema2[identity2.SCALAR];
      if (tag.tag !== compat.tag) {
        const ts = directives2.tagString(tag.tag);
        const cs = directives2.tagString(compat.tag);
        const msg = `Value may be parsed as either ${ts} or ${cs}`;
        onError(token, "TAG_RESOLVE_FAILED", msg, true);
      }
    }
    return tag;
  }
  composeScalar.composeScalar = composeScalar$1;
  return composeScalar;
}
var utilEmptyScalarPosition = {};
var hasRequiredUtilEmptyScalarPosition;
function requireUtilEmptyScalarPosition() {
  if (hasRequiredUtilEmptyScalarPosition) return utilEmptyScalarPosition;
  hasRequiredUtilEmptyScalarPosition = 1;
  function emptyScalarPosition(offset, before, pos) {
    if (before) {
      pos ?? (pos = before.length);
      for (let i = pos - 1; i >= 0; --i) {
        let st = before[i];
        switch (st.type) {
          case "space":
          case "comment":
          case "newline":
            offset -= st.source.length;
            continue;
        }
        st = before[++i];
        while (st?.type === "space") {
          offset += st.source.length;
          st = before[++i];
        }
        break;
      }
    }
    return offset;
  }
  utilEmptyScalarPosition.emptyScalarPosition = emptyScalarPosition;
  return utilEmptyScalarPosition;
}
var hasRequiredComposeNode;
function requireComposeNode() {
  if (hasRequiredComposeNode) return composeNode;
  hasRequiredComposeNode = 1;
  var Alias2 = requireAlias();
  var identity2 = requireIdentity();
  var composeCollection2 = requireComposeCollection();
  var composeScalar2 = requireComposeScalar();
  var resolveEnd2 = requireResolveEnd();
  var utilEmptyScalarPosition2 = requireUtilEmptyScalarPosition();
  const CN = { composeNode: composeNode$1, composeEmptyNode };
  function composeNode$1(ctx, token, props, onError) {
    const atKey = ctx.atKey;
    const { spaceBefore, comment, anchor, tag } = props;
    let node;
    let isSrcToken = true;
    switch (token.type) {
      case "alias":
        node = composeAlias(ctx, token, onError);
        if (anchor || tag)
          onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
        break;
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "block-scalar":
        node = composeScalar2.composeScalar(ctx, token, tag, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
        break;
      case "block-map":
      case "block-seq":
      case "flow-collection":
        try {
          node = composeCollection2.composeCollection(CN, ctx, token, props, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          onError(token, "RESOURCE_EXHAUSTION", message);
        }
        break;
      default: {
        const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
        onError(token, "UNEXPECTED_TOKEN", message);
        isSrcToken = false;
      }
    }
    node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
    if (anchor && node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    if (atKey && ctx.options.stringKeys && (!identity2.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
      const msg = "With stringKeys, all keys must be strings";
      onError(tag ?? token, "NON_STRING_KEY", msg);
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      if (token.type === "scalar" && token.source === "")
        node.comment = comment;
      else
        node.commentBefore = comment;
    }
    if (ctx.options.keepSourceTokens && isSrcToken)
      node.srcToken = token;
    return node;
  }
  function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
    const token = {
      type: "scalar",
      offset: utilEmptyScalarPosition2.emptyScalarPosition(offset, before, pos),
      indent: -1,
      source: ""
    };
    const node = composeScalar2.composeScalar(ctx, token, tag, onError);
    if (anchor) {
      node.anchor = anchor.source.substring(1);
      if (node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      node.comment = comment;
      node.range[2] = end;
    }
    return node;
  }
  function composeAlias({ options }, { offset, source, end }, onError) {
    const alias = new Alias2.Alias(source.substring(1));
    if (alias.source === "")
      onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
    if (alias.source.endsWith(":"))
      onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
    const valueEnd = offset + source.length;
    const re = resolveEnd2.resolveEnd(end, valueEnd, options.strict, onError);
    alias.range = [offset, valueEnd, re.offset];
    if (re.comment)
      alias.comment = re.comment;
    return alias;
  }
  composeNode.composeEmptyNode = composeEmptyNode;
  composeNode.composeNode = composeNode$1;
  return composeNode;
}
var hasRequiredComposeDoc;
function requireComposeDoc() {
  if (hasRequiredComposeDoc) return composeDoc;
  hasRequiredComposeDoc = 1;
  var Document2 = requireDocument();
  var composeNode2 = requireComposeNode();
  var resolveEnd2 = requireResolveEnd();
  var resolveProps2 = requireResolveProps();
  function composeDoc$1(options, directives2, { offset, start, value: value2, end }, onError) {
    const opts = Object.assign({ _directives: directives2 }, options);
    const doc = new Document2.Document(void 0, opts);
    const ctx = {
      atKey: false,
      atRoot: true,
      directives: doc.directives,
      options: doc.options,
      schema: doc.schema
    };
    const props = resolveProps2.resolveProps(start, {
      indicator: "doc-start",
      next: value2 ?? end?.[0],
      offset,
      onError,
      parentIndent: 0,
      startOnNewline: true
    });
    if (props.found) {
      doc.directives.docStart = true;
      if (value2 && (value2.type === "block-map" || value2.type === "block-seq") && !props.hasNewline)
        onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
    }
    doc.contents = value2 ? composeNode2.composeNode(ctx, value2, props, onError) : composeNode2.composeEmptyNode(ctx, props.end, start, null, props, onError);
    const contentEnd = doc.contents.range[2];
    const re = resolveEnd2.resolveEnd(end, contentEnd, false, onError);
    if (re.comment)
      doc.comment = re.comment;
    doc.range = [offset, contentEnd, re.offset];
    return doc;
  }
  composeDoc.composeDoc = composeDoc$1;
  return composeDoc;
}
var hasRequiredComposer;
function requireComposer() {
  if (hasRequiredComposer) return composer;
  hasRequiredComposer = 1;
  var node_process = require$$0;
  var directives2 = requireDirectives();
  var Document2 = requireDocument();
  var errors2 = requireErrors();
  var identity2 = requireIdentity();
  var composeDoc2 = requireComposeDoc();
  var resolveEnd2 = requireResolveEnd();
  function getErrorPos(src) {
    if (typeof src === "number")
      return [src, src + 1];
    if (Array.isArray(src))
      return src.length === 2 ? src : [src[0], src[1]];
    const { offset, source } = src;
    return [offset, offset + (typeof source === "string" ? source.length : 1)];
  }
  function parsePrelude(prelude) {
    let comment = "";
    let atComment = false;
    let afterEmptyLine = false;
    for (let i = 0; i < prelude.length; ++i) {
      const source = prelude[i];
      switch (source[0]) {
        case "#":
          comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
          atComment = true;
          afterEmptyLine = false;
          break;
        case "%":
          if (prelude[i + 1]?.[0] !== "#")
            i += 1;
          atComment = false;
          break;
        default:
          if (!atComment)
            afterEmptyLine = true;
          atComment = false;
      }
    }
    return { comment, afterEmptyLine };
  }
  class Composer {
    constructor(options = {}) {
      this.doc = null;
      this.atDirectives = false;
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
      this.onError = (source, code, message, warning) => {
        const pos = getErrorPos(source);
        if (warning)
          this.warnings.push(new errors2.YAMLWarning(pos, code, message));
        else
          this.errors.push(new errors2.YAMLParseError(pos, code, message));
      };
      this.directives = new directives2.Directives({ version: options.version || "1.2" });
      this.options = options;
    }
    decorate(doc, afterDoc) {
      const { comment, afterEmptyLine } = parsePrelude(this.prelude);
      if (comment) {
        const dc = doc.contents;
        if (afterDoc) {
          doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
        } else if (afterEmptyLine || doc.directives.docStart || !dc) {
          doc.commentBefore = comment;
        } else if (identity2.isCollection(dc) && !dc.flow && dc.items.length > 0) {
          let it = dc.items[0];
          if (identity2.isPair(it))
            it = it.key;
          const cb = it.commentBefore;
          it.commentBefore = cb ? `${comment}
${cb}` : comment;
        } else {
          const cb = dc.commentBefore;
          dc.commentBefore = cb ? `${comment}
${cb}` : comment;
        }
      }
      if (afterDoc) {
        for (let i = 0; i < this.errors.length; ++i)
          doc.errors.push(this.errors[i]);
        for (let i = 0; i < this.warnings.length; ++i)
          doc.warnings.push(this.warnings[i]);
      } else {
        doc.errors = this.errors;
        doc.warnings = this.warnings;
      }
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
    }
    /**
     * Current stream status information.
     *
     * Mostly useful at the end of input for an empty stream.
     */
    streamInfo() {
      return {
        comment: parsePrelude(this.prelude).comment,
        directives: this.directives,
        errors: this.errors,
        warnings: this.warnings
      };
    }
    /**
     * Compose tokens into documents.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *compose(tokens, forceDoc = false, endOffset = -1) {
      for (const token of tokens)
        yield* this.next(token);
      yield* this.end(forceDoc, endOffset);
    }
    /** Advance the composer by one CST token. */
    *next(token) {
      if (node_process.env.LOG_STREAM)
        console.dir(token, { depth: null });
      switch (token.type) {
        case "directive":
          this.directives.add(token.source, (offset, message, warning) => {
            const pos = getErrorPos(token);
            pos[0] += offset;
            this.onError(pos, "BAD_DIRECTIVE", message, warning);
          });
          this.prelude.push(token.source);
          this.atDirectives = true;
          break;
        case "document": {
          const doc = composeDoc2.composeDoc(this.options, this.directives, token, this.onError);
          if (this.atDirectives && !doc.directives.docStart)
            this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
          this.decorate(doc, false);
          if (this.doc)
            yield this.doc;
          this.doc = doc;
          this.atDirectives = false;
          break;
        }
        case "byte-order-mark":
        case "space":
          break;
        case "comment":
        case "newline":
          this.prelude.push(token.source);
          break;
        case "error": {
          const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
          const error = new errors2.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
          if (this.atDirectives || !this.doc)
            this.errors.push(error);
          else
            this.doc.errors.push(error);
          break;
        }
        case "doc-end": {
          if (!this.doc) {
            const msg = "Unexpected doc-end without preceding document";
            this.errors.push(new errors2.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
            break;
          }
          this.doc.directives.docEnd = true;
          const end = resolveEnd2.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
          this.decorate(this.doc, true);
          if (end.comment) {
            const dc = this.doc.comment;
            this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
          }
          this.doc.range[2] = end.offset;
          break;
        }
        default:
          this.errors.push(new errors2.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
      }
    }
    /**
     * Call at end of input to yield any remaining document.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *end(forceDoc = false, endOffset = -1) {
      if (this.doc) {
        this.decorate(this.doc, true);
        yield this.doc;
        this.doc = null;
      } else if (forceDoc) {
        const opts = Object.assign({ _directives: this.directives }, this.options);
        const doc = new Document2.Document(void 0, opts);
        if (this.atDirectives)
          this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
        doc.range = [0, endOffset, endOffset];
        this.decorate(doc, false);
        yield doc;
      }
    }
  }
  composer.Composer = Composer;
  return composer;
}
var cst = {};
var cstScalar = {};
var hasRequiredCstScalar;
function requireCstScalar() {
  if (hasRequiredCstScalar) return cstScalar;
  hasRequiredCstScalar = 1;
  var resolveBlockScalar2 = requireResolveBlockScalar();
  var resolveFlowScalar2 = requireResolveFlowScalar();
  var errors2 = requireErrors();
  var stringifyString2 = requireStringifyString();
  function resolveAsScalar(token, strict = true, onError) {
    if (token) {
      const _onError = (pos, code, message) => {
        const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
        if (onError)
          onError(offset, code, message);
        else
          throw new errors2.YAMLParseError([offset, offset + 1], code, message);
      };
      switch (token.type) {
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return resolveFlowScalar2.resolveFlowScalar(token, strict, _onError);
        case "block-scalar":
          return resolveBlockScalar2.resolveBlockScalar({ options: { strict } }, token, _onError);
      }
    }
    return null;
  }
  function createScalarToken(value2, context) {
    const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
    const source = stringifyString2.stringifyString({ type, value: value2 }, {
      implicitKey,
      indent: indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    const end = context.end ?? [
      { type: "newline", offset: -1, indent, source: "\n" }
    ];
    switch (source[0]) {
      case "|":
      case ">": {
        const he = source.indexOf("\n");
        const head = source.substring(0, he);
        const body = source.substring(he + 1) + "\n";
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, end))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        return { type: "block-scalar", offset, indent, props, source: body };
      }
      case '"':
        return { type: "double-quoted-scalar", offset, indent, source, end };
      case "'":
        return { type: "single-quoted-scalar", offset, indent, source, end };
      default:
        return { type: "scalar", offset, indent, source, end };
    }
  }
  function setScalarValue(token, value2, context = {}) {
    let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
    let indent = "indent" in token ? token.indent : null;
    if (afterKey && typeof indent === "number")
      indent += 2;
    if (!type)
      switch (token.type) {
        case "single-quoted-scalar":
          type = "QUOTE_SINGLE";
          break;
        case "double-quoted-scalar":
          type = "QUOTE_DOUBLE";
          break;
        case "block-scalar": {
          const header = token.props[0];
          if (header.type !== "block-scalar-header")
            throw new Error("Invalid block scalar header");
          type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
          break;
        }
        default:
          type = "PLAIN";
      }
    const source = stringifyString2.stringifyString({ type, value: value2 }, {
      implicitKey: implicitKey || indent === null,
      indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    switch (source[0]) {
      case "|":
      case ">":
        setBlockScalarValue(token, source);
        break;
      case '"':
        setFlowScalarValue(token, source, "double-quoted-scalar");
        break;
      case "'":
        setFlowScalarValue(token, source, "single-quoted-scalar");
        break;
      default:
        setFlowScalarValue(token, source, "scalar");
    }
  }
  function setBlockScalarValue(token, source) {
    const he = source.indexOf("\n");
    const head = source.substring(0, he);
    const body = source.substring(he + 1) + "\n";
    if (token.type === "block-scalar") {
      const header = token.props[0];
      if (header.type !== "block-scalar-header")
        throw new Error("Invalid block scalar header");
      header.source = head;
      token.source = body;
    } else {
      const { offset } = token;
      const indent = "indent" in token ? token.indent : -1;
      const props = [
        { type: "block-scalar-header", offset, indent, source: head }
      ];
      if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
        props.push({ type: "newline", offset: -1, indent, source: "\n" });
      for (const key of Object.keys(token))
        if (key !== "type" && key !== "offset")
          delete token[key];
      Object.assign(token, { type: "block-scalar", indent, props, source: body });
    }
  }
  function addEndtoBlockProps(props, end) {
    if (end)
      for (const st of end)
        switch (st.type) {
          case "space":
          case "comment":
            props.push(st);
            break;
          case "newline":
            props.push(st);
            return true;
        }
    return false;
  }
  function setFlowScalarValue(token, source, type) {
    switch (token.type) {
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        token.type = type;
        token.source = source;
        break;
      case "block-scalar": {
        const end = token.props.slice(1);
        let oa = source.length;
        if (token.props[0].type === "block-scalar-header")
          oa -= token.props[0].source.length;
        for (const tok of end)
          tok.offset += oa;
        delete token.props;
        Object.assign(token, { type, source, end });
        break;
      }
      case "block-map":
      case "block-seq": {
        const offset = token.offset + source.length;
        const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
        delete token.items;
        Object.assign(token, { type, source, end: [nl] });
        break;
      }
      default: {
        const indent = "indent" in token ? token.indent : -1;
        const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type, indent, source, end });
      }
    }
  }
  cstScalar.createScalarToken = createScalarToken;
  cstScalar.resolveAsScalar = resolveAsScalar;
  cstScalar.setScalarValue = setScalarValue;
  return cstScalar;
}
var cstStringify = {};
var hasRequiredCstStringify;
function requireCstStringify() {
  if (hasRequiredCstStringify) return cstStringify;
  hasRequiredCstStringify = 1;
  const stringify2 = (cst2) => "type" in cst2 ? stringifyToken(cst2) : stringifyItem(cst2);
  function stringifyToken(token) {
    switch (token.type) {
      case "block-scalar": {
        let res = "";
        for (const tok of token.props)
          res += stringifyToken(tok);
        return res + token.source;
      }
      case "block-map":
      case "block-seq": {
        let res = "";
        for (const item of token.items)
          res += stringifyItem(item);
        return res;
      }
      case "flow-collection": {
        let res = token.start.source;
        for (const item of token.items)
          res += stringifyItem(item);
        for (const st of token.end)
          res += st.source;
        return res;
      }
      case "document": {
        let res = stringifyItem(token);
        if (token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
      default: {
        let res = token.source;
        if ("end" in token && token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
    }
  }
  function stringifyItem({ start, key, sep, value: value2 }) {
    let res = "";
    for (const st of start)
      res += st.source;
    if (key)
      res += stringifyToken(key);
    if (sep)
      for (const st of sep)
        res += st.source;
    if (value2)
      res += stringifyToken(value2);
    return res;
  }
  cstStringify.stringify = stringify2;
  return cstStringify;
}
var cstVisit = {};
var hasRequiredCstVisit;
function requireCstVisit() {
  if (hasRequiredCstVisit) return cstVisit;
  hasRequiredCstVisit = 1;
  const BREAK = Symbol("break visit");
  const SKIP = Symbol("skip children");
  const REMOVE = Symbol("remove item");
  function visit2(cst2, visitor) {
    if ("type" in cst2 && cst2.type === "document")
      cst2 = { start: cst2.start, value: cst2.value };
    _visit(Object.freeze([]), cst2, visitor);
  }
  visit2.BREAK = BREAK;
  visit2.SKIP = SKIP;
  visit2.REMOVE = REMOVE;
  visit2.itemAtPath = (cst2, path2) => {
    let item = cst2;
    for (const [field, index] of path2) {
      const tok = item?.[field];
      if (tok && "items" in tok) {
        item = tok.items[index];
      } else
        return void 0;
    }
    return item;
  };
  visit2.parentCollection = (cst2, path2) => {
    const parent = visit2.itemAtPath(cst2, path2.slice(0, -1));
    const field = path2[path2.length - 1][0];
    const coll = parent?.[field];
    if (coll && "items" in coll)
      return coll;
    throw new Error("Parent collection not found");
  };
  function _visit(path2, item, visitor) {
    let ctrl = visitor(item, path2);
    if (typeof ctrl === "symbol")
      return ctrl;
    for (const field of ["key", "value"]) {
      const token = item[field];
      if (token && "items" in token) {
        for (let i = 0; i < token.items.length; ++i) {
          const ci = _visit(Object.freeze(path2.concat([[field, i]])), token.items[i], visitor);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            token.items.splice(i, 1);
            i -= 1;
          }
        }
        if (typeof ctrl === "function" && field === "key")
          ctrl = ctrl(item, path2);
      }
    }
    return typeof ctrl === "function" ? ctrl(item, path2) : ctrl;
  }
  cstVisit.visit = visit2;
  return cstVisit;
}
var hasRequiredCst;
function requireCst() {
  if (hasRequiredCst) return cst;
  hasRequiredCst = 1;
  var cstScalar2 = requireCstScalar();
  var cstStringify2 = requireCstStringify();
  var cstVisit2 = requireCstVisit();
  const BOM = "\uFEFF";
  const DOCUMENT = "";
  const FLOW_END = "";
  const SCALAR = "";
  const isCollection = (token) => !!token && "items" in token;
  const isScalar = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
  function prettyToken(token) {
    switch (token) {
      case BOM:
        return "<BOM>";
      case DOCUMENT:
        return "<DOC>";
      case FLOW_END:
        return "<FLOW_END>";
      case SCALAR:
        return "<SCALAR>";
      default:
        return JSON.stringify(token);
    }
  }
  function tokenType(source) {
    switch (source) {
      case BOM:
        return "byte-order-mark";
      case DOCUMENT:
        return "doc-mode";
      case FLOW_END:
        return "flow-error-end";
      case SCALAR:
        return "scalar";
      case "---":
        return "doc-start";
      case "...":
        return "doc-end";
      case "":
      case "\n":
      case "\r\n":
        return "newline";
      case "-":
        return "seq-item-ind";
      case "?":
        return "explicit-key-ind";
      case ":":
        return "map-value-ind";
      case "{":
        return "flow-map-start";
      case "}":
        return "flow-map-end";
      case "[":
        return "flow-seq-start";
      case "]":
        return "flow-seq-end";
      case ",":
        return "comma";
    }
    switch (source[0]) {
      case " ":
      case "	":
        return "space";
      case "#":
        return "comment";
      case "%":
        return "directive-line";
      case "*":
        return "alias";
      case "&":
        return "anchor";
      case "!":
        return "tag";
      case "'":
        return "single-quoted-scalar";
      case '"':
        return "double-quoted-scalar";
      case "|":
      case ">":
        return "block-scalar-header";
    }
    return null;
  }
  cst.createScalarToken = cstScalar2.createScalarToken;
  cst.resolveAsScalar = cstScalar2.resolveAsScalar;
  cst.setScalarValue = cstScalar2.setScalarValue;
  cst.stringify = cstStringify2.stringify;
  cst.visit = cstVisit2.visit;
  cst.BOM = BOM;
  cst.DOCUMENT = DOCUMENT;
  cst.FLOW_END = FLOW_END;
  cst.SCALAR = SCALAR;
  cst.isCollection = isCollection;
  cst.isScalar = isScalar;
  cst.prettyToken = prettyToken;
  cst.tokenType = tokenType;
  return cst;
}
var lexer = {};
var hasRequiredLexer;
function requireLexer() {
  if (hasRequiredLexer) return lexer;
  hasRequiredLexer = 1;
  var cst2 = requireCst();
  function isEmpty(ch) {
    switch (ch) {
      case void 0:
      case " ":
      case "\n":
      case "\r":
      case "	":
        return true;
      default:
        return false;
    }
  }
  const hexDigits = new Set("0123456789ABCDEFabcdef");
  const tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
  const flowIndicatorChars = new Set(",[]{}");
  const invalidAnchorChars = new Set(" ,[]{}\n\r	");
  const isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
  class Lexer {
    constructor() {
      this.atEnd = false;
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      this.buffer = "";
      this.flowKey = false;
      this.flowLevel = 0;
      this.indentNext = 0;
      this.indentValue = 0;
      this.lineEndPos = null;
      this.next = null;
      this.pos = 0;
    }
    /**
     * Generate YAML tokens from the `source` string. If `incomplete`,
     * a part of the last line may be left as a buffer for the next call.
     *
     * @returns A generator of lexical tokens
     */
    *lex(source, incomplete = false) {
      if (source) {
        if (typeof source !== "string")
          throw TypeError("source is not a string");
        this.buffer = this.buffer ? this.buffer + source : source;
        this.lineEndPos = null;
      }
      this.atEnd = !incomplete;
      let next = this.next ?? "stream";
      while (next && (incomplete || this.hasChars(1)))
        next = yield* this.parseNext(next);
    }
    atLineEnd() {
      let i = this.pos;
      let ch = this.buffer[i];
      while (ch === " " || ch === "	")
        ch = this.buffer[++i];
      if (!ch || ch === "#" || ch === "\n")
        return true;
      if (ch === "\r")
        return this.buffer[i + 1] === "\n";
      return false;
    }
    charAt(n) {
      return this.buffer[this.pos + n];
    }
    continueScalar(offset) {
      let ch = this.buffer[offset];
      if (this.indentNext > 0) {
        let indent = 0;
        while (ch === " ")
          ch = this.buffer[++indent + offset];
        if (ch === "\r") {
          const next = this.buffer[indent + offset + 1];
          if (next === "\n" || !next && !this.atEnd)
            return offset + indent + 1;
        }
        return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
      }
      if (ch === "-" || ch === ".") {
        const dt = this.buffer.substr(offset, 3);
        if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
          return -1;
      }
      return offset;
    }
    getLine() {
      let end = this.lineEndPos;
      if (typeof end !== "number" || end !== -1 && end < this.pos) {
        end = this.buffer.indexOf("\n", this.pos);
        this.lineEndPos = end;
      }
      if (end === -1)
        return this.atEnd ? this.buffer.substring(this.pos) : null;
      if (this.buffer[end - 1] === "\r")
        end -= 1;
      return this.buffer.substring(this.pos, end);
    }
    hasChars(n) {
      return this.pos + n <= this.buffer.length;
    }
    setNext(state) {
      this.buffer = this.buffer.substring(this.pos);
      this.pos = 0;
      this.lineEndPos = null;
      this.next = state;
      return null;
    }
    peek(n) {
      return this.buffer.substr(this.pos, n);
    }
    *parseNext(next) {
      switch (next) {
        case "stream":
          return yield* this.parseStream();
        case "line-start":
          return yield* this.parseLineStart();
        case "block-start":
          return yield* this.parseBlockStart();
        case "doc":
          return yield* this.parseDocument();
        case "flow":
          return yield* this.parseFlowCollection();
        case "quoted-scalar":
          return yield* this.parseQuotedScalar();
        case "block-scalar":
          return yield* this.parseBlockScalar();
        case "plain-scalar":
          return yield* this.parsePlainScalar();
      }
    }
    *parseStream() {
      let line = this.getLine();
      if (line === null)
        return this.setNext("stream");
      if (line[0] === cst2.BOM) {
        yield* this.pushCount(1);
        line = line.substring(1);
      }
      if (line[0] === "%") {
        let dirEnd = line.length;
        let cs = line.indexOf("#");
        while (cs !== -1) {
          const ch = line[cs - 1];
          if (ch === " " || ch === "	") {
            dirEnd = cs - 1;
            break;
          } else {
            cs = line.indexOf("#", cs + 1);
          }
        }
        while (true) {
          const ch = line[dirEnd - 1];
          if (ch === " " || ch === "	")
            dirEnd -= 1;
          else
            break;
        }
        const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
        yield* this.pushCount(line.length - n);
        this.pushNewline();
        return "stream";
      }
      if (this.atLineEnd()) {
        const sp = yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - sp);
        yield* this.pushNewline();
        return "stream";
      }
      yield cst2.DOCUMENT;
      return yield* this.parseLineStart();
    }
    *parseLineStart() {
      const ch = this.charAt(0);
      if (!ch && !this.atEnd)
        return this.setNext("line-start");
      if (ch === "-" || ch === ".") {
        if (!this.atEnd && !this.hasChars(4))
          return this.setNext("line-start");
        const s = this.peek(3);
        if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
          yield* this.pushCount(3);
          this.indentValue = 0;
          this.indentNext = 0;
          return s === "---" ? "doc" : "stream";
        }
      }
      this.indentValue = yield* this.pushSpaces(false);
      if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
        this.indentNext = this.indentValue;
      return yield* this.parseBlockStart();
    }
    *parseBlockStart() {
      const [ch0, ch1] = this.peek(2);
      if (!ch1 && !this.atEnd)
        return this.setNext("block-start");
      if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
        const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
        this.indentNext = this.indentValue + 1;
        this.indentValue += n;
        return "block-start";
      }
      return "doc";
    }
    *parseDocument() {
      yield* this.pushSpaces(true);
      const line = this.getLine();
      if (line === null)
        return this.setNext("doc");
      let n = yield* this.pushIndicators();
      switch (line[n]) {
        case "#":
          yield* this.pushCount(line.length - n);
        // fallthrough
        case void 0:
          yield* this.pushNewline();
          return yield* this.parseLineStart();
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel = 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          return "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "doc";
        case '"':
        case "'":
          return yield* this.parseQuotedScalar();
        case "|":
        case ">":
          n += yield* this.parseBlockScalarHeader();
          n += yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - n);
          yield* this.pushNewline();
          return yield* this.parseBlockScalar();
        default:
          return yield* this.parsePlainScalar();
      }
    }
    *parseFlowCollection() {
      let nl, sp;
      let indent = -1;
      do {
        nl = yield* this.pushNewline();
        if (nl > 0) {
          sp = yield* this.pushSpaces(false);
          this.indentValue = indent = sp;
        } else {
          sp = 0;
        }
        sp += yield* this.pushSpaces(true);
      } while (nl + sp > 0);
      const line = this.getLine();
      if (line === null)
        return this.setNext("flow");
      if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
        const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
        if (!atFlowEndMarker) {
          this.flowLevel = 0;
          yield cst2.FLOW_END;
          return yield* this.parseLineStart();
        }
      }
      let n = 0;
      while (line[n] === ",") {
        n += yield* this.pushCount(1);
        n += yield* this.pushSpaces(true);
        this.flowKey = false;
      }
      n += yield* this.pushIndicators();
      switch (line[n]) {
        case void 0:
          return "flow";
        case "#":
          yield* this.pushCount(line.length - n);
          return "flow";
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel += 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          this.flowKey = true;
          this.flowLevel -= 1;
          return this.flowLevel ? "flow" : "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "flow";
        case '"':
        case "'":
          this.flowKey = true;
          return yield* this.parseQuotedScalar();
        case ":": {
          const next = this.charAt(1);
          if (this.flowKey || isEmpty(next) || next === ",") {
            this.flowKey = false;
            yield* this.pushCount(1);
            yield* this.pushSpaces(true);
            return "flow";
          }
        }
        // fallthrough
        default:
          this.flowKey = false;
          return yield* this.parsePlainScalar();
      }
    }
    *parseQuotedScalar() {
      const quote2 = this.charAt(0);
      let end = this.buffer.indexOf(quote2, this.pos + 1);
      if (quote2 === "'") {
        while (end !== -1 && this.buffer[end + 1] === "'")
          end = this.buffer.indexOf("'", end + 2);
      } else {
        while (end !== -1) {
          let n = 0;
          while (this.buffer[end - 1 - n] === "\\")
            n += 1;
          if (n % 2 === 0)
            break;
          end = this.buffer.indexOf('"', end + 1);
        }
      }
      const qb = this.buffer.substring(0, end);
      let nl = qb.indexOf("\n", this.pos);
      if (nl !== -1) {
        while (nl !== -1) {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = qb.indexOf("\n", cs);
        }
        if (nl !== -1) {
          end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
        }
      }
      if (end === -1) {
        if (!this.atEnd)
          return this.setNext("quoted-scalar");
        end = this.buffer.length;
      }
      yield* this.pushToIndex(end + 1, false);
      return this.flowLevel ? "flow" : "doc";
    }
    *parseBlockScalarHeader() {
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      let i = this.pos;
      while (true) {
        const ch = this.buffer[++i];
        if (ch === "+")
          this.blockScalarKeep = true;
        else if (ch > "0" && ch <= "9")
          this.blockScalarIndent = Number(ch) - 1;
        else if (ch !== "-")
          break;
      }
      return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
    }
    *parseBlockScalar() {
      let nl = this.pos - 1;
      let indent = 0;
      let ch;
      loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
        switch (ch) {
          case " ":
            indent += 1;
            break;
          case "\n":
            nl = i2;
            indent = 0;
            break;
          case "\r": {
            const next = this.buffer[i2 + 1];
            if (!next && !this.atEnd)
              return this.setNext("block-scalar");
            if (next === "\n")
              break;
          }
          // fallthrough
          default:
            break loop;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("block-scalar");
      if (indent >= this.indentNext) {
        if (this.blockScalarIndent === -1)
          this.indentNext = indent;
        else {
          this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
        }
        do {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = this.buffer.indexOf("\n", cs);
        } while (nl !== -1);
        if (nl === -1) {
          if (!this.atEnd)
            return this.setNext("block-scalar");
          nl = this.buffer.length;
        }
      }
      let i = nl + 1;
      ch = this.buffer[i];
      while (ch === " ")
        ch = this.buffer[++i];
      if (ch === "	") {
        while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
          ch = this.buffer[++i];
        nl = i - 1;
      } else if (!this.blockScalarKeep) {
        do {
          let i2 = nl - 1;
          let ch2 = this.buffer[i2];
          if (ch2 === "\r")
            ch2 = this.buffer[--i2];
          const lastChar = i2;
          while (ch2 === " ")
            ch2 = this.buffer[--i2];
          if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
            nl = i2;
          else
            break;
        } while (true);
      }
      yield cst2.SCALAR;
      yield* this.pushToIndex(nl + 1, true);
      return yield* this.parseLineStart();
    }
    *parsePlainScalar() {
      const inFlow = this.flowLevel > 0;
      let end = this.pos - 1;
      let i = this.pos - 1;
      let ch;
      while (ch = this.buffer[++i]) {
        if (ch === ":") {
          const next = this.buffer[i + 1];
          if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
            break;
          end = i;
        } else if (isEmpty(ch)) {
          let next = this.buffer[i + 1];
          if (ch === "\r") {
            if (next === "\n") {
              i += 1;
              ch = "\n";
              next = this.buffer[i + 1];
            } else
              end = i;
          }
          if (next === "#" || inFlow && flowIndicatorChars.has(next))
            break;
          if (ch === "\n") {
            const cs = this.continueScalar(i + 1);
            if (cs === -1)
              break;
            i = Math.max(i, cs - 2);
          }
        } else {
          if (inFlow && flowIndicatorChars.has(ch))
            break;
          end = i;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("plain-scalar");
      yield cst2.SCALAR;
      yield* this.pushToIndex(end + 1, true);
      return inFlow ? "flow" : "doc";
    }
    *pushCount(n) {
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos += n;
        return n;
      }
      return 0;
    }
    *pushToIndex(i, allowEmpty) {
      const s = this.buffer.slice(this.pos, i);
      if (s) {
        yield s;
        this.pos += s.length;
        return s.length;
      } else if (allowEmpty)
        yield "";
      return 0;
    }
    *pushIndicators() {
      let n = 0;
      loop: while (true) {
        switch (this.charAt(0)) {
          case "!":
            n += yield* this.pushTag();
            n += yield* this.pushSpaces(true);
            continue loop;
          case "&":
            n += yield* this.pushUntil(isNotAnchorChar);
            n += yield* this.pushSpaces(true);
            continue loop;
          case "-":
          // this is an error
          case "?":
          // this is an error outside flow collections
          case ":": {
            const inFlow = this.flowLevel > 0;
            const ch1 = this.charAt(1);
            if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
              if (!inFlow)
                this.indentNext = this.indentValue + 1;
              else if (this.flowKey)
                this.flowKey = false;
              n += yield* this.pushCount(1);
              n += yield* this.pushSpaces(true);
              continue loop;
            }
          }
        }
        break loop;
      }
      return n;
    }
    *pushTag() {
      if (this.charAt(1) === "<") {
        let i = this.pos + 2;
        let ch = this.buffer[i];
        while (!isEmpty(ch) && ch !== ">")
          ch = this.buffer[++i];
        return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
      } else {
        let i = this.pos + 1;
        let ch = this.buffer[i];
        while (ch) {
          if (tagChars.has(ch))
            ch = this.buffer[++i];
          else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
            ch = this.buffer[i += 3];
          } else
            break;
        }
        return yield* this.pushToIndex(i, false);
      }
    }
    *pushNewline() {
      const ch = this.buffer[this.pos];
      if (ch === "\n")
        return yield* this.pushCount(1);
      else if (ch === "\r" && this.charAt(1) === "\n")
        return yield* this.pushCount(2);
      else
        return 0;
    }
    *pushSpaces(allowTabs) {
      let i = this.pos - 1;
      let ch;
      do {
        ch = this.buffer[++i];
      } while (ch === " " || allowTabs && ch === "	");
      const n = i - this.pos;
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos = i;
      }
      return n;
    }
    *pushUntil(test) {
      let i = this.pos;
      let ch = this.buffer[i];
      while (!test(ch))
        ch = this.buffer[++i];
      return yield* this.pushToIndex(i, false);
    }
  }
  lexer.Lexer = Lexer;
  return lexer;
}
var lineCounter = {};
var hasRequiredLineCounter;
function requireLineCounter() {
  if (hasRequiredLineCounter) return lineCounter;
  hasRequiredLineCounter = 1;
  class LineCounter {
    constructor() {
      this.lineStarts = [];
      this.addNewLine = (offset) => this.lineStarts.push(offset);
      this.linePos = (offset) => {
        let low = 0;
        let high = this.lineStarts.length;
        while (low < high) {
          const mid = low + high >> 1;
          if (this.lineStarts[mid] < offset)
            low = mid + 1;
          else
            high = mid;
        }
        if (this.lineStarts[low] === offset)
          return { line: low + 1, col: 1 };
        if (low === 0)
          return { line: 0, col: offset };
        const start = this.lineStarts[low - 1];
        return { line: low, col: offset - start + 1 };
      };
    }
  }
  lineCounter.LineCounter = LineCounter;
  return lineCounter;
}
var parser = {};
var hasRequiredParser;
function requireParser() {
  if (hasRequiredParser) return parser;
  hasRequiredParser = 1;
  var node_process = require$$0;
  var cst2 = requireCst();
  var lexer2 = requireLexer();
  function includesToken(list, type) {
    for (let i = 0; i < list.length; ++i)
      if (list[i].type === type)
        return true;
    return false;
  }
  function findNonEmptyIndex(list) {
    for (let i = 0; i < list.length; ++i) {
      switch (list[i].type) {
        case "space":
        case "comment":
        case "newline":
          break;
        default:
          return i;
      }
    }
    return -1;
  }
  function isFlowToken(token) {
    switch (token?.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "flow-collection":
        return true;
      default:
        return false;
    }
  }
  function getPrevProps(parent) {
    switch (parent.type) {
      case "document":
        return parent.start;
      case "block-map": {
        const it = parent.items[parent.items.length - 1];
        return it.sep ?? it.start;
      }
      case "block-seq":
        return parent.items[parent.items.length - 1].start;
      /* istanbul ignore next should not happen */
      default:
        return [];
    }
  }
  function getFirstKeyStartProps(prev) {
    if (prev.length === 0)
      return [];
    let i = prev.length;
    loop: while (--i >= 0) {
      switch (prev[i].type) {
        case "doc-start":
        case "explicit-key-ind":
        case "map-value-ind":
        case "seq-item-ind":
        case "newline":
          break loop;
      }
    }
    while (prev[++i]?.type === "space") {
    }
    return prev.splice(i, prev.length);
  }
  function arrayPushArray(target, source) {
    if (source.length < 1e5)
      Array.prototype.push.apply(target, source);
    else
      for (let i = 0; i < source.length; ++i)
        target.push(source[i]);
  }
  function fixFlowSeqItems(fc) {
    if (fc.start.type === "flow-seq-start") {
      for (const it of fc.items) {
        if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
          if (it.key)
            it.value = it.key;
          delete it.key;
          if (isFlowToken(it.value)) {
            if (it.value.end)
              arrayPushArray(it.value.end, it.sep);
            else
              it.value.end = it.sep;
          } else
            arrayPushArray(it.start, it.sep);
          delete it.sep;
        }
      }
    }
  }
  class Parser {
    /**
     * @param onNewLine - If defined, called separately with the start position of
     *   each new line (in `parse()`, including the start of input).
     */
    constructor(onNewLine) {
      this.atNewLine = true;
      this.atScalar = false;
      this.indent = 0;
      this.offset = 0;
      this.onKeyLine = false;
      this.stack = [];
      this.source = "";
      this.type = "";
      this.lexer = new lexer2.Lexer();
      this.onNewLine = onNewLine;
    }
    /**
     * Parse `source` as a YAML stream.
     * If `incomplete`, a part of the last line may be left as a buffer for the next call.
     *
     * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
     *
     * @returns A generator of tokens representing each directive, document, and other structure.
     */
    *parse(source, incomplete = false) {
      if (this.onNewLine && this.offset === 0)
        this.onNewLine(0);
      for (const lexeme of this.lexer.lex(source, incomplete))
        yield* this.next(lexeme);
      if (!incomplete)
        yield* this.end();
    }
    /**
     * Advance the parser by the `source` of one lexical token.
     */
    *next(source) {
      this.source = source;
      if (node_process.env.LOG_TOKENS)
        console.log("|", cst2.prettyToken(source));
      if (this.atScalar) {
        this.atScalar = false;
        yield* this.step();
        this.offset += source.length;
        return;
      }
      const type = cst2.tokenType(source);
      if (!type) {
        const message = `Not a YAML token: ${source}`;
        yield* this.pop({ type: "error", offset: this.offset, message, source });
        this.offset += source.length;
      } else if (type === "scalar") {
        this.atNewLine = false;
        this.atScalar = true;
        this.type = "scalar";
      } else {
        this.type = type;
        yield* this.step();
        switch (type) {
          case "newline":
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine)
              this.onNewLine(this.offset + source.length);
            break;
          case "space":
            if (this.atNewLine && source[0] === " ")
              this.indent += source.length;
            break;
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
            if (this.atNewLine)
              this.indent += source.length;
            break;
          case "doc-mode":
          case "flow-error-end":
            return;
          default:
            this.atNewLine = false;
        }
        this.offset += source.length;
      }
    }
    /** Call at end of input to push out any remaining constructions */
    *end() {
      while (this.stack.length > 0)
        yield* this.pop();
    }
    get sourceToken() {
      const st = {
        type: this.type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
      return st;
    }
    *step() {
      const top = this.peek(1);
      if (this.type === "doc-end" && top?.type !== "doc-end") {
        while (this.stack.length > 0)
          yield* this.pop();
        this.stack.push({
          type: "doc-end",
          offset: this.offset,
          source: this.source
        });
        return;
      }
      if (!top)
        return yield* this.stream();
      switch (top.type) {
        case "document":
          return yield* this.document(top);
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return yield* this.scalar(top);
        case "block-scalar":
          return yield* this.blockScalar(top);
        case "block-map":
          return yield* this.blockMap(top);
        case "block-seq":
          return yield* this.blockSequence(top);
        case "flow-collection":
          return yield* this.flowCollection(top);
        case "doc-end":
          return yield* this.documentEnd(top);
      }
      yield* this.pop();
    }
    peek(n) {
      return this.stack[this.stack.length - n];
    }
    *pop(error) {
      const token = error ?? this.stack.pop();
      if (!token) {
        const message = "Tried to pop an empty stack";
        yield { type: "error", offset: this.offset, source: "", message };
      } else if (this.stack.length === 0) {
        yield token;
      } else {
        const top = this.peek(1);
        if (token.type === "block-scalar") {
          token.indent = "indent" in top ? top.indent : 0;
        } else if (token.type === "flow-collection" && top.type === "document") {
          token.indent = 0;
        }
        if (token.type === "flow-collection")
          fixFlowSeqItems(token);
        switch (top.type) {
          case "document":
            top.value = token;
            break;
          case "block-scalar":
            top.props.push(token);
            break;
          case "block-map": {
            const it = top.items[top.items.length - 1];
            if (it.value) {
              top.items.push({ start: [], key: token, sep: [] });
              this.onKeyLine = true;
              return;
            } else if (it.sep) {
              it.value = token;
            } else {
              Object.assign(it, { key: token, sep: [] });
              this.onKeyLine = !it.explicitKey;
              return;
            }
            break;
          }
          case "block-seq": {
            const it = top.items[top.items.length - 1];
            if (it.value)
              top.items.push({ start: [], value: token });
            else
              it.value = token;
            break;
          }
          case "flow-collection": {
            const it = top.items[top.items.length - 1];
            if (!it || it.value)
              top.items.push({ start: [], key: token, sep: [] });
            else if (it.sep)
              it.value = token;
            else
              Object.assign(it, { key: token, sep: [] });
            return;
          }
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.pop(token);
        }
        if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
          const last = token.items[token.items.length - 1];
          if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
            if (top.type === "document")
              top.end = last.start;
            else
              top.items.push({ start: last.start });
            token.items.splice(-1, 1);
          }
        }
      }
    }
    *stream() {
      switch (this.type) {
        case "directive-line":
          yield { type: "directive", offset: this.offset, source: this.source };
          return;
        case "byte-order-mark":
        case "space":
        case "comment":
        case "newline":
          yield this.sourceToken;
          return;
        case "doc-mode":
        case "doc-start": {
          const doc = {
            type: "document",
            offset: this.offset,
            start: []
          };
          if (this.type === "doc-start")
            doc.start.push(this.sourceToken);
          this.stack.push(doc);
          return;
        }
      }
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML stream`,
        source: this.source
      };
    }
    *document(doc) {
      if (doc.value)
        return yield* this.lineEnd(doc);
      switch (this.type) {
        case "doc-start": {
          if (findNonEmptyIndex(doc.start) !== -1) {
            yield* this.pop();
            yield* this.step();
          } else
            doc.start.push(this.sourceToken);
          return;
        }
        case "anchor":
        case "tag":
        case "space":
        case "comment":
        case "newline":
          doc.start.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(doc);
      if (bv)
        this.stack.push(bv);
      else {
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML document`,
          source: this.source
        };
      }
    }
    *scalar(scalar) {
      if (this.type === "map-value-ind") {
        const prev = getPrevProps(this.peek(2));
        const start = getFirstKeyStartProps(prev);
        let sep;
        if (scalar.end) {
          sep = scalar.end;
          sep.push(this.sourceToken);
          delete scalar.end;
        } else
          sep = [this.sourceToken];
        const map2 = {
          type: "block-map",
          offset: scalar.offset,
          indent: scalar.indent,
          items: [{ start, key: scalar, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map2;
      } else
        yield* this.lineEnd(scalar);
    }
    *blockScalar(scalar) {
      switch (this.type) {
        case "space":
        case "comment":
        case "newline":
          scalar.props.push(this.sourceToken);
          return;
        case "scalar":
          scalar.source = this.source;
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine) {
            let nl = this.source.indexOf("\n") + 1;
            while (nl !== 0) {
              this.onNewLine(this.offset + nl);
              nl = this.source.indexOf("\n", nl) + 1;
            }
          }
          yield* this.pop();
          break;
        /* istanbul ignore next should not happen */
        default:
          yield* this.pop();
          yield* this.step();
      }
    }
    *blockMap(map2) {
      const it = map2.items[map2.items.length - 1];
      switch (this.type) {
        case "newline":
          this.onKeyLine = false;
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "space":
        case "comment":
          if (it.value) {
            map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            if (this.atIndentedComment(it.start, map2.indent)) {
              const prev = map2.items[map2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                map2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
      }
      if (this.indent >= map2.indent) {
        const atMapIndent = !this.onKeyLine && this.indent === map2.indent;
        const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
        let start = [];
        if (atNextItem && it.sep && !it.value) {
          const nl = [];
          for (let i = 0; i < it.sep.length; ++i) {
            const st = it.sep[i];
            switch (st.type) {
              case "newline":
                nl.push(i);
                break;
              case "space":
                break;
              case "comment":
                if (st.indent > map2.indent)
                  nl.length = 0;
                break;
              default:
                nl.length = 0;
            }
          }
          if (nl.length >= 2)
            start = it.sep.splice(nl[1]);
        }
        switch (this.type) {
          case "anchor":
          case "tag":
            if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start });
              this.onKeyLine = true;
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "explicit-key-ind":
            if (!it.sep && !it.explicitKey) {
              it.start.push(this.sourceToken);
              it.explicitKey = true;
            } else if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start, explicitKey: true });
            } else {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [this.sourceToken], explicitKey: true }]
              });
            }
            this.onKeyLine = true;
            return;
          case "map-value-ind":
            if (it.explicitKey) {
              if (!it.sep) {
                if (includesToken(it.start, "newline")) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else {
                  const start2 = getFirstKeyStartProps(it.start);
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                  });
                }
              } else if (it.value) {
                map2.items.push({ start: [], key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key: null, sep: [this.sourceToken] }]
                });
              } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                const start2 = getFirstKeyStartProps(it.start);
                const key = it.key;
                const sep = it.sep;
                sep.push(this.sourceToken);
                delete it.key;
                delete it.sep;
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: start2, key, sep }]
                });
              } else if (start.length > 0) {
                it.sep = it.sep.concat(start, this.sourceToken);
              } else {
                it.sep.push(this.sourceToken);
              }
            } else {
              if (!it.sep) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else if (it.value || atNextItem) {
                map2.items.push({ start, key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [], key: null, sep: [this.sourceToken] }]
                });
              } else {
                it.sep.push(this.sourceToken);
              }
            }
            this.onKeyLine = true;
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (atNextItem || it.value) {
              map2.items.push({ start, key: fs, sep: [] });
              this.onKeyLine = true;
            } else if (it.sep) {
              this.stack.push(fs);
            } else {
              Object.assign(it, { key: fs, sep: [] });
              this.onKeyLine = true;
            }
            return;
          }
          default: {
            const bv = this.startBlockValue(map2);
            if (bv) {
              if (bv.type === "block-seq") {
                if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                  yield* this.pop({
                    type: "error",
                    offset: this.offset,
                    message: "Unexpected block-seq-ind on same line with key",
                    source: this.source
                  });
                  return;
                }
              } else if (atMapIndent) {
                map2.items.push({ start });
              }
              this.stack.push(bv);
              return;
            }
          }
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *blockSequence(seq2) {
      const it = seq2.items[seq2.items.length - 1];
      switch (this.type) {
        case "newline":
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              seq2.items.push({ start: [this.sourceToken] });
          } else
            it.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (it.value)
            seq2.items.push({ start: [this.sourceToken] });
          else {
            if (this.atIndentedComment(it.start, seq2.indent)) {
              const prev = seq2.items[seq2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                seq2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
        case "anchor":
        case "tag":
          if (it.value || this.indent <= seq2.indent)
            break;
          it.start.push(this.sourceToken);
          return;
        case "seq-item-ind":
          if (this.indent !== seq2.indent)
            break;
          if (it.value || includesToken(it.start, "seq-item-ind"))
            seq2.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
      }
      if (this.indent > seq2.indent) {
        const bv = this.startBlockValue(seq2);
        if (bv) {
          this.stack.push(bv);
          return;
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *flowCollection(fc) {
      const it = fc.items[fc.items.length - 1];
      if (this.type === "flow-error-end") {
        let top;
        do {
          yield* this.pop();
          top = this.peek(1);
        } while (top?.type === "flow-collection");
      } else if (fc.end.length === 0) {
        switch (this.type) {
          case "comma":
          case "explicit-key-ind":
            if (!it || it.sep)
              fc.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
          case "map-value-ind":
            if (!it || it.value)
              fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            return;
          case "space":
          case "comment":
          case "newline":
          case "anchor":
          case "tag":
            if (!it || it.value)
              fc.items.push({ start: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              it.start.push(this.sourceToken);
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (!it || it.value)
              fc.items.push({ start: [], key: fs, sep: [] });
            else if (it.sep)
              this.stack.push(fs);
            else
              Object.assign(it, { key: fs, sep: [] });
            return;
          }
          case "flow-map-end":
          case "flow-seq-end":
            fc.end.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(fc);
        if (bv)
          this.stack.push(bv);
        else {
          yield* this.pop();
          yield* this.step();
        }
      } else {
        const parent = this.peek(2);
        if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
          yield* this.pop();
          yield* this.step();
        } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          fixFlowSeqItems(fc);
          const sep = fc.end.splice(1, fc.end.length);
          sep.push(this.sourceToken);
          const map2 = {
            type: "block-map",
            offset: fc.offset,
            indent: fc.indent,
            items: [{ start, key: fc, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map2;
        } else {
          yield* this.lineEnd(fc);
        }
      }
    }
    flowScalar(type) {
      if (this.onNewLine) {
        let nl = this.source.indexOf("\n") + 1;
        while (nl !== 0) {
          this.onNewLine(this.offset + nl);
          nl = this.source.indexOf("\n", nl) + 1;
        }
      }
      return {
        type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
    }
    startBlockValue(parent) {
      switch (this.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return this.flowScalar(this.type);
        case "block-scalar-header":
          return {
            type: "block-scalar",
            offset: this.offset,
            indent: this.indent,
            props: [this.sourceToken],
            source: ""
          };
        case "flow-map-start":
        case "flow-seq-start":
          return {
            type: "flow-collection",
            offset: this.offset,
            indent: this.indent,
            start: this.sourceToken,
            items: [],
            end: []
          };
        case "seq-item-ind":
          return {
            type: "block-seq",
            offset: this.offset,
            indent: this.indent,
            items: [{ start: [this.sourceToken] }]
          };
        case "explicit-key-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          start.push(this.sourceToken);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, explicitKey: true }]
          };
        }
        case "map-value-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, key: null, sep: [this.sourceToken] }]
          };
        }
      }
      return null;
    }
    atIndentedComment(start, indent) {
      if (this.type !== "comment")
        return false;
      if (this.indent <= indent)
        return false;
      return start.every((st) => st.type === "newline" || st.type === "space");
    }
    *documentEnd(docEnd) {
      if (this.type !== "doc-mode") {
        if (docEnd.end)
          docEnd.end.push(this.sourceToken);
        else
          docEnd.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
      }
    }
    *lineEnd(token) {
      switch (this.type) {
        case "comma":
        case "doc-start":
        case "doc-end":
        case "flow-seq-end":
        case "flow-map-end":
        case "map-value-ind":
          yield* this.pop();
          yield* this.step();
          break;
        case "newline":
          this.onKeyLine = false;
        // fallthrough
        case "space":
        case "comment":
        default:
          if (token.end)
            token.end.push(this.sourceToken);
          else
            token.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
      }
    }
  }
  parser.Parser = Parser;
  return parser;
}
var publicApi = {};
var hasRequiredPublicApi;
function requirePublicApi() {
  if (hasRequiredPublicApi) return publicApi;
  hasRequiredPublicApi = 1;
  var composer2 = requireComposer();
  var Document2 = requireDocument();
  var errors2 = requireErrors();
  var log2 = requireLog();
  var identity2 = requireIdentity();
  var lineCounter2 = requireLineCounter();
  var parser2 = requireParser();
  function parseOptions(options) {
    const prettyErrors = options.prettyErrors !== false;
    const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter2.LineCounter() || null;
    return { lineCounter: lineCounter$1, prettyErrors };
  }
  function parseAllDocuments(source, options = {}) {
    const { lineCounter: lineCounter3, prettyErrors } = parseOptions(options);
    const parser$1 = new parser2.Parser(lineCounter3?.addNewLine);
    const composer$1 = new composer2.Composer(options);
    const docs = Array.from(composer$1.compose(parser$1.parse(source)));
    if (prettyErrors && lineCounter3)
      for (const doc of docs) {
        doc.errors.forEach(errors2.prettifyError(source, lineCounter3));
        doc.warnings.forEach(errors2.prettifyError(source, lineCounter3));
      }
    if (docs.length > 0)
      return docs;
    return Object.assign([], { empty: true }, composer$1.streamInfo());
  }
  function parseDocument(source, options = {}) {
    const { lineCounter: lineCounter3, prettyErrors } = parseOptions(options);
    const parser$1 = new parser2.Parser(lineCounter3?.addNewLine);
    const composer$1 = new composer2.Composer(options);
    let doc = null;
    for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
      if (!doc)
        doc = _doc;
      else if (doc.options.logLevel !== "silent") {
        doc.errors.push(new errors2.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
        break;
      }
    }
    if (prettyErrors && lineCounter3) {
      doc.errors.forEach(errors2.prettifyError(source, lineCounter3));
      doc.warnings.forEach(errors2.prettifyError(source, lineCounter3));
    }
    return doc;
  }
  function parse(src, reviver, options) {
    let _reviver = void 0;
    if (typeof reviver === "function") {
      _reviver = reviver;
    } else if (options === void 0 && reviver && typeof reviver === "object") {
      options = reviver;
    }
    const doc = parseDocument(src, options);
    if (!doc)
      return null;
    doc.warnings.forEach((warning) => log2.warn(doc.options.logLevel, warning));
    if (doc.errors.length > 0) {
      if (doc.options.logLevel !== "silent")
        throw doc.errors[0];
      else
        doc.errors = [];
    }
    return doc.toJS(Object.assign({ reviver: _reviver }, options));
  }
  function stringify2(value2, replacer, options) {
    let _replacer = null;
    if (typeof replacer === "function" || Array.isArray(replacer)) {
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
    }
    if (typeof options === "string")
      options = options.length;
    if (typeof options === "number") {
      const indent = Math.round(options);
      options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
    }
    if (value2 === void 0) {
      const { keepUndefined } = options ?? replacer ?? {};
      if (!keepUndefined)
        return void 0;
    }
    if (identity2.isDocument(value2) && !_replacer)
      return value2.toString(options);
    return new Document2.Document(value2, _replacer, options).toString(options);
  }
  publicApi.parse = parse;
  publicApi.parseAllDocuments = parseAllDocuments;
  publicApi.parseDocument = parseDocument;
  publicApi.stringify = stringify2;
  return publicApi;
}
var hasRequiredDist;
function requireDist() {
  if (hasRequiredDist) return dist;
  hasRequiredDist = 1;
  var composer2 = requireComposer();
  var Document2 = requireDocument();
  var Schema2 = requireSchema();
  var errors2 = requireErrors();
  var Alias2 = requireAlias();
  var identity2 = requireIdentity();
  var Pair2 = requirePair();
  var Scalar2 = requireScalar();
  var YAMLMap2 = requireYAMLMap();
  var YAMLSeq2 = requireYAMLSeq();
  var cst2 = requireCst();
  var lexer2 = requireLexer();
  var lineCounter2 = requireLineCounter();
  var parser2 = requireParser();
  var publicApi2 = requirePublicApi();
  var visit2 = requireVisit();
  dist.Composer = composer2.Composer;
  dist.Document = Document2.Document;
  dist.Schema = Schema2.Schema;
  dist.YAMLError = errors2.YAMLError;
  dist.YAMLParseError = errors2.YAMLParseError;
  dist.YAMLWarning = errors2.YAMLWarning;
  dist.Alias = Alias2.Alias;
  dist.isAlias = identity2.isAlias;
  dist.isCollection = identity2.isCollection;
  dist.isDocument = identity2.isDocument;
  dist.isMap = identity2.isMap;
  dist.isNode = identity2.isNode;
  dist.isPair = identity2.isPair;
  dist.isScalar = identity2.isScalar;
  dist.isSeq = identity2.isSeq;
  dist.Pair = Pair2.Pair;
  dist.Scalar = Scalar2.Scalar;
  dist.YAMLMap = YAMLMap2.YAMLMap;
  dist.YAMLSeq = YAMLSeq2.YAMLSeq;
  dist.CST = cst2;
  dist.Lexer = lexer2.Lexer;
  dist.LineCounter = lineCounter2.LineCounter;
  dist.Parser = parser2.Parser;
  dist.parse = publicApi2.parse;
  dist.parseAllDocuments = publicApi2.parseAllDocuments;
  dist.parseDocument = publicApi2.parseDocument;
  dist.stringify = publicApi2.stringify;
  dist.visit = visit2.visit;
  dist.visitAsync = visit2.visitAsync;
  return dist;
}
var distExports = requireDist();
const BLOCK = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
const isMapping = (value2) => typeof value2 === "object" && value2 !== null && !Array.isArray(value2);
function parseFrontMatter(markdown, file) {
  const match = BLOCK.exec(markdown);
  if (!match) return { data: {}, body: markdown };
  const at = (line, problem) => new Error(`${file ? `${file}:${line}` : `line ${line}`}: front matter ${problem}`);
  let data;
  try {
    data = distExports.parse(match[1] ?? "") ?? {};
  } catch (error) {
    throw at((error.linePos?.[0]?.line ?? 0) + 1, `is not valid YAML: ${error.message.split("\n")[0]}`);
  }
  if (!isMapping(data)) throw at(2, "is not a mapping of keys to values");
  return { data, body: markdown.slice(match[0].length) };
}
const KIT_NAME = "@salientform/workspace-wayfinder";
const PROCESS_SKILLS = ["assess-ui-gaps", "document-repo", "roadmap", "spec-and-plan", "todo"];
const WORKSPACE_SKILLS = [
  "assess-api",
  "assess-audit",
  "assess-cli",
  "assess-css",
  "assess-feature-audit",
  "assess-features",
  "assess-platform-docs",
  "assess-workspace",
  "wayfinder-onboard",
  "wayfinder-refresh"
];
const KIT_SKILL_NAMES = [...PROCESS_SKILLS, ...WORKSPACE_SKILLS].sort();
function textFrom(line, at, column) {
  while (line[at] === " " || line[at] === "	") {
    column += line[at] === "	" ? 4 - column % 4 : 1;
    at++;
  }
  return { at, column, text: line.slice(at) };
}
const RULE = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const MARKER = /^(?:[-*+]|(\d{1,9})[.)])(?=[ \t]|$)/;
const FENCE = /^(`{3,}|~{3,})(.*)$/;
function fences() {
  let open;
  let items = [];
  let paragraph = false;
  let bare = false;
  function read(line) {
    let here = textFrom(line, 0, 0);
    const within = items.filter((column) => here.column >= column);
    let left = within.at(-1) ?? 0;
    const same = within.length === items.length;
    let started = false;
    const start = (isParagraph) => {
      items = within;
      paragraph = isParagraph;
    };
    while (here.column - left < 4) {
      const continues = paragraph && same && !started;
      if (continues && /^(?:=+|-+)$/.test(here.text)) return start(false);
      if (RULE.test(here.text)) return start(false);
      const marker = MARKER.exec(here.text);
      const after2 = marker && textFrom(line, here.at + marker[0].length, here.column + marker[0].length);
      if (!marker || continues && (after2.text === "" || marker[1] !== void 0 && Number(marker[1]) !== 1)) break;
      const beside = here.column + marker[0].length;
      started = true;
      left = after2.text === "" || after2.column - beside > 4 ? beside + 1 : after2.column;
      within.push(left);
      if (after2.text === "") {
        start(false);
        bare = true;
        return;
      }
      here = after2;
    }
    if (here.column - left >= 4) {
      if (!paragraph || started) start(false);
      return;
    }
    const [, marks, info] = FENCE.exec(here.text) ?? [];
    if (marks && !(marks[0] === "`" && info.includes("`"))) {
      start(false);
      open = { marks, left };
      return;
    }
    if (/^(?:#{1,6}(?:[ \t]|$)|>)/.test(here.text)) start(here.text[0] === ">");
    else if (!paragraph || started) start(true);
  }
  return (text) => {
    const line = text.replace(/[ \t\r\n]+$/, "");
    if (line === "") {
      if (bare) items.pop();
      bare = paragraph = false;
      return open !== void 0;
    }
    bare = false;
    if (open) {
      const { column, text: rest } = textFrom(line, 0, 0);
      if (column >= open.left) {
        const [, marks, info] = FENCE.exec(rest) ?? [];
        if (marks && info === "" && marks[0] === open.marks[0] && marks.length >= open.marks.length && column - open.left < 4) open = void 0;
        return true;
      }
      open = void 0;
    }
    read(line);
    return open !== void 0;
  };
}
const ID_PREFIX = /^[A-Z][A-Z0-9]*$/;
const PREFIX_RULE = "upper-case letters and digits starting with a letter (ACME, ABA)";
const GUID_ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const GUID_LENGTH = 7;
const GUID = `(?=[0-9a-f]*[g-z])[${GUID_ALPHABET}]{${GUID_LENGTH}}`;
const WHOLE_GUID = new RegExp(`^${GUID}$`);
const isGuid = (text) => WHOLE_GUID.test(text);
function newGuid(taken = () => false, random = randomBelow) {
  for (; ; ) {
    const guid = Array.from({ length: GUID_LENGTH }, () => GUID_ALPHABET[random(GUID_ALPHABET.length)]).join("");
    if (isGuid(guid) && !taken(guid)) return guid;
  }
}
const randomBelow = (n) => globalThis.crypto.getRandomValues(new Uint8Array(1))[0] % n;
function idPatterns(prefix) {
  if (typeof prefix !== "string" || !ID_PREFIX.test(prefix)) throw new TypeError(`the id prefix ${JSON.stringify(prefix)} is not ${PREFIX_RULE}`);
  const milestone = `M(?:\\d+|-${GUID})`;
  const phase = `M(?:\\d+\\.\\d+|-\\d+-${GUID}-${GUID})`;
  const todo = `(?:X-${GUID}|X\\d+|\\d+)`;
  const whole = (...forms) => new RegExp(`^${prefix}-(?:${forms.join("|")})$`);
  return { prefix, milestone: whole(milestone), phase: whole(phase), todo: whole(todo), item: whole(phase, todo), any: whole(milestone, phase, todo) };
}
const idForms = (prefix) => ({ todo: `${prefix}-X-<guid>`, milestone: `${prefix}-M-<guid>`, phase: `${prefix}-M-<n>-<guid>-<guid>` });
function parseId(id) {
  const [, prefix, rest] = /^([A-Z][A-Z0-9]*)-(.+)$/.exec(id) ?? [];
  if (prefix === void 0 || !idPatterns(prefix).any.test(id)) return void 0;
  const parts = rest.split("-");
  if (parts.length === 4) return { prefix, kind: "phase", older: false, number: Number(parts[1]), milestone: parts[2], guid: parts[3] };
  if (parts.length === 2) return { prefix, kind: parts[0] === "X" ? "todo" : "milestone", older: false, guid: parts[1] };
  const [, letter, n, k] = /^([MX]?)(\d+)(?:\.(\d+))?$/.exec(rest);
  if (k !== void 0) return { prefix, kind: "phase", older: true, number: Number(k), milestone: `${prefix}-M${n}` };
  return { prefix, kind: letter === "M" ? "milestone" : "todo", older: true, number: Number(n), ...letter === "X" ? { outside: true } : {} };
}
const itemKey = (id) => parseId(id)?.guid ?? id;
function isDay(value2) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value2) ? /* @__PURE__ */ new Date(`${value2}T00:00:00Z`) : void 0;
  return day !== void 0 && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value2);
}
const FIELD = /^- \*\*([^:*]+):\*\* ?(.*)$/;
const EMPTY = /* @__PURE__ */ new Set(["", "—", "-"]);
const DEFAULT_SOURCES = ["idea"];
const SETTINGS = {
  prefix: { line: "Prefix", example: "<PREFIX>", older: "idPrefix" },
  kinds: { line: "Kinds", example: "<kind>, <kind>", older: "phaseKinds" },
  areas: { line: "Areas", example: "<area>, <area>", older: "todoAreas" },
  sources: { line: "Sources", example: "<source>, <source>", older: "todoSources" }
};
function readSettings(markdown) {
  const scanned = scan(markdown);
  const lines2 = scanned.map((l) => l.text);
  const reviewed = reviewedLine(scanned);
  const found = { at: reviewed === -1 ? void 0 : reviewed + 1, problems: [] };
  if (reviewed === -1) return found;
  const ends = (i) => lines2[i].trim() === "" || scanned[i].fenced || /^#{1,6}\s/.test(lines2[i]);
  let first = reviewed;
  while (first > 0 && !ends(first - 1)) first--;
  const seen = /* @__PURE__ */ new Set();
  for (let i = first; i < lines2.length && !ends(i); i++) {
    const m = /^(Prefix|Kinds|Areas|Sources):(.*)$/.exec(lines2[i]);
    if (!m) continue;
    const add = (message) => found.problems.push({ line: i + 1, message });
    const [name, text] = [m[1].toLowerCase(), m[2].trim()];
    if (seen.has(name)) {
      add(`a second "${m[1]}:" line`);
      continue;
    }
    seen.add(name);
    if (name === "prefix") {
      if (ID_PREFIX.test(text)) found.prefix = text;
      else add(`Prefix ${JSON.stringify(text)} is not ${PREFIX_RULE}`);
      continue;
    }
    if (name === "sources" && (text === "—" || text === "-")) {
      found.sources = [];
      continue;
    }
    const values = text.split(",").map((v) => v.trim());
    if (values.includes("")) add(`${m[1]} ${JSON.stringify(text)} has an empty value`);
    else found[name] = values;
  }
  found.written = seen;
  return found;
}
function withSetting(markdown, name, value2) {
  const { at } = readSettings(markdown);
  if (at === void 0) return void 0;
  const lines2 = markdown.split(/(?<=\n)/);
  const eol = /\r?\n$/.exec(lines2[at - 1])?.[0] ?? "\n";
  let after2 = at;
  while (/^(Prefix|Kinds|Areas|Sources):/.test(lines2[after2] ?? "")) after2++;
  if (!lines2[after2 - 1].endsWith("\n")) lines2[after2 - 1] += eol;
  lines2.splice(after2, 0, `${name}: ${value2}${eol}`);
  return lines2.join("");
}
function settingsOf(markdown, names, bad) {
  const found = readSettings(markdown);
  for (const { line, message } of found.problems) bad.add(line, message);
  for (const name of names) {
    if (found[name] !== void 0 || found.written?.has(name)) continue;
    if (name === "sources") found[name] = DEFAULT_SOURCES;
    else if (found.at !== void 0) bad.add(found.at, `missing "${SETTINGS[name].line}: ${SETTINGS[name].example}" line beside "Reviewed:"`);
  }
  bad.stop();
  return found;
}
function collector(file) {
  const list = [];
  return {
    add(line, message) {
      list.push(`${file}:${line}: ${message}`);
    },
    /** Throws what there is so far, where the rest of the file cannot be read without it. */
    stop() {
      if (list.length) this.done();
    },
    done(problems = []) {
      const all = [...list, ...problems.map((p) => `${file}: ${p}`)];
      if (all.length) throw Object.assign(new Error(all.join("; ")), { problems: all });
    }
  };
}
function isTodoPath(source, sources = DEFAULT_SOURCES) {
  return !sources.some((tag) => tag.endsWith(":") ? source.startsWith(tag) : source === tag);
}
function scan(markdown) {
  const fenced = fences();
  return markdown.split(/\r?\n/).map((text, i) => ({ text, n: i + 1, fenced: fenced(text) }));
}
function reviewedLine(lines2) {
  for (const [i, l] of lines2.entries()) {
    if (l.fenced) continue;
    if (l.text.startsWith("## ")) break;
    if (/^Reviewed: ./.test(l.text)) return i;
  }
  return -1;
}
function headerDate(lines2, bad) {
  const line = lines2[reviewedLine(lines2)];
  if (line) {
    const date = line.text.slice("Reviewed: ".length);
    if (!isDay(date)) bad.add(line.n, `Reviewed date "${date}" is not a day, as YYYY-MM-DD`);
    return date;
  }
  bad.add(1, 'missing "Reviewed: YYYY-MM-DD" line before the first section');
  return void 0;
}
function value(raw) {
  const v = raw.trim();
  return EMPTY.has(v) ? void 0 : v;
}
function tableCells(text) {
  const t = text.trim();
  if (!t.startsWith("|") || !t.endsWith("|")) return null;
  const cells = t.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  if (cells.every((c) => /^:?-{3,}:?$/.test(c))) return null;
  return cells;
}
function trimBlank(lines2) {
  const out = [...lines2];
  while (out.length && out[0].trim() === "") out.shift();
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  return out.join("\n");
}
const ITEM_FIELDS = {
  Kind: ["kind"],
  Area: ["area"],
  Feature: ["feature"],
  Source: ["source"],
  Added: ["added"],
  Goal: ["goal"],
  "Not in scope": ["notInScope"],
  Workaround: ["workaround"],
  "Blocked by": ["blockedBy", (v) => v.split(",").map((s) => s.trim()).filter(Boolean)],
  Spec: ["spec"],
  Plan: ["plan"]
};
const PHASE_FIELDS = ["Kind", "Area", "Feature", "Added", "Goal", "Not in scope", "Blocked by", "Spec", "Plan"];
const TODO_FIELDS = ["Kind", "Area", "Feature", "Source", "Added", "Workaround", "Blocked by", "Spec", "Plan"];
const GONE_FIELDS = {
  Status: "no state is written on an item: its spec and its plan give it",
  "Depends on": 'it is "Blocked by" now'
};
function itemFields(id, lines2, names, bad, keep = []) {
  const values = { blockedBy: [] };
  const rest = [];
  const seen = /* @__PURE__ */ new Set();
  let reading = false;
  let done = false;
  let current;
  const texts = /* @__PURE__ */ new Map();
  for (const l of lines2) {
    if (!done && l.text.trim() === "") {
      done = reading;
      current = void 0;
    }
    const f = !done && !l.fenced && FIELD.exec(l.text);
    if (f) {
      reading = true;
      current = names.includes(f[1]) ? f[1] : void 0;
      if (GONE_FIELDS[f[1]]) bad.add(l.n, `${id} has "${f[1]}": ${GONE_FIELDS[f[1]]}`);
      else if (current && seen.has(current)) bad.add(l.n, `${id} has "${current}" twice`);
      else if (current) texts.set(current, { n: l.n, text: f[2] });
      if (current) seen.add(current);
    } else if (!done && l.text.trim() !== "") {
      if (reading && current && /^\s+\S/.test(l.text)) texts.get(current).text += ` ${l.text.trim()}`;
      else {
        current = void 0;
        done = true;
      }
    }
    if (current === void 0 || keep.includes(current)) rest.push(l.text);
  }
  for (const [name, { n, text }] of texts) {
    const [key, read] = ITEM_FIELDS[name];
    const v = value(text);
    if (v === void 0) continue;
    values[key] = read ? read(v) : v;
    if (name === "Added" && !isDay(v)) bad.add(n, `${id} Added "${v}" is not a day, as YYYY-MM-DD`);
    if (name === "Plan" && v.includes(",")) bad.add(n, `${id} names more than one plan: an item has one at a time, so give each other its own item`);
  }
  return { values, body: trimBlank(rest) };
}
const missingFields = (item, needed) => needed.filter((name) => item[ITEM_FIELDS[name][0]] === void 0).map((name) => `${item.id} is missing ${name}`);
function isOlderList(markdown) {
  let at = "header";
  let status = false;
  let area = false;
  for (const { text, fenced } of [...scan(markdown), { text: "## ", fenced: false }]) {
    if (!fenced && /^#{2,3} /.test(text)) {
      if (status && !area) return true;
      status = area = false;
    }
    if (!fenced && /^## (?:Completed|Outside the roadmap)\s*$/.test(text)) return true;
    if (!fenced && /^#{2,3} /.test(text)) at = "heading";
    else if (at === "header" && !fenced && /^Next ID: \d+\s*$/.test(text)) return true;
    else if (at !== "heading" && at !== "fields") continue;
    else if (text.trim() === "") at = at === "fields" ? "text" : at;
    else if (!fenced && /^- \*\*Depends on:\*\*/.test(text)) return true;
    else if (!fenced && FIELD.test(text)) {
      at = "fields";
      status ||= FIELD.exec(text)[1] === "Status";
      area ||= FIELD.exec(text)[1] === "Area";
    } else if (at === "heading" || !/^\s+\S/.test(text)) at = "text";
  }
  return false;
}
function refuseOlder(markdown, bad) {
  if (!isOlderList(markdown)) return;
  bad.add(1, "is in the format from before 0.8.0: commit it, then run document-repo's scripts/check-process.mjs --move, which moves the lists and keeps every id");
  bad.stop();
}
function parseRoadmap(markdown, { file = "ROADMAP.md" } = {}) {
  const lines2 = scan(markdown);
  const bad = collector(file);
  refuseOlder(markdown, bad);
  const reviewedAt = headerDate(lines2, bad);
  const { prefix, kinds } = settingsOf(markdown, ["prefix", "kinds"], bad);
  const ids = idPatterns(prefix);
  const forms = idForms(prefix);
  const roadmap = { reviewedAt, prefix, kinds, sequence: [], milestones: [] };
  let section = null;
  let milestone = null;
  let into = null;
  const texts = /* @__PURE__ */ new Map();
  const open = (item) => {
    into = [];
    texts.set(item, into);
  };
  for (const l of lines2) {
    const h2 = !l.fenced && /^## (.+?)\s*$/.exec(l.text);
    const h3 = !l.fenced && /^### (.+?)\s*$/.exec(l.text);
    if (h2) {
      milestone = into = null;
      const m = /^(\S+)\. (.+)$/.exec(h2[1]);
      if (h2[1] === "Sequence") section = "sequence";
      else if (m && ids.milestone.test(m[1])) {
        section = "milestone";
        const { guid } = parseId(m[1]);
        milestone = { id: m[1], ...guid ? { guid } : {}, title: m[2], summary: "", phases: [] };
        roadmap.milestones.push(milestone);
        open(milestone);
      } else {
        bad.add(l.n, `unexpected section "${h2[1]}" — expected Sequence or "${forms.milestone}. Title"`);
        section = "wrong";
      }
    } else if (h3) {
      into = null;
      const m = /^(\S+) (.+)$/.exec(h3[1]);
      if (section === "wrong") continue;
      if (section !== "milestone" || !m || !ids.phase.test(m[1])) {
        bad.add(l.n, `unexpected heading "${h3[1]}" — expected "${forms.phase} Title" inside a milestone`);
        continue;
      }
      const { guid } = parseId(m[1]);
      const phase = { id: m[1], ...guid ? { guid } : {}, milestoneId: milestone.id, title: m[2] };
      milestone.phases.push(phase);
      open(phase);
    } else if (section === "sequence") {
      if (l.text.trim() === "" || l.text.startsWith(">")) continue;
      const m = /^\d+\. (\S+)$/.exec(l.text.trim());
      if (m) roadmap.sequence.push(m[1]);
      else bad.add(l.n, `Sequence lines must be "<n>. ${forms.phase}"`);
    } else into?.push(l);
  }
  for (const m of roadmap.milestones) {
    m.summary = summaryOf(m, texts.get(m), bad);
    for (const p of m.phases) {
      const { values, body } = itemFields(p.id, texts.get(p), PHASE_FIELDS, bad, ["Goal", "Not in scope"]);
      Object.assign(p, values, { body });
    }
  }
  bad.done(validateRoadmap$1(roadmap));
  return roadmap;
}
function summaryOf(milestone, lines2, bad) {
  const first = lines2.findIndex((l) => l.text.trim() !== "");
  const own = first === -1 || lines2[first].fenced ? null : /^Guid: *(\S*)\s*$/.exec(lines2[first].text);
  if (own) {
    if (milestone.guid) bad.add(lines2[first].n, `${milestone.id} has its guid in its id: delete its "Guid:" line`);
    else if (!isGuid(own[1])) bad.add(lines2[first].n, `${milestone.id} Guid "${own[1]}" is not one --new-id makes`);
    else milestone.guid = own[1];
    lines2 = lines2.slice(first + 1);
  }
  return trimBlank(lines2.map((l) => l.text));
}
function validateRoadmap$1(roadmap) {
  const problems = [];
  for (const m of roadmap.milestones) {
    if (m.phases.length === 0) problems.push(`${m.id} has no open phase — add one, or close the milestone with a row in the log`);
    if (!m.summary) problems.push(`${m.id} has no summary paragraph`);
    if (!m.guid) problems.push(`${m.id} has no "Guid: <guid>" line under its heading (--new-id milestone makes one)`);
    for (const p of m.phases) {
      const { older: older2, milestone } = parseId(p.id);
      if (older2 ? milestone !== m.id : m.guid && milestone !== m.guid)
        problems.push(`${p.id} sits under ${m.id}, which is another milestone than its id names (--renumber gives it the right one)`);
      problems.push(...missingFields(p, ["Kind", "Area", "Goal"]));
    }
  }
  const openIds = new Set(roadmap.milestones.flatMap((m) => m.phases.map((p) => p.id)));
  const inSequence = /* @__PURE__ */ new Set();
  for (const id of roadmap.sequence) {
    if (!openIds.has(id)) problems.push(`${id} is in Sequence but is not an open phase`);
    if (inSequence.has(id)) problems.push(`${id} appears twice in Sequence`);
    inSequence.add(id);
  }
  for (const id of openIds) if (!inSequence.has(id)) problems.push(`${id} is open but missing from Sequence`);
  return problems;
}
function parseTodos(markdown, { file = "TODO.md" } = {}) {
  const lines2 = scan(markdown);
  const bad = collector(file);
  refuseOlder(markdown, bad);
  const reviewedAt = headerDate(lines2, bad);
  const { prefix, areas, sources } = settingsOf(markdown, ["prefix", "areas", "sources"], bad);
  const ids = idPatterns(prefix);
  const list = { reviewedAt, prefix, areas, sources, todos: [] };
  const texts = [];
  let into = null;
  for (const l of lines2) {
    const h2 = !l.fenced && /^## (.+?)\s*$/.exec(l.text);
    if (!h2) {
      into?.push(l);
      continue;
    }
    into = null;
    const m = /^(\S+) (.+)$/.exec(h2[1]);
    if (!m || !ids.todo.test(m[1])) {
      bad.add(l.n, `heading "${h2[1]}" is not "${idForms(prefix).todo} Title"`);
      continue;
    }
    const { guid } = parseId(m[1]);
    list.todos.push({ id: m[1], ...guid ? { guid } : {}, title: m[2] });
    texts.push(into = []);
  }
  list.todos.forEach((todo, i) => {
    const { values, body } = itemFields(todo.id, texts[i], TODO_FIELDS, bad);
    Object.assign(todo, values, { body });
  });
  bad.done(validateTodos$1(list));
  return list;
}
function validateTodos$1(list) {
  return list.todos.flatMap((t) => missingFields(t, ["Kind", "Area", "Source", "Added"]));
}
const OUTCOMES = ["completed", "promoted", "dropped"];
const LOG_COLUMNS = ["ID", "Title", "Outcome", "Date", "Reference", "Note"];
function parseLog(markdown, { file = "COMPLETED.md", prefix } = {}) {
  const ids = idPatterns(prefix);
  const lines2 = scan(markdown);
  const bad = collector(file);
  const log2 = { reviewedAt: headerDate(lines2, bad), oldIds: [], rows: [] };
  let sawHeader = false;
  for (const l of lines2) {
    if (l.fenced) continue;
    const old = /^Old ids end at:(.*)$/.exec(l.text);
    if (old) {
      if (log2.oldIds.length > 0) bad.add(l.n, 'a second "Old ids end at:" line');
      for (const id of old[1].split(",").map((s) => s.trim())) {
        if (ids.item.test(id) && parseId(id).older) log2.oldIds.push(id);
        else bad.add(l.n, `Old ids end at "${id}", which is no counted id of a TODO or a phase (${prefix}-12, ${prefix}-X3, ${prefix}-M2.4)`);
      }
      continue;
    }
    const cells = tableCells(l.text);
    if (!cells) continue;
    if (cells.length !== LOG_COLUMNS.length) {
      bad.add(l.n, `a row needs ${LOG_COLUMNS.length} cells: ${LOG_COLUMNS.join(", ")}`);
      continue;
    }
    if (!sawHeader) {
      sawHeader = true;
      if (cells.join() !== LOG_COLUMNS.join()) bad.add(l.n, `the table's columns must be ${LOG_COLUMNS.join(", ")}`);
      continue;
    }
    log2.rows.push(logRow(cells, ids, (message) => bad.add(l.n, message)));
  }
  if (!sawHeader) bad.add(1, `missing the table: | ${LOG_COLUMNS.join(" | ")} |`);
  bad.done();
  return log2;
}
function logRow([id, title, outcome, date, reference, note], ids, add) {
  if (!ids.any.test(id)) add(`"${id}" is not an id of ${ids.prefix}`);
  if (value(title) === void 0) add(`${id} has no title`);
  if (!OUTCOMES.includes(outcome)) add(`${id} outcome "${outcome}" is not one of ${OUTCOMES.join(" | ")}`);
  if (!isDay(date)) add(`${id} date "${date}" is not a day, as YYYY-MM-DD`);
  const named = (value(reference) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const became = named.filter((n) => ids.any.test(n));
  if (outcome === "promoted" && became.length !== 1) add(`${id} is promoted: its Reference names the one id it became`);
  if (outcome !== "promoted" && became.length > 0) add(`${id} is ${outcome}, and its Reference names ${became[0]}: only a promoted item becomes another`);
  const row = { id, title, outcome, date, reference: named.filter((n) => !became.includes(n)) };
  if (outcome === "promoted" && became[0]) row.became = became[0];
  if (value(note)) row.note = value(note);
  const counted = parseId(id)?.kind === "milestone" ? /\bGuid: ([0-9a-z]+)$/.exec(note)?.[1] : void 0;
  const guid = parseId(id)?.guid ?? (counted && isGuid(counted) ? counted : void 0);
  if (guid) row.guid = guid;
  return row;
}
function sectionText(markdown, title) {
  const lines2 = sectionLines(scan(markdown), title);
  return lines2 === null ? null : lines2.map((l) => l.text).join("\n");
}
function sectionLines(lines2, title) {
  const start = lines2.findIndex((l) => !l.fenced && new RegExp(`^## (?:\\d+\\. )?${title}\\s*$`).test(l.text));
  if (start === -1) return null;
  const rest = lines2.slice(start + 1);
  const end = rest.findIndex((l) => !l.fenced && l.text.startsWith("## "));
  return end === -1 ? rest : rest.slice(0, end);
}
function parseStackSummary(markdown, { file: ARCH_FILE = "ARCHITECTURE.md" } = {}) {
  const lines2 = scan(markdown);
  const bad = collector(ARCH_FILE);
  const summary = { reviewedAt: headerDate(lines2, bad), areas: [], items: [] };
  const section = sectionLines(lines2, "Stack summary");
  if (!section) {
    bad.add(1, 'missing "## Stack summary" section');
    bad.done();
  }
  let area = null;
  let sawHeader = false;
  for (const l of section) {
    if (l.fenced) continue;
    const h3 = /^### (.+?)\s*$/.exec(l.text);
    if (h3) {
      area = h3[1];
      sawHeader = false;
      summary.areas.push(area);
      continue;
    }
    const cells = tableCells(l.text);
    if (!cells) continue;
    if (!area) {
      bad.add(l.n, 'table row before the first "### <Area>" heading');
      continue;
    }
    if (!sawHeader) {
      sawHeader = true;
      continue;
    }
    if (cells.length !== 4) {
      bad.add(l.n, "Stack summary rows need 4 cells: Item, Status, Note, Ref");
      continue;
    }
    const [item, status, note, ref] = cells;
    if (status !== "current" && status !== "planned") bad.add(l.n, `status "${status}" is not current | planned`);
    if (!item) bad.add(l.n, "empty Item cell");
    const row = { area, item, planned: status === "planned" };
    if (value(note)) row.note = value(note);
    if (value(ref)) row.ref = value(ref);
    summary.items.push(row);
  }
  if (summary.items.length === 0) bad.add(1, "Stack summary has no rows");
  bad.done();
  return summary;
}
function parsePlannedMigrations(markdown, { file: ARCH_FILE = "ARCHITECTURE.md", prefix } = {}) {
  const phase = idPatterns(prefix).phase;
  const bad = collector(ARCH_FILE);
  const section = sectionLines(scan(markdown), "Planned migrations");
  if (!section) {
    bad.add(1, 'missing "## Planned migrations" section');
    bad.done();
  }
  const ids = [];
  for (const l of section) {
    if (l.fenced || !l.text.startsWith("- ")) continue;
    const m = /^- \*\*(\S+) /.exec(l.text);
    if (m && phase.test(m[1])) ids.push(m[1]);
    else bad.add(l.n, `Planned migrations bullets must start "- **${idForms(prefix).phase} Title**"`);
  }
  bad.done();
  return ids;
}
const DOCUMENTS_DIR = "docs";
const TO_REVIEW_DIR = "docs/to-review";
const inToReview = (file) => file.startsWith(`${TO_REVIEW_DIR}/`);
const DOCUMENTS = [
  { key: "about", file: "ABOUT.md", holds: "what the repository is, who it is for, its state, and where each document is" },
  { key: "skills", file: "SKILLS.md", holds: "the agent skills the repository keeps" },
  { key: "architecture", file: "ARCHITECTURE.md", audit: "architecture", holds: "how it is built: layout, stack, running, deployment, planned migrations" },
  { key: "roadmap", file: "ROADMAP.md", audit: "roadmap", holds: "planned work: milestones, phases and their order" },
  { key: "features", file: "FEATURES.md", holds: "what the product does, one section per feature" },
  { key: "todo", file: "TODO.md", audit: "todo", holds: "ideas, small items and known problems, each with its workaround" },
  { key: "completed", file: "COMPLETED.md", audit: "completed", holds: "the log: every item that was completed, promoted or dropped" },
  { key: "setup", file: "SETUP.md", holds: "how to install, configure, run, test, build and release it" }
];
const PLACEHOLDER_REASON = "> **Not generated yet.**";
const PLACEHOLDER_TO_FILL = "> **To fill:**";
const logBeside = (roadmap) => `${roadmap.slice(0, roadmap.lastIndexOf("/") + 1)}COMPLETED.md`;
function documentPaths(settings) {
  const own = settings?.areas?.audit ?? {};
  const audit = { ...own, completed: own.completed ?? (own.roadmap && logBeside(own.roadmap)) };
  return DOCUMENTS.map((doc) => ({ ...doc, path: doc.audit && audit[doc.audit] || `${DOCUMENTS_DIR}/${doc.file}` }));
}
function parsePlaceholders(markdown, label = "document") {
  const lines2 = markdown.split("\n");
  const placeholders = [];
  const problems = [];
  let fence;
  lines2.forEach((text, i) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(text)?.[1];
    if (marker && (!fence || marker[0] === fence[0] && marker.length >= fence.length)) {
      fence = fence ? void 0 : marker;
      return;
    }
    if (fence) return;
    if (text.startsWith(PLACEHOLDER_REASON)) {
      const reason = text.slice(PLACEHOLDER_REASON.length).trim();
      const next = lines2[i + 1] ?? "";
      const toFill = next.startsWith(PLACEHOLDER_TO_FILL) ? next.slice(PLACEHOLDER_TO_FILL.length).trim() : "";
      if (!reason) problems.push(`${label}:${i + 1}: a placeholder with no reason after "Not generated yet."`);
      if (!next.startsWith(PLACEHOLDER_TO_FILL)) problems.push(`${label}:${i + 1}: a placeholder with no "To fill:" line after its reason`);
      else if (!toFill) problems.push(`${label}:${i + 2}: a placeholder whose "To fill:" line is empty`);
      placeholders.push({ line: i + 1, reason, toFill });
    } else if (text.startsWith(PLACEHOLDER_TO_FILL) && !(lines2[i - 1] ?? "").startsWith(PLACEHOLDER_REASON))
      problems.push(`${label}:${i + 1}: a "To fill:" line with no "Not generated yet." line before it`);
  });
  return { placeholders, problems };
}
const ABOUT_DEFAULTS = { skillsDir: ".agents/skills", skillLinks: [".claude/skills"], checkScript: "workspace:check" };
const AUDIT_DEFAULTS = { specDirs: ["docs/specs", "docs/plans"], reviews: "docs/reviews" };
const isRepoDir = (dir) => typeof dir === "string" && dir !== "" && !dir.startsWith("/") && dir.split("/").every((s) => s !== "" && s !== "." && s !== "..");
function skillLinksProblems(skillsDir, skillLinks, at = "settings.areas.about") {
  if (!isRepoDir(skillsDir)) return [`${at}.skillsDir ${JSON.stringify(skillsDir)} is not a repository-relative directory`];
  if (!Array.isArray(skillLinks)) return [`${at}.skillLinks is not a list of directories`];
  const problems = [];
  const seen = /* @__PURE__ */ new Set();
  skillLinks.forEach((dir, i) => {
    const where = `${at}.skillLinks[${i}] ${JSON.stringify(dir)}`;
    if (!isRepoDir(dir)) problems.push(`${where} is not a repository-relative directory`);
    else if (dir === skillsDir) problems.push(`${where} is the skills directory itself`);
    else if (dir.startsWith(`${skillsDir}/`)) problems.push(`${where} is inside the skills directory ${skillsDir}`);
    else if (seen.has(dir)) problems.push(`${where} repeats`);
    seen.add(dir);
  });
  return problems;
}
function aboutSettings(about) {
  const settings = { ...ABOUT_DEFAULTS, ...about };
  const problems = skillLinksProblems(settings.skillsDir, settings.skillLinks);
  if (problems.length > 0) throw new Error(`wayfinder: ${problems.join("; ")}`);
  return settings;
}
Object.fromEntries(Object.values(SETTINGS).map(({ older: older2, line }) => [older2, line]));
function placeholderProblems(value2, at) {
  if (value2 === null || typeof value2 !== "object" || Array.isArray(value2)) return [`${at} is not { reason, toFill }`];
  const problems = [];
  for (const key of ["reason", "toFill"])
    if (typeof value2[key] !== "string" || value2[key].trim() === "") problems.push(`${at}.${key} is not a non-empty sentence`);
  for (const key of Object.keys(value2))
    if (key !== "reason" && key !== "toFill") problems.push(`${at}.${key} is not a placeholder field (reason, toFill)`);
  return problems;
}
function isPlaceholderArea(area, at) {
  if (area?.placeholder === void 0) return false;
  const problems = placeholderProblems(area.placeholder, `${at}.placeholder`);
  const extra = Object.keys(area).filter((key) => !["placeholder", "title", "description"].includes(key));
  if (extra.length > 0) problems.push(`${at} is a placeholder, so it takes no ${extra.join(", ")} (only title and description)`);
  if (problems.length > 0) throw new Error(`wayfinder: ${problems.join("; ")}`);
  return true;
}
function configFolder(config) {
  if (typeof config !== "string") return void 0;
  const parts = config.split("/").filter((p) => p !== "" && p !== ".");
  return parts.length >= 3 && parts[parts.length - 2] === "src" ? parts.slice(0, -2).join("/") : void 0;
}
const quoted = (text) => /^[\w./@-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\\''")}'`;
const AGENT_SKILL_DIRS = [".agents/skills", ".claude/skills", ".opencode/skills"];
const KIT_SOURCE_SKILLS = "skills";
const REPOSITORY_SKILLS_HEADING = "## Repository skills";
const COLLECTION_HEADING = "## Wayfinder skills collection";
function headerProblems(markdown, label, today2, { reviewed: dated2 = true } = {}) {
  const problems = [];
  const body = bodyOf(markdown, label, problems);
  const lines2 = body.split("\n");
  const first = lines2.findIndex((l) => l.trim() !== "");
  if (first === -1 || !/^# \S/.test(lines2[first])) problems.push(`${label}: does not open with a "# " title`);
  if (!dated2) return problems;
  const reviewed = reviewedIn(lines2);
  if (!reviewed) problems.push(`${label}: no "Reviewed:" line before its first section`);
  else {
    const value2 = reviewed[1].trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value2) || Number.isNaN(Date.parse(value2))) problems.push(`${label}: Reviewed: ${value2 || "(empty)"} is not a date`);
    else if (value2 > today2) problems.push(`${label}: Reviewed: ${value2} is in the future (today is ${today2})`);
  }
  return problems;
}
function reviewedIn(lines2) {
  const sectionAt = lines2.findIndex((l) => l.startsWith("## "));
  const header = sectionAt === -1 ? lines2 : lines2.slice(0, sectionAt);
  return header.map((l) => /^Reviewed:\s*(.*)$/.exec(l)).find(Boolean);
}
function inFormat(markdown) {
  const lines2 = markdown.split("\n");
  const sectionAt = lines2.findIndex((l) => l.startsWith("## "));
  return lines2.slice(0, sectionAt === -1 ? void 0 : sectionAt).some((l) => /^(Reviewed|Prefix):/.test(l));
}
function bodyOf(markdown, label, problems) {
  try {
    return parseFrontMatter(markdown, label).body;
  } catch (error) {
    problems.push(error.message);
    return markdown;
  }
}
function isPlaceholderFile(markdown) {
  const body = (() => {
    try {
      return parseFrontMatter(markdown).body;
    } catch {
      return markdown;
    }
  })();
  const { placeholders } = parsePlaceholders(body);
  if (placeholders.length !== 1) return false;
  return !body.split("\n").some((l) => l.startsWith("## "));
}
function listedSkills(markdown, heading2) {
  const lines2 = markdown.split("\n");
  const start = lines2.findIndex((l) => l.trim() === heading2);
  if (start === -1) return void 0;
  const names = [];
  for (const line of lines2.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    const m = /^\|\s*`([^`]+)`\s*\|/.exec(line);
    if (m) names.push(m[1]);
  }
  return names;
}
function sectionRows(markdown, heading2) {
  const lines2 = markdown.split("\n");
  const start = lines2.findIndex((l) => l.trim() === heading2);
  if (start === -1) return [];
  const rows2 = [];
  for (const line of lines2.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    const m = /^\|\s*`([^`]+)`\s*\|/.exec(line);
    if (!m) continue;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    rows2.push({ name: m[1], last: cells.at(-1) ?? "" });
  }
  return rows2;
}
function repositoryRulesProblems(markdown, collection, label) {
  const problems = [];
  const from = path.posix.dirname(label);
  for (const row of sectionRows(markdown, COLLECTION_HEADING)) {
    const skill = collection.find((s) => s.name === row.name);
    if (!skill?.path) continue;
    const file = `${skill.path}/REPOSITORY.md`;
    const expected = path.posix.relative(from, file);
    const target = /\]\(([^)\s#]+)/.exec(row.last)?.[1];
    const reaches = target !== void 0 && path.posix.normalize(path.posix.join(from, target)) === file;
    if (skill.repositoryRules && !reaches)
      problems.push(`${label}: ${COLLECTION_HEADING.slice(3)} row ${row.name} does not link its rules, ${file}: write [REPOSITORY.md](${expected}) in its last cell`);
    else if (!skill.repositoryRules && target !== void 0 && /REPOSITORY\.md$/.test(target))
      problems.push(`${label}: ${COLLECTION_HEADING.slice(3)} row ${row.name} links ${target}, but ${file} does not exist: write — in its last cell`);
  }
  return problems;
}
function vendorSkillNames(root) {
  const lock = path.join(root, "skills-lock.json");
  if (!existsSync(lock)) return [];
  try {
    return Object.keys(JSON.parse(readFileSync(lock, "utf8")).skills ?? {}).sort();
  } catch {
    return [];
  }
}
function isKitRepository(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).name === KIT_NAME;
  } catch {
    return false;
  }
}
function skillInventory({ root, settings, kitNames = KIT_SKILL_NAMES, kitRepository = isKitRepository(root), leftOut = [] } = {}) {
  const { skillsDir, skillLinks } = aboutSettings(settings?.areas?.about ?? {});
  const dirs = [.../* @__PURE__ */ new Set([...kitRepository ? [KIT_SOURCE_SKILLS] : [], skillsDir, ...skillLinks, ...AGENT_SKILL_DIRS])];
  const vendorNames = vendorSkillNames(root);
  const realRoot = realpathSync(root);
  const seen = /* @__PURE__ */ new Set();
  const own = [];
  const collection = [];
  const vendor = /* @__PURE__ */ new Set();
  const outside = [];
  for (const dir of dirs) {
    const at = path.join(root, dir);
    if (!existsSync(at)) continue;
    for (const entry of readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const skillDir = path.join(at, entry.name);
      let real;
      try {
        real = realpathSync(skillDir);
        if (!statSync(real).isDirectory() || !existsSync(path.join(real, "SKILL.md"))) continue;
      } catch {
        continue;
      }
      const rel = path.relative(realRoot, real);
      if (rel.startsWith("..") || path.isAbsolute(rel)) {
        outside.push(`${dir}/${entry.name}`);
        continue;
      }
      if (seen.has(real)) continue;
      seen.add(real);
      if (vendorNames.includes(entry.name)) {
        vendor.add(entry.name);
        continue;
      }
      let data = {};
      try {
        data = parseFrontMatter(readFileSync(path.join(real, "SKILL.md"), "utf8")).data;
      } catch {
      }
      const skill = {
        name: typeof data.name === "string" ? data.name : entry.name,
        dir: entry.name,
        description: typeof data.description === "string" ? data.description.trim() : "",
        path: rel.split(path.sep).join("/"),
        repositoryRules: existsSync(path.join(real, "REPOSITORY.md"))
      };
      (!kitRepository && kitNames.includes(entry.name) ? collection : own).push(skill);
    }
  }
  for (const file of leftOut) {
    const [, dir, name] = /^(.+)\/([^/]+)\/SKILL\.md$/.exec(file) ?? [];
    if (!name || dir !== (kitRepository ? KIT_SOURCE_SKILLS : skillsDir) || vendorNames.includes(name)) continue;
    const at = `${dir}/${name}`;
    const skill = { name, dir: name, description: "(left out of this checkout)", path: at, repositoryRules: leftOut.includes(`${at}/REPOSITORY.md`) };
    (!kitRepository && kitNames.includes(name) ? collection : own).push(skill);
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  return { own: own.sort(byName), collection: collection.sort(byName), vendor: [...vendor].sort(), outside: outside.sort(), kitRepository };
}
function skillsProblems(markdown, inventory, label = "SKILLS.md") {
  const problems = [];
  const total = inventory.own.length + inventory.collection.length;
  if (isPlaceholderFile(markdown)) {
    if (total > 0) problems.push(`${label}: is a placeholder, but the repository keeps ${total} skill(s); list them`);
    return problems;
  }
  const compare = (heading2, expected, what) => {
    const listed = listedSkills(markdown, heading2);
    if (listed === void 0) {
      if (expected.length > 0) problems.push(`${label}: no "${heading2}" section, but the repository has ${expected.length} ${what}`);
      return;
    }
    const names = expected.map((s) => s.name);
    for (const name of names.filter((n) => !listed.includes(n))) problems.push(`${label}: ${heading2.slice(3)} does not list ${name}`);
    for (const name of listed.filter((n) => !names.includes(n))) problems.push(`${label}: ${heading2.slice(3)} lists ${name}, which is not one of its ${what}`);
    const dupes = listed.filter((n, i) => listed.indexOf(n) !== i);
    for (const name of new Set(dupes)) problems.push(`${label}: ${heading2.slice(3)} lists ${name} twice`);
  };
  compare(REPOSITORY_SKILLS_HEADING, inventory.own, "skills of its own");
  if (inventory.kitRepository) {
    if (listedSkills(markdown, COLLECTION_HEADING) !== void 0)
      problems.push(`${label}: the kit's own repository has no "${COLLECTION_HEADING.slice(3)}" section; its skills are the repository's own`);
  } else {
    compare(COLLECTION_HEADING, inventory.collection, "installed kit skills");
    problems.push(...repositoryRulesProblems(markdown, inventory.collection, label));
  }
  return problems;
}
function checkDocuments({ root, settings, today: today2, kitNames, kitRepository = isKitRepository(root), paths = documentPaths(settings), required = true, dated: dated2 = [], leftOut, exists = (file) => existsSync(path.join(root, file)), read = (file) => readFileSync(path.join(root, file), "utf8") }) {
  const problems = [];
  const missing = [];
  const foreign = [];
  const placeholders = [];
  let present = 0;
  let placeholderFiles = 0;
  for (const doc of paths) {
    if (!exists(doc.path)) {
      if (!required) missing.push(doc.path);
      else problems.push(`fatal: ${doc.path} does not exist (the ${doc.key} document; the document-repo skill writes it)`);
      continue;
    }
    const markdown = read(doc.path);
    if (!required && !inFormat(markdown)) {
      foreign.push(doc.path);
      continue;
    }
    present += 1;
    problems.push(...headerProblems(markdown, doc.path, today2, { reviewed: !dated2.includes(doc.key) }));
    const found = parsePlaceholders(markdown, doc.path);
    problems.push(...found.problems);
    placeholders.push(...found.placeholders.map((p) => ({ file: doc.path, ...p })));
    if (isPlaceholderFile(markdown)) placeholderFiles += 1;
    if (doc.key === "skills") problems.push(...skillsProblems(markdown, skillInventory({ root, settings, kitNames, kitRepository, leftOut }), doc.path));
  }
  const summary = `${present} of ${DOCUMENTS.length} documents, ${placeholderFiles} a placeholder file, ${placeholders.length} placeholder(s)`;
  const notes = [];
  if (foreign.length > 0) notes.push(`note: not in the format, so not checked: ${foreign.join(", ")} (document-repo brings a document into it)`);
  if (missing.length > 0) notes.push(`note: not written: ${missing.join(", ")} (document-repo writes them)`);
  return { problems, notes, placeholders, summary };
}
function describePlaceholder({ file, line, reason }) {
  return `placeholder: ${file}:${line} ${reason}`;
}
function describeInventory(inventory) {
  const out = [];
  const table = (heading2, skills, third, cell2) => {
    out.push(`${heading2} (${skills.length})`, "", `| Skill | When to use it (its description: write what it does from it) | ${third} |`, "| --- | --- | --- |");
    for (const s of skills) out.push(`| \`${s.name}\` | ${s.description.replace(/\|/g, "\\|").replace(/\s+/g, " ")} | ${cell2(s)} |`);
    out.push("");
  };
  table(REPOSITORY_SKILLS_HEADING, inventory.own, "Path", (s) => `\`${s.path}\``);
  if (!inventory.kitRepository) table(COLLECTION_HEADING, inventory.collection, "Repository rules", (s) => s.repositoryRules ? `[REPOSITORY.md](../${s.path}/REPOSITORY.md)` : "—");
  if (inventory.vendor.length > 0) out.push(`Not listed, a vendor's (skills-lock.json): ${inventory.vendor.join(", ")}`);
  if (inventory.outside.length > 0) out.push(`Not listed, outside the repository: ${inventory.outside.join(", ")}`);
  if (inventory.kitRepository) out.push(`The kit's own repository: ${KIT_SOURCE_SKILLS}/ is the Wayfinder skills collection's source, listed as the repository's own skills.`);
  return out.join("\n").trimEnd();
}
const BARE_ROADMAP = /^(?:M\d+(?:\.\d+)?|X\d+)$/;
const BARE_MILESTONE_OR_PHASE = /^M\d+(?:\.\d+)?$/;
const BARE_PHASE = /^M\d+\.\d+$/;
const BARE_MILESTONE = /^M\d+$/;
const BARE_TODO = /^#?(\d+)$/;
const FOREIGN = /^[A-Z][A-Z0-9]*-(?:M\d+(?:\.\d+)?|X\d+|\d+)$/;
function headingAnchor(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
}
function fencedLines(markdown) {
  const fenced = fences();
  return markdown.split("\n").map((text) => ({ text, fenced: fenced(text) }));
}
function rewriter(prefix) {
  const own = idPatterns(prefix);
  const tests = { roadmap: BARE_ROADMAP, "milestone-or-phase": BARE_MILESTONE_OR_PHASE, phase: BARE_PHASE, milestone: BARE_MILESTONE };
  const isOwn = (value2) => own.any.test(value2);
  return {
    id(value2, kinds) {
      for (const kind of kinds) {
        if (kind === "todo") {
          const m = BARE_TODO.exec(value2);
          if (m) return `${prefix}-${m[1]}`;
        } else if (tests[kind].test(value2)) return `${prefix}-${value2}`;
      }
      return null;
    },
    /** Why `value`, read where an id belongs, is left: another prefix, or not an id at all; null when it is already right. */
    note(value2) {
      if (isOwn(value2)) return null;
      if (FOREIGN.test(value2)) return `"${value2}" carries another prefix: left as it is`;
      return `"${value2}" is not an id: left as it is`;
    }
  };
}
function edit(markdown) {
  return { lines: markdown.split("\n"), changes: [], notes: [], headings: [] };
}
function finish(state) {
  return { text: state.lines.join("\n"), changes: state.changes, notes: state.notes, headings: state.headings };
}
function rewriteValue(state, ids, i, value2, kinds, where) {
  const to = ids.id(value2, kinds);
  if (to) {
    state.changes.push({ line: i + 1, from: value2, to, where });
    return to;
  }
  const note = ids.note(value2);
  if (note) state.notes.push({ line: i + 1, note: `${where}: ${note}` });
  return value2;
}
function rewriteList(state, ids, i, list, kinds, where) {
  return list.split(",").map((raw) => {
    const value2 = raw.trim();
    const to = ids.id(value2, kinds);
    if (!to) return raw;
    state.changes.push({ line: i + 1, from: value2, to, where });
    return raw.replace(value2, to);
  }).join(",");
}
function rewriteCell(text, index, rewrite) {
  const t = text.trimEnd();
  if (!t.trimStart().startsWith("|") || !t.endsWith("|")) return text;
  const parts = t.split(/(?<!\\)\|/);
  const cell2 = parts[index + 1];
  if (cell2 === void 0 || index + 1 >= parts.length - 1) return text;
  const value2 = cell2.trim();
  if (value2 === "") return text;
  const to = rewrite(value2);
  if (to === value2) return text;
  parts[index + 1] = cell2.replace(value2, to);
  return parts.join("|") + text.slice(t.length);
}
const isTableRow = (text) => /^\s*\|.*\|\s*$/.test(text);
const isSeparator = (text) => /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(text);
function prefixRoadmap(markdown, prefix) {
  const ids = rewriter(prefix);
  const state = edit(markdown);
  let section = null;
  let headerSeen = false;
  fencedLines(markdown).forEach(({ text, fenced }, i) => {
    if (fenced) return;
    const h2 = /^## (.+?)\s*$/.exec(text);
    if (h2) {
      headerSeen = false;
      const title = h2[1];
      if (title === "Sequence") section = "sequence";
      else if (title === "Completed") section = "completed";
      else if (title === "Outside the roadmap") section = "outside";
      else {
        const m = /^(\S+)\. (.+)$/.exec(title);
        section = m ? "milestone" : null;
        if (m) {
          const to = rewriteValue(state, ids, i, m[1], ["milestone"], "milestone heading");
          if (to !== m[1]) {
            state.lines[i] = `## ${to}. ${m[2]}`;
            state.headings.push({ from: headingAnchor(title), to: headingAnchor(`${to}. ${m[2]}`) });
          }
        }
      }
      return;
    }
    const h3 = /^### (\S+) (.+?)\s*$/.exec(text);
    if (h3) {
      if (section !== "milestone") return;
      const to = rewriteValue(state, ids, i, h3[1], ["phase"], "phase heading");
      if (to !== h3[1]) {
        state.lines[i] = `### ${to} ${h3[2]}`;
        state.headings.push({ from: headingAnchor(`${h3[1]} ${h3[2]}`), to: headingAnchor(`${to} ${h3[2]}`) });
      }
      return;
    }
    if (section === "sequence") {
      const m = /^(\s*\d+\.\s+)(\S+)(\s*)$/.exec(text);
      if (m) state.lines[i] = `${m[1]}${rewriteValue(state, ids, i, m[2], ["phase"], "Sequence")}${m[3]}`;
    } else if (section === "completed" || section === "outside") {
      if (!isTableRow(text) || isSeparator(text)) return;
      if (!headerSeen) {
        headerSeen = true;
        return;
      }
      const where = section === "completed" ? "Completed" : "Outside the roadmap";
      state.lines[i] = rewriteCell(text, 0, (value2) => rewriteValue(state, ids, i, value2, ["roadmap"], where));
    } else if (section === "milestone") {
      const m = /^(- \*\*(?:Depends on|Blocked by):\*\* ?)(.*)$/.exec(text);
      if (m) state.lines[i] = m[1] + rewriteList(state, ids, i, m[2], ["roadmap"], "Depends on");
    }
  });
  return finish(state);
}
function prefixTodos(markdown, prefix) {
  const ids = rewriter(prefix);
  const state = edit(markdown);
  fencedLines(markdown).forEach(({ text, fenced }, i) => {
    if (fenced) return;
    const h2 = /^## (\S+) (.+?)\s*$/.exec(text);
    if (!h2) return;
    const to = rewriteValue(state, ids, i, h2[1], ["todo"], "TODO heading");
    if (to !== h2[1]) {
      state.lines[i] = `## ${to} ${h2[2]}`;
      state.headings.push({ from: headingAnchor(`${h2[1]} ${h2[2]}`), to: headingAnchor(`${to} ${h2[2]}`) });
    }
  });
  return finish(state);
}
function prefixArchitecture(markdown, prefix) {
  const ids = rewriter(prefix);
  const state = edit(markdown);
  let section = null;
  let headerSeen = false;
  fencedLines(markdown).forEach(({ text, fenced }, i) => {
    if (fenced) return;
    const h2 = /^## (?:\d+\. )?(.+?)\s*$/.exec(text);
    if (h2) {
      section = h2[1] === "Stack summary" ? "stack" : h2[1] === "Planned migrations" ? "migrations" : null;
      return;
    }
    if (section === "stack") {
      if (/^### /.test(text)) headerSeen = false;
      if (!isTableRow(text) || isSeparator(text)) return;
      if (!headerSeen) {
        headerSeen = true;
        return;
      }
      state.lines[i] = rewriteCell(text, 3, (value2) => {
        const to = ids.id(value2, ["milestone-or-phase"]);
        if (!to) return value2;
        state.changes.push({ line: i + 1, from: value2, to, where: "Stack summary Ref" });
        return to;
      });
    } else if (section === "migrations") {
      const m = /^(- \*\*)(\S+)( .*)$/.exec(text);
      if (m) state.lines[i] = m[1] + rewriteValue(state, ids, i, m[2], ["phase"], "Planned migrations") + m[3];
    }
  });
  return finish(state);
}
function prefixMilestoneLine(markdown, prefix) {
  const ids = rewriter(prefix);
  const state = edit(markdown);
  const start = frontMatterEnd(state.lines);
  for (let i = start; i < state.lines.length; i += 1) {
    const text = state.lines[i];
    if (text.startsWith("## ")) break;
    const m = /^(\*\*(?:Item|Milestone):\*\* )(.+?)(\s*)$/.exec(text);
    if (m) state.lines[i] = m[1] + rewriteValue(state, ids, i, m[2], ["roadmap"], "Milestone line") + m[3];
  }
  return finish(state);
}
function frontMatterEnd(lines2) {
  if (lines2[0]?.trim() !== "---") return 0;
  const end = lines2.findIndex((l, i) => i > 0 && l.trim() === "---");
  return end === -1 ? 0 : end + 1;
}
function prefixFrontMatterList(markdown, prefix, key, kinds, where) {
  const ids = rewriter(prefix);
  const state = edit(markdown);
  const end = frontMatterEnd(state.lines);
  if (end === 0) return finish(state);
  const item = (i, raw) => {
    const m = /^(\s*)(['"]?)(.*?)\2(\s*)$/.exec(raw);
    const value2 = m[3];
    const to = rewriteValue(state, ids, i, value2, kinds, where);
    return to === value2 ? raw : `${m[1]}${m[2]}${to}${m[2]}${m[4]}`;
  };
  for (let i = 1; i < end - 1; i += 1) {
    const line = state.lines[i];
    const flow = new RegExp(`^(${key}:\\s*\\[)(.*)(\\]\\s*)$`).exec(line);
    if (flow) {
      state.lines[i] = flow[1] + flow[2].split(",").map((raw) => raw.trim() === "" ? raw : item(i, raw)).join(",") + flow[3];
      continue;
    }
    if (!new RegExp(`^${key}:\\s*$`).test(line)) continue;
    for (let j = i + 1; j < end - 1; j += 1) {
      const m = /^(\s*-\s+)(.*)$/.exec(state.lines[j]);
      if (!m) break;
      state.lines[j] = m[1] + item(j, m[2]).replace(/^\s*/, "");
    }
  }
  return finish(state);
}
function prefixReview(markdown, prefix) {
  return prefixFrontMatterList(markdown, prefix, "tracked", ["roadmap", "todo"], "tracked");
}
function prefixFeature(markdown, prefix) {
  return prefixFrontMatterList(markdown, prefix, "roadmap", ["roadmap"], "roadmap");
}
function proseOf(line) {
  return line.replace(/(`+)[^`]*?\1/g, (m) => " ".repeat(m.length)).replace(/\]\([^)]*\)/g, (m) => " ".repeat(m.length)).replace(/<?\b[a-z][a-z0-9+.-]*:\/\/[^\s>)]*/gi, (m) => " ".repeat(m.length));
}
const PROSE_ID = /(?<![\w./#-])(?:M\d+(?:\.\d+)?|X\d+)(?![\w-]|\.\d)|\bTODO #\d+\b/g;
function proseMentions(markdown) {
  const found = [];
  fencedLines(markdown).forEach(({ text, fenced }, i) => {
    if (fenced) return;
    for (const m of proseOf(text).matchAll(PROSE_ID)) found.push({ line: i + 1, text: m[0] });
  });
  return found;
}
function followAnchors(file, markdown, targets) {
  const state = edit(markdown);
  fencedLines(markdown).forEach(({ text, fenced }, i) => {
    if (fenced) return;
    state.lines[i] = text.replace(/(\]\(\s*<?)([^)\s>#]*)#([^)\s>]+)/g, (whole, open, href, fragment) => {
      const target = href === "" ? file : path.posix.normalize(path.posix.join(path.posix.dirname(file), href));
      const renamed = targets.get(target)?.find((h) => h.from === fragment);
      if (!renamed) return whole;
      state.changes.push({ line: i + 1, from: `#${fragment}`, to: `#${renamed.to}`, where: "anchor" });
      return `${open}${href}#${renamed.to}`;
    });
  });
  return finish(state);
}
function planIdPrefix({ audit, prefix, featuresDir, files, read }) {
  idPatterns(prefix);
  const { roadmap, todo, architecture } = audit;
  for (const file of [roadmap, todo].filter((f) => files.includes(f))) {
    const header = readSettings(read(file));
    if (header.written?.has("prefix") && header.prefix !== prefix)
      throw new Error(`wayfinder: ${file} has another "Prefix:" line than ${prefix}: correct the line, or pass its prefix with --prefix. Nothing changed`);
  }
  const specDirs = audit.specDirs ?? AUDIT_DEFAULTS.specDirs;
  const reviews = audit.reviews ?? AUDIT_DEFAULTS.reviews;
  const under2 = (dir, file) => file.startsWith(`${dir.replace(/\/$/, "")}/`);
  const rewriterOf = (file) => {
    if (file === roadmap) return prefixRoadmap;
    if (file === todo) return prefixTodos;
    if (file === architecture) return prefixArchitecture;
    if (under2(reviews, file)) return file.endsWith(".review.md") ? prefixReview : null;
    if (specDirs.some((dir) => under2(dir, file))) return prefixMilestoneLine;
    if (featuresDir && under2(featuresDir, file)) return prefixFeature;
    return null;
  };
  const results = /* @__PURE__ */ new Map();
  for (const file of files) {
    const rewrite = rewriterOf(file);
    const markdown = read(file);
    results.set(file, rewrite ? rewrite(markdown, prefix) : { text: markdown, changes: [], notes: [], headings: [] });
  }
  const targets = new Map([...results].filter(([, r]) => r.headings.length > 0).map(([file, r]) => [file, r.headings]));
  const out = [];
  const prose2 = [];
  for (const [file, result] of results) {
    const followed = targets.size > 0 ? followAnchors(file, result.text, targets) : { text: result.text, changes: [] };
    const changes = [...result.changes, ...followed.changes].sort((a, b) => a.line - b.line);
    if (file === roadmap || file === todo) {
      const header = readSettings(followed.text);
      if (header.at === void 0) result.notes.push({ line: 1, note: `no "Reviewed:" line, beside which "Prefix: ${prefix}" goes` });
      else if (!header.written.has("prefix")) {
        changes.unshift({ line: header.at, from: "", to: `Prefix: ${prefix}`, where: "setting" });
        followed.text = withSetting(followed.text, "Prefix", prefix);
      }
    }
    for (const m of proseMentions(followed.text)) prose2.push({ file, ...m });
    if (changes.length > 0 || result.notes.length > 0) out.push({ file, changes, notes: result.notes, text: followed.text });
  }
  out.sort((a, b) => a.file < b.file ? -1 : 1);
  return { prefix, files: out, prose: prose2 };
}
function describeIdPrefix(plan, { written = false, listProse = false } = {}) {
  const isId = (c) => c.where !== "anchor" && c.where !== "setting";
  const changed = plan.files.filter((f) => f.changes.length > 0);
  const lineCount = (f) => new Set(f.changes.filter((c) => c.where !== "setting").map((c) => c.line)).size;
  const ids = changed.reduce((n, f) => n + f.changes.filter(isId).length, 0);
  const anchors2 = changed.reduce((n, f) => n + f.changes.filter((c) => c.where === "anchor").length, 0);
  const lines2 = changed.reduce((n, f) => n + lineCount(f), 0);
  const out = [`add-id-prefix ${plan.prefix} — ${written ? "rewrote" : "would rewrite (dry run; --write rewrites)"}`, ""];
  for (const f of changed) {
    const own = f.changes.filter(isId).length;
    const followed = f.changes.filter((c) => c.where === "anchor").length;
    const setting = f.changes.some((c) => c.where === "setting") ? ", and its Prefix line" : "";
    out.push(`  ${f.file}: ${own} id${own === 1 ? "" : "s"}${followed ? `, ${followed} anchor${followed === 1 ? "" : "s"}` : ""} on ${lineCount(f)} line${lineCount(f) === 1 ? "" : "s"}${setting}`);
  }
  if (changed.length > 0) out.push("");
  out.push(`total: ${ids} ids and ${anchors2} anchors on ${lines2} lines in ${changed.length} files`);
  const notes = plan.files.flatMap((f) => f.notes.map((n) => `  ${f.file}:${n.line}: ${n.note}`));
  if (notes.length > 0) out.push("", `left for a person (${notes.length}):`, ...notes);
  const proseFiles = new Set(plan.prose.map((p) => p.file));
  const proseLines = new Set(plan.prose.map((p) => `${p.file}:${p.line}`));
  out.push(
    "",
    `prose: ${plan.prose.length} mentions that read like a bare id on ${proseLines.size} lines in ${proseFiles.size} files, never rewritten (no check reads prose)${listProse ? ":" : "; --prose lists them"}`
  );
  if (listProse) for (const p of plan.prose) out.push(`  ${p.file}:${p.line}: ${p.text}`);
  return out.join("\n");
}
function runAddIdPrefix(repo, argv) {
  const { root, settings, paths, specDirs, read, exists, files: listed } = repo;
  const audit = { ...settings?.areas?.audit, ...paths, specDirs };
  const at = argv.indexOf("--prefix");
  const inHeader = () => [audit.roadmap, audit.todo].map((file) => exists(file) ? readSettings(read(file)).prefix : void 0).find(Boolean);
  const prefix = at === -1 ? inHeader() : argv[at + 1];
  if (prefix === void 0) throw new Error('wayfinder: no prefix: pass --prefix <P> (the roadmap and the TODO list have no "Prefix:" line yet)');
  const ignore = audit.ignore ?? [];
  const files = listed().filter((f) => f.endsWith(".md") && !f.includes("node_modules/") && !inToReview(f) && !ignore.some((p) => f.startsWith(p)));
  const directory = settings?.areas?.features?.directory;
  const plan = planIdPrefix({ audit, prefix, featuresDir: typeof directory === "string" ? directory : void 0, files, read });
  const write2 = argv.includes("--write");
  if (write2 && repo.hosted) throw new Error("wayfinder: this is a hosted folder: run add-id-prefix --write in the repository it hosts");
  if (write2) {
    for (const f of plan.files) if (f.changes.length > 0) writeFileSync(path.join(root, f.file), f.text);
  }
  return describeIdPrefix(plan, { written: write2, listProse: argv.includes("--prose") });
}
const FEATURE_SECTIONS = ["Why it exists", "What the user wants from it", "What using it is like"];
const OLD_SECTIONS = ["What it does", "Edges"];
const CODE_EXTENSIONS = "md|ts|tsx|mts|cts|js|jsx|mjs|cjs|json|jsonc|ya?ml|toml|css|scss|sass|less|html|vue|svelte|py|rb|go|rs|java|kt|swift|cs|php|sql|sh|bash|env|lock|tgz";
const EXTENSION = new RegExp(`\\.(?:${CODE_EXTENSIONS})$`);
const BARE_FILE = new RegExp(`(?<![\\w/.-])[a-z_][\\w-]*\\.(?:${CODE_EXTENSIONS})(?![\\w-])`, "g");
const BARE_PATH = new RegExp(`(?<![\\w/.:-])\\.{0,2}/?[\\w.-]+/(?:[\\w.-]+/)+[\\w.-]*|(?<![\\w/.:-])[\\w.-]+/[\\w-]+\\.(?:${CODE_EXTENSIONS})(?![\\w-])`, "g");
const EXIT_CODE = /\bexit (?:code|status)(?:e?s)?\b|\bexits? (?:with )?\d+\b/gi;
function proseRows(text) {
  const lines2 = text.split("\n");
  let start = 0;
  if (lines2[0] === "---") {
    const end = lines2.indexOf("---", 1);
    if (end > 0) start = end + 1;
  }
  const rows2 = [];
  let fence;
  for (let i = start; i < lines2.length; i += 1) {
    const line = lines2[i];
    const opener = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (opener && opener[1][0] === fence[0] && opener[1].length >= fence.length) fence = void 0;
      continue;
    }
    if (opener) {
      fence = opener[1];
      continue;
    }
    rows2.push({ line: i + 1, text: line });
  }
  return rows2;
}
function withoutTargets(line) {
  return line.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[a-z][\w+.-]*:[^>\s]*>/gi, "").replace(/\b[a-z][\w+.-]*:\/\/\S+/gi, "");
}
function codeSpans(line) {
  const spans = [];
  const rest = line.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_, _ticks, code) => {
    spans.push(code.trim());
    return " ";
  });
  return { spans, rest };
}
function spanSign(code) {
  if (code === "" || /\s/.test(code)) return void 0;
  if (/^[a-z][\w+.-]*:\/\//i.test(code)) return void 0;
  if (/[\w.-]\/|\/[\w.-]/.test(code) || EXTENSION.test(code)) return "path";
  if (/^[A-Za-z_$][\w$.]*\(.*\)$/.test(code)) return "code name";
  if (/^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/.test(code)) return "code name";
  if (/^[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*$/.test(code)) return "code name";
  if (/^[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+$/.test(code)) return "code name";
  if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(code)) return "code name";
  return void 0;
}
function rowSigns(file, { line, text }) {
  const signs = [];
  const { spans, rest } = codeSpans(withoutTargets(text));
  for (const code of spans) {
    const sign = spanSign(code);
    if (sign) signs.push({ file, line, sign, text: `\`${code}\`` });
  }
  const seen = /* @__PURE__ */ new Set();
  for (const pattern of [BARE_PATH, BARE_FILE]) {
    for (const match of rest.matchAll(pattern)) {
      const word = match[0].replace(/[.,;:]+$/, "");
      if ([...seen].some((s) => s.includes(word))) continue;
      seen.add(word);
      signs.push({ file, line, sign: "path", text: word });
    }
  }
  for (const match of rest.matchAll(EXIT_CODE)) signs.push({ file, line, sign: "exit code", text: match[0] });
  return signs;
}
function heading(text) {
  const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(text);
  return m ? { level: m[1].length, title: m[2] } : void 0;
}
function featureVoiceSigns(file, text) {
  const rows2 = proseRows(text);
  const signs = [];
  const found = /* @__PURE__ */ new Map();
  for (const row of rows2) {
    const h = heading(row.text);
    if (!h) continue;
    if (h.level === 2 && FEATURE_SECTIONS.includes(h.title) && !found.has(h.title)) found.set(h.title, row.line);
    if (h.level >= 2 && OLD_SECTIONS.some((old) => old.toLowerCase() === h.title.toLowerCase()))
      signs.push({ file, line: row.line, sign: "old section", text: `${"#".repeat(h.level)} ${h.title}` });
  }
  const firstLine = rows2.find((row) => row.text.trim() !== "")?.line ?? 1;
  for (const title of FEATURE_SECTIONS) if (!found.has(title)) signs.push({ file, line: firstLine, sign: "missing section", text: `## ${title}` });
  const present = FEATURE_SECTIONS.filter((title) => found.has(title));
  const asWritten = [...present].sort((a, b) => found.get(a) - found.get(b));
  if (asWritten.some((title, i) => title !== present[i]))
    signs.push({ file, line: found.get(asWritten[0]), sign: "missing section", text: `out of order: ${asWritten.map((t) => `## ${t}`).join(", ")}` });
  for (const row of rows2) if (!heading(row.text)) signs.push(...rowSigns(file, row));
  return signs.sort((a, b) => a.line - b.line);
}
function sectionVoiceSigns(file, text) {
  const signs = [];
  let inSection = false;
  let inMeta = false;
  for (const row of proseRows(text)) {
    const h = heading(row.text);
    if (h) {
      inSection = h.level >= 2;
      inMeta = false;
      continue;
    }
    if (!inSection) continue;
    if (/^\s*[-*]\s+\*\*(?:Where|Status):\*\*/.test(row.text)) {
      inMeta = true;
      continue;
    }
    if (inMeta && /^\s+\S/.test(row.text)) continue;
    inMeta = false;
    signs.push(...rowSigns(file, row));
  }
  return signs;
}
function voiceTargets(settings, root) {
  const area = settings?.areas?.features;
  if (area && !isPlaceholderArea(area, "settings.areas.features") && typeof area.directory === "string") {
    const dir = path.join(root, area.directory);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => `${area.directory}/${f}`) : [];
    return { kind: "features", files };
  }
  const document = documentPaths(settings).find((doc) => doc.key === "features").path;
  return { kind: "document", files: existsSync(path.join(root, document)) ? [document] : [] };
}
function findVoiceSigns(settings, root) {
  const { kind, files } = voiceTargets(settings, root);
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const signs = files.flatMap((file) => kind === "features" ? featureVoiceSigns(file, read(file)) : sectionVoiceSigns(file, read(file)));
  return { kind, files, signs };
}
function voiceSignLines({ kind, files, signs }) {
  const lines2 = signs.map(({ file, line, sign, text }) => `voice: ${file}:${line} — ${sign}: ${text}`);
  const flagged = new Set(signs.map((s) => s.file)).size;
  const what = kind === "features" ? "feature files" : "FEATURES.md";
  lines2.push(
    files.length === 0 ? `voice signs: none — no ${kind === "features" ? "feature file" : "FEATURES.md"} to read` : `voice signs: ${signs.length} in ${flagged} of ${files.length} ${kind === "features" ? what : `file (${what})`}`
  );
  return lines2;
}
function itemsOf({ roadmap, todos, log: log2, stateOf = () => void 0 }) {
  const milestones = roadmap?.milestones ?? [];
  const phases = milestones.flatMap((milestone) => milestone.phases.map((item) => ({ kind: "phase", item, milestone })));
  const items = [...phases, ...(todos?.todos ?? []).map((item) => ({ kind: "todo", item }))];
  const known = /* @__PURE__ */ new Map();
  for (const row of log2?.rows ?? []) if (!known.has(itemKey(row.id))) known.set(itemKey(row.id), { kind: parseId(row.id).kind, id: row.id, open: false, row });
  for (const m of milestones) known.set(itemKey(m.id), { kind: "milestone", id: m.id, open: true, milestone: m });
  for (const { kind, item, milestone } of items) known.set(itemKey(item.id), { kind, id: item.id, open: true, item, ...milestone ? { milestone } : {} });
  const prefix = roadmap?.prefix ?? todos?.prefix;
  const find = (id) => prefix === void 0 || parseId(id) === void 0 || parseId(id).prefix === prefix ? known.get(itemKey(id)) : void 0;
  const reach = (id) => {
    const seen = /* @__PURE__ */ new Set();
    for (let at = find(id); at; at = find(at.row.became)) {
      if (at.open || at.row.became === void 0) return at;
      if (seen.has(at)) return void 0;
      seen.add(at);
    }
    return void 0;
  };
  const blocker = (text) => {
    if (parseId(text) === void 0) return { text, blocking: true };
    const at = reach(text);
    if (at === void 0) return { text, blocking: true };
    const blocking = at.open || at.row.outcome !== "completed";
    return { text, id: at.id, blocking, ...blocking && !at.open ? { dropped: true } : {} };
  };
  const blockers = (item) => item.blockedBy.map(blocker);
  const isBlocked = (item) => blockers(item).some((b) => b.blocking);
  const guids = new Map([...milestones, ...(log2?.rows ?? []).filter((row) => parseId(row.id).kind === "milestone")].map((m) => [m.id, m.guid]));
  const milestoneOf = (id) => {
    const { milestone } = parseId(id);
    return guids.get(milestone) ?? milestone;
  };
  const numbered = /* @__PURE__ */ new Map();
  const everyPhase = [...phases.map(({ item }) => item.id), ...(log2?.rows ?? []).filter((row) => parseId(row.id).kind === "phase").map((row) => row.id)];
  for (const id of everyPhase) numbered.set(milestoneOf(id), [...numbered.get(milestoneOf(id)) ?? [], id]);
  return {
    items,
    find,
    blockers,
    isBlocked,
    blocks: (id) => items.filter(({ item }) => blockers(item).some((b) => b.blocking && b.id !== void 0 && itemKey(b.id) === itemKey(id))).map(({ item }) => item.id),
    state: (item) => item.plan && stateOf(item.plan) === "approved" ? "planned" : item.spec && stateOf(item.spec) === "approved" ? "specified" : "open",
    progress: (milestone) => {
      const ids = numbered.get(milestone.guid) ?? numbered.get(milestone.id) ?? [];
      return { closed: ids.length - milestone.phases.length, total: ids.length };
    },
    numbered,
    milestoneIds: new Set([...milestones, ...(log2?.rows ?? []).filter((row) => row.guid)].flatMap((m) => [m.id, m.guid]))
  };
}
const older = (id) => parseId(id).older;
function itemRules({ roadmap, todos, log: log2, files, features }) {
  const problems = [];
  const notes = [];
  const model = itemsOf({ roadmap, todos, log: log2 });
  const prefix = roadmap?.prefix ?? todos?.prefix;
  if (prefix === void 0) return { problems, notes };
  const patterns = idPatterns(prefix);
  const forms = idForms(prefix);
  const fileOf = (kind) => kind === "todo" ? files.todo : files.roadmap;
  const listed = [...(roadmap?.milestones ?? []).map((m) => [m.id, files.roadmap, m.guid]), ...model.items.map(({ kind, item }) => [item.id, fileOf(kind)])];
  const openAt = /* @__PURE__ */ new Map();
  const again = (key, id, file) => problems.push(`duplicate: ${file} ${id} has the guid or number of ${openAt.get(key).id} in ${openAt.get(key).file}: give the copy a new id (--new-id)`);
  for (const [id, file, guid] of listed)
    for (const key of /* @__PURE__ */ new Set([itemKey(id), ...guid ? [guid] : []])) {
      if (openAt.has(key)) again(key, id, file);
      else openAt.set(key, { id, file });
    }
  const closed = /* @__PURE__ */ new Map();
  for (const { id, guid } of log2?.rows ?? []) {
    const key = itemKey(id);
    if (guid && guid !== key) {
      if (openAt.has(guid) && openAt.get(guid).id !== id) again(guid, id, files.completed);
      else if (closed.has(guid)) problems.push(`duplicate: ${files.completed} ${id} has the guid of ${closed.get(guid)}: each has one of its own`);
      closed.set(guid, id);
    }
    if (closed.has(key)) problems.push(`duplicate: ${files.completed} has two rows for ${id}: keep one (completed, when its work was merged)`);
    closed.set(key, id);
    if (openAt.has(key)) problems.push(`duplicate: ${id} is closed in ${files.completed} and still open in ${openAt.get(key).file}: take one out`);
  }
  if (log2) {
    const last = lastOldIds(log2.oldIds);
    for (const [id, file] of listed) if (older(id) && !last.covers(id)) problems.push(`malformed: ${file} ${id} is a counted id beyond the last ones (${files.completed}, "Old ids end at:"): a new item has the form ${forms[parseId(id).kind]} (--new-id)`);
  }
  for (const { kind, item } of model.items) {
    const at = `${fileOf(kind)} ${item.id}`;
    if (roadmap && item.kind !== void 0 && !roadmap.kinds.includes(item.kind)) problems.push(`malformed: ${at} Kind "${item.kind}" is not one of ${roadmap.kinds.join(" | ")} (the "Kinds:" line of ${files.roadmap})`);
    if (todos && item.area !== void 0 && !todos.areas.includes(item.area)) problems.push(`malformed: ${at} Area "${item.area}" is not one of ${todos.areas.join(" | ")} (the "Areas:" line of ${files.todo})`);
    if (features && item.feature !== void 0 && !features.includes(item.feature)) problems.push(`missing: ${at} Feature "${item.feature}" is not in the feature catalogue`);
    for (const text of item.blockedBy) {
      if (!text.startsWith(`${prefix}-`) || /\s/.test(text)) continue;
      if (!patterns.any.test(text)) problems.push(`malformed: ${at} is blocked by "${text}", which is no id`);
      else if (roadmap && todos && log2 && !model.find(text)) problems.push(`missing: ${at} is blocked by ${text}, which is on no list and not in ${files.completed}`);
    }
    for (const b of model.blockers(item)) if (b.dropped) notes.push(`note: ${at} is blocked by ${b.id}, which was dropped: change its "Blocked by"`);
  }
  problems.push(...promotedInCircles(model, log2?.rows ?? []).map((ids) => `circle: ${ids.join(" became ")}`));
  problems.push(...circles(model).map((ids) => `circle: ${ids.join(" is blocked by ")}`));
  for (const row of log2?.rows ?? []) {
    if (row.became && roadmap && todos && !model.find(row.became)) problems.push(`missing: ${files.completed} ${row.id} became ${row.became}, which is on no list and not in the log`);
    const { kind, milestone } = parseId(row.id);
    if (kind === "phase" && !older(row.id) && roadmap && !model.milestoneIds.has(milestone))
      problems.push(`missing: ${files.completed} ${row.id} is a phase of a milestone that is neither on ${files.roadmap} nor in the log`);
  }
  for (const ids of model.numbered.values()) {
    const byNumber = Map.groupBy(ids, (id) => parseId(id).number);
    for (const [number, same] of byNumber) if (same.length > 1) notes.push(`note: ${same.join(" and ")} are both phase ${number} of one milestone (--renumber gives one the next number)`);
  }
  return { problems, notes };
}
function lastOldIds(ids) {
  const parsed = ids.map(parseId);
  const upTo = (n, last) => last !== void 0 && n <= last.number;
  return {
    covers: (id) => {
      const { kind, number, outside, milestone } = parseId(id);
      if (kind === "milestone") return parsed.some((p) => p.kind === "phase" && p.milestone === id);
      if (kind === "phase") return upTo(number, parsed.find((p) => p.kind === "phase" && p.milestone === milestone));
      return upTo(number, parsed.find((p) => p.kind === "todo" && Boolean(p.outside) === Boolean(outside)));
    }
  };
}
function promotedInCircles(model, rows2) {
  const found = [];
  const done = /* @__PURE__ */ new Set();
  for (const row of rows2) {
    const trail = [];
    let at = row;
    while (at?.became && !done.has(at) && !trail.includes(at)) {
      trail.push(at);
      at = model.find(at.became)?.row;
    }
    if (trail.includes(at)) found.push([...trail.slice(trail.indexOf(at)), at].map((r) => r.id));
    trail.forEach((r) => done.add(r));
  }
  return found;
}
function circles(model) {
  const next = (item) => model.blockers(item).flatMap((b) => {
    const at = b.blocking && b.id !== void 0 ? model.find(b.id) : void 0;
    if (!at?.open) return [];
    return at.kind === "milestone" ? at.milestone.phases : [at.item];
  });
  const found = [];
  const done = /* @__PURE__ */ new Set();
  const walk2 = (item, trail) => {
    const at = trail.indexOf(item);
    if (at !== -1) return void found.push([...trail.slice(at), item].map((i) => i.id));
    if (done.has(item)) return;
    for (const other of next(item)) walk2(other, [...trail, item]);
    done.add(item);
  };
  for (const { item } of model.items) walk2(item, []);
  return found;
}
const ARCHITECTURE_SECTIONS = ["Overview", "Repository layout", "Running it", "Deployment"];
const hasPlaceholder = (text) => text.split("\n").some((l) => l.startsWith(PLACEHOLDER_REASON));
function checkLists({ paths, repo: { read, exists }, features }) {
  const problems = [];
  const parsed = (file, parse) => {
    if (file === void 0) return null;
    if (!exists(file)) {
      problems.push(`missing: ${file} does not exist`);
      return null;
    }
    try {
      return parse(read(file));
    } catch (e) {
      for (const p of e.problems ?? [e.message]) problems.push(`malformed: ${p}`);
      return null;
    }
  };
  const { roadmap: ROADMAP, todo: TODO, completed: LOG, architecture: ARCH } = paths;
  const roadmap = parsed(ROADMAP, (md) => parseRoadmap(md, { file: ROADMAP }));
  const todos = parsed(TODO, (md) => parseTodos(md, { file: TODO }));
  const stack = parsed(ARCH, (md) => parseStackSummary(md, { file: ARCH }));
  const [own, other] = [ROADMAP, TODO].map((file) => file !== void 0 && exists(file) ? readSettings(read(file)).prefix : void 0);
  if (own !== void 0 && other !== void 0 && own !== other)
    problems.push(`malformed: ${TODO} Prefix ${other} is not ${own}, the Prefix of ${ROADMAP}: a repository has one`);
  const prefix = own ?? other;
  const unmoved = [ROADMAP, TODO].some((file) => file !== void 0 && exists(file) && isOlderList(read(file)));
  const log2 = prefix && LOG !== void 0 && !(unmoved && !exists(LOG)) ? parsed(LOG, (md) => parseLog(md, { file: LOG, prefix })) : null;
  const plannedMigrations = prefix ? parsed(ARCH, (md) => parsePlannedMigrations(md, { file: ARCH, prefix })) : null;
  const ids = prefix ? idPatterns(prefix) : void 0;
  const rules = itemRules({ roadmap, todos, log: log2, files: { roadmap: ROADMAP, todo: TODO, completed: LOG }, features });
  problems.push(...rules.problems);
  const items = itemsOf({ roadmap, todos, log: log2 });
  const resolves = (id) => items.find(id) !== void 0 || !roadmap || !todos || !log2;
  for (const { kind, item } of items.items) {
    for (const [label, file] of [["Spec", item.spec], ["Plan", item.plan]])
      if (file && !exists(file)) problems.push(`missing: ${kind === "todo" ? TODO : ROADMAP} ${item.id} ${label} ${file} does not exist`);
    if (kind === "todo" && isTodoPath(item.source, todos.sources) && !exists(item.source)) problems.push(`missing: ${TODO} ${item.id} Source ${item.source} does not exist`);
  }
  for (const row of log2?.rows ?? [])
    for (const file of row.reference) if (!exists(file)) problems.push(`missing: ${LOG} ${row.id} Reference ${file} does not exist`);
  for (const item of stack && ids ? stack.items : []) {
    if (!item.ref || item.ref.startsWith("§")) continue;
    if (ids.any.test(item.ref)) {
      if (!resolves(item.ref)) problems.push(`stale: ${ARCH} stack row "${item.item}" Ref ${item.ref} is on no list and not in ${LOG}`);
      else if (item.planned && items.find(item.ref)?.open === false) problems.push(`stale: ${ARCH} stack row "${item.item}" is planned but ${item.ref} is not open — mark it current`);
    } else if (!exists(item.ref)) problems.push(`missing: ${ARCH} stack row "${item.item}" Ref ${item.ref} does not exist`);
  }
  for (const id of roadmap ? plannedMigrations ?? [] : []) {
    if (!items.find(id)?.open) problems.push(`stale: ${ARCH} Planned migrations names ${id}, which is not an open phase in ${ROADMAP}`);
  }
  if (stack) {
    const markdown = read(ARCH);
    for (const title of ARCHITECTURE_SECTIONS) {
      const text = sectionText(markdown, title);
      if (text === null) problems.push(`missing: ${ARCH} has no "## ${title}" section (a placeholder, if nothing can be said yet)`);
      else if (text.trim() === "") problems.push(`missing: ${ARCH} "## ${title}" is empty (a placeholder, if nothing can be said yet)`);
    }
  }
  if (roadmap) {
    const sequence = sectionText(read(ROADMAP), "Sequence") ?? "";
    if (roadmap.milestones.length === 0 && !hasPlaceholder(sequence))
      problems.push(`missing: ${ROADMAP} has no open milestone and no placeholder under Sequence saying why`);
    if (roadmap.sequence.length > 0 && hasPlaceholder(sequence))
      problems.push(`stale: ${ROADMAP} Sequence lists phases beside a placeholder — remove the placeholder`);
  }
  if (todos && todos.todos.length > 0 && hasPlaceholder(read(TODO)))
    problems.push(`stale: ${TODO} has entries beside a placeholder — remove the placeholder`);
  for (const file of [ROADMAP, TODO, LOG, ARCH]) {
    if (file === void 0 || !exists(file)) continue;
    const m = /^Reviewed: (\d{4}-\d{2}-\d{2})$/m.exec(read(file));
    if (!m) problems.push(`${file}: missing "Reviewed: YYYY-MM-DD" line`);
    else modifiedDateRule(problems, `${file}: Reviewed`, m[1]);
  }
  const openPhases = items.items.filter(({ kind }) => kind === "phase").length;
  const summary = `${openPhases} open phases, ${todos?.todos.length ?? 0} todos, ${log2?.rows.length ?? 0} closed, ${stack?.items.length ?? 0} stack rows`;
  return { problems, notes: rules.notes, prefix, roadmap, todos, log: log2, items, stack, plannedMigrations, summary };
}
const SPEC_STATES = ["draft", "under-review", "approved", "conflicting", "implemented", "superseded"];
const OLDER_STATES = [...SPEC_STATES, "blocked"];
const CLOSED_SPEC_STATES = ["implemented", "superseded"];
const ACTIVE_SPEC_STATES = ["draft", "under-review", "approved"];
const SPEC_KINDS = ["spec", "plan"];
const isObject = (value2) => typeof value2 === "object" && value2 !== null && !Array.isArray(value2);
const quote = (value2) => JSON.stringify(value2);
const SPEC_ROW = {
  path: "string",
  title: "string",
  kind: SPEC_KINDS,
  "item?": "string",
  state: SPEC_STATES,
  summary: "text",
  "followUps?": "strings",
  "evidence?": "text",
  "specPath?": "string"
};
const OLDER_SPEC_ROW = { ...SPEC_ROW, state: OLDER_STATES, "blockedOn?": "text" };
function fieldProblem(row, key, rule, at, add) {
  const value2 = row[key];
  if (Array.isArray(rule)) {
    if (!rule.includes(value2)) add(`${at} ${key} ${quote(value2)} is not one of ${rule.join(", ")}`);
    else return true;
  } else if (rule === "strings") {
    if (!Array.isArray(value2) || !value2.every((v) => typeof v === "string" && v !== "")) add(`${at} ${key} is not a list of non-empty strings`);
    else return true;
  } else if (typeof value2 !== "string") add(`${at} ${key} is not a string`);
  else if (rule === "string" && value2 === "") add(`${at} ${key} is empty`);
  else return true;
  return false;
}
function rows(json, name, fields, add, rowAt = (row, i) => `${name}[${i}]`) {
  const list = json[name];
  if (!Array.isArray(list)) {
    add(`${name} is not a list`);
    return [];
  }
  const keys = Object.keys(fields).map((k) => k.replace(/\?$/, ""));
  return list.filter((row, i) => {
    const at = rowAt(row, i);
    if (!isObject(row)) {
      add(`${at} is not an object`);
      return false;
    }
    let ok = true;
    for (const [field, rule] of Object.entries(fields)) {
      const key = field.replace(/\?$/, "");
      if (field.endsWith("?") && row[key] === void 0) continue;
      if (!field.endsWith("?") && row[key] === void 0) {
        add(`${at} has no ${key}`);
        ok = false;
      } else if (!fieldProblem(row, key, rule, at, add)) ok = false;
    }
    for (const key of Object.keys(row))
      if (!keys.includes(key)) {
        add(`${at} has an unknown key ${quote(key)}`);
        ok = false;
      }
    return ok;
  });
}
function unique(list, name, key, add) {
  const seen = /* @__PURE__ */ new Set();
  return list.filter((row) => {
    if (seen.has(row[key])) {
      add(`${name} ${key} ${quote(row[key])} is listed twice`);
      return false;
    }
    seen.add(row[key]);
    return true;
  });
}
function firstHeading(markdown) {
  let fence = null;
  for (const line of markdown.split(/\r?\n/)) {
    const opener = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (opener && opener[1][0] === fence[0] && opener[1].length >= fence.length) fence = null;
      continue;
    }
    if (opener) {
      fence = opener[1];
      continue;
    }
    const heading2 = /^#[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (heading2) return heading2[1].trim();
  }
  return void 0;
}
const ITEM_LINE = /^\*\*(?:Item|Milestone):\*\* (.+)$/gm;
function documentIds(body) {
  return [...body.split(/^## /m)[0].matchAll(ITEM_LINE)].map((m) => m[1].trim());
}
const SPEC_FRONT_KEYS = ["state", "summary", "followUps", "evidence", "spec"];
const compareRows = (a, b) => {
  const nameA = a.slice(a.lastIndexOf("/") + 1);
  const nameB = b.slice(b.lastIndexOf("/") + 1);
  return nameA < nameB ? -1 : nameA > nameB ? 1 : a < b ? -1 : 1;
};
const prose = (value2) => typeof value2 === "string" ? value2.trim() : value2;
const defined = (data) => Object.fromEntries(Object.entries(data).filter(([, value2]) => value2 !== void 0));
function frontMatterOf(markdown, file, addProblem) {
  try {
    return parseFrontMatter(markdown, file);
  } catch (error) {
    addProblem(error.message);
    return null;
  }
}
function unknownKeys(data, allowed, file, addProblem) {
  for (const key of Object.keys(data)) if (!allowed.includes(key)) addProblem(`${file}: unknown front-matter key ${quote(key)}`);
}
function specRowsOf(specDirs, specDocs, addProblem, older2) {
  const specStatus = [];
  for (const { path: docPath, markdown } of [...specDocs].sort((a, b) => compareRows(a.path, b.path))) {
    const front = frontMatterOf(markdown, docPath, addProblem);
    if (!front || front.data.state === void 0) continue;
    unknownKeys(front.data, older2 ? [...SPEC_FRONT_KEYS, "blockedOn"] : SPEC_FRONT_KEYS, docPath, addProblem);
    const directory = specDirs.find((dir) => docPath === dir || docPath.startsWith(`${dir}/`));
    const title = firstHeading(front.body);
    if (title === void 0) addProblem(`${docPath}: no "# " heading to title it`);
    const [item] = documentIds(front.body);
    specStatus.push(
      defined({
        path: docPath,
        title: title ?? docPath,
        kind: specDirs.indexOf(directory) === 0 ? "spec" : "plan",
        item,
        state: front.data.state,
        summary: prose(front.data.summary),
        ...older2 ? { blockedOn: prose(front.data.blockedOn) } : {},
        followUps: front.data.followUps,
        evidence: prose(front.data.evidence),
        specPath: front.data.spec
      })
    );
  }
  return specStatus;
}
function readSpecs({ specDirs, specDocs, older: older2 = false }) {
  const problems = [];
  const add = (problem) => problems.push(problem);
  const top = { specStatus: specRowsOf(specDirs, specDocs, add, older2) };
  return { specStatus: unique(rows(top, "specStatus", older2 ? OLDER_SPEC_ROW : SPEC_ROW, add, (row) => row.path), "specStatus", "path", add), problems };
}
const SPEC_LINE = /^\*\*Spec:\*\*\s.*?((?:[\w@.-]+\/)*[\w@.-]+\.md)/m;
const inSpecDirs = (files, specDirs) => files.filter((f) => f.endsWith(".md") && specDirs.some((dir) => path.posix.dirname(f) === dir.replace(/\/$/, "")));
const noState = (file) => `item: ${file} has no front matter with a state`;
const keptSpecDirs = ({ settings, specDirs, holdsSpecs }) => specDirs.filter((dir) => settings !== void 0 || holdsSpecs(dir));
function documentProblems({ lists, paths, repo }) {
  const { specDirs, read, exists, held } = repo;
  const kept = keptSpecDirs(repo);
  const files = kept.length > 0 ? held(...kept).filter((f) => f.endsWith(".md")) : [];
  const { specStatus: specRows, problems: malformed } = readSpecs({ specDirs, specDocs: files.map((file) => ({ path: file, markdown: read(file) })) });
  const readable = inSpecDirs(files, kept).filter((file) => !malformed.some((p) => p.startsWith(`${file} `) || p.startsWith(`${file}:`)));
  const { prefix } = lists;
  const items = lists.roadmap && lists.todos && lists.log ? lists.items : null;
  return [
    ...malformed.map((p) => `malformed: ${p}`),
    ...itemProblems({ items: lists.items, fileOf: (kind) => kind === "todo" ? paths.todo : paths.roadmap, specRows, specDirs, exists }),
    // Without a list there is no id to carry; without a prefix none can be read, which the lists' problems say. A state each has.
    ...prefix ? specProblems({ files: readable, specRows, items, logFile: paths.completed, prefix, read }) : readable.filter((file) => !specRows.some((row) => row.path === file)).map(noState)
  ];
}
function itemProblems({ items, fileOf, specRows, specDirs, exists }) {
  const problems = [];
  for (const { kind: of, item } of items?.items ?? [])
    for (const [label, kind, file] of [["Spec", "spec", item.spec], ["Plan", "plan", item.plan]]) {
      if (!file || !exists(file)) continue;
      const row = specRows.find((s) => s.path === file && (s.kind === kind || kind === "plan" && file === item.spec));
      const at = `${fileOf(of)} ${item.id}`;
      if (!row) problems.push(`stale: ${at} ${label} ${file} has no front matter with a state as a ${kind} (in ${specDirs.join(" or ")})`);
      else if (!ACTIVE_SPEC_STATES.includes(row.state))
        problems.push(`stale: ${at} is open but ${file} has state ${row.state} — close the item with a row in the log, or fix the document's front matter`);
      if (row?.item && itemKey(row.item) !== itemKey(item.id) && !sameMilestone(row.item, item.id, items))
        problems.push(`item: ${at} names ${file} as its ${label}, whose Item line says ${row.item}: a document belongs to one item, or to phases of one milestone`);
    }
  return problems;
}
function specProblems({ files, specRows, items, logFile, prefix, read }) {
  const problems = [];
  const ids = idPatterns(prefix);
  const active = ({ state }) => ACTIVE_SPEC_STATES.includes(state);
  const live = /* @__PURE__ */ new Map();
  const named = new Set((items?.items ?? []).flatMap(({ item }) => [item.spec, item.plan]));
  for (const file of files) {
    let body;
    try {
      body = parseFrontMatter(read(file), file).body;
    } catch {
      continue;
    }
    const row = specRows.find((s) => s.path === file);
    if (!row) {
      problems.push(noState(file));
      continue;
    }
    const found = documentIds(body);
    if (found.length !== 1) {
      problems.push(`item: ${file} needs exactly one "**Item:** <id>" line before its first section (found ${found.length})`);
      continue;
    }
    const [id] = found;
    if (!ids.any.test(id)) {
      const forms = idForms(prefix);
      problems.push(`item: ${file} id "${id}" is not ${forms.todo}, ${forms.phase} or an older id of ${prefix}`);
      continue;
    }
    if (active(row)) {
      const same = `${row.kind} ${itemKey(id)}`;
      if (live.has(same)) problems.push(`item: ${file} and ${live.get(same)} are both an open ${row.kind} of ${id}: an item has one, so mark the other superseded`);
      else live.set(same, file);
    }
    if (!items) continue;
    const at = items.find(id);
    if (ids.milestone.test(id)) {
      if (!at && !items.numbered.has(id)) problems.push(`item: ${file} names ${id}, which is no milestone here`);
      if (!CLOSED_SPEC_STATES.includes(row.state)) problems.push(`item: ${file} is ${row.state} but names the milestone ${id} — an open spec or plan needs a phase or a TODO`);
    } else if (!at) problems.push(`item: ${file} names ${id}, which is on no list and not in ${logFile}`);
    else if (at.open && active(row) && at.item.spec !== file && at.item.plan !== file)
      problems.push(`item: ${file} is ${row.state} under ${id} but ${id} names neither it as Spec nor as Plan`);
    else if (!at.open && active(row) && !named.has(file)) problems.push(`item: ${file} is ${row.state} but ${id} is ${at.row.outcome} in ${logFile} — close the document too`);
  }
  for (const row of specRows) {
    if (!row.specPath) continue;
    const line = SPEC_LINE.exec(parseFrontMatter(read(row.path), row.path).body);
    if (line && line[1] !== row.specPath) problems.push(`stale: ${row.path} front matter spec is ${row.specPath} but its **Spec:** line names ${line[1]}`);
  }
  for (const row of specRows) {
    if (!row.specPath || !row.item) continue;
    const spec = specRows.find((s) => s.kind === "spec" && s.path === row.specPath);
    if (spec?.item && itemKey(spec.item) !== itemKey(row.item) && !sameMilestone(spec.item, row.item, items))
      problems.push(`item: ${row.path} carries ${row.item} but its spec ${spec.path} carries ${spec.item} (another milestone)`);
  }
  return problems;
}
function sameMilestone(a, b, items) {
  [a, b] = [a, b].map((id) => items?.find(id)?.id ?? id);
  const [one, other] = [a, b].map(parseId);
  if (one?.kind !== "phase" || other?.kind !== "phase") return false;
  if (one.milestone === other.milestone) return true;
  return items ? [...items.numbered.values()].some((ids) => ids.includes(a) && ids.includes(b)) : false;
}
function featureIds({ settings, held }) {
  const directory = settings?.areas?.features?.directory;
  if (typeof directory !== "string") return void 0;
  return held(directory).filter((f) => f.endsWith(".md") && path.posix.dirname(f) === directory.replace(/\/$/, "")).map((f) => path.posix.basename(f, ".md"));
}
function checkPlanning(repo, { had } = {}) {
  const required = repo.settings !== void 0;
  const paths = Object.fromEntries(
    Object.entries(repo.paths).filter(([key, file]) => had?.has(key) || (repo.exists(file) ? required || inFormat(repo.read(file)) : had !== void 0 && required))
  );
  const lists = checkLists({ paths, repo, features: featureIds(repo) });
  const titles = had ? Object.values(paths).filter(repo.exists).flatMap((file) => headerProblems(repo.read(file), file, void 0, { reviewed: false })) : [];
  const gone = Object.keys(paths).filter((key) => had?.has(key) && !repo.exists(paths[key])).map((key) => `missing: ${paths[key]} does not exist`);
  const documents = documentProblems({ lists, paths, repo: { ...repo, holdsSpecs: (dir) => had?.has(dir) || repo.holdsSpecs(dir) } });
  return { problems: [.../* @__PURE__ */ new Set([...lists.problems, ...gone, ...titles, ...documents])], notes: lists.notes, lists };
}
const COMPANION_BRANCH = "main";
const isGit = (dir) => existsSync(path.join(dir, ".git"));
const under = (file, folder) => file === folder || file.startsWith(`${folder}/`);
function companionGitEnv(env = process.env) {
  const own = /* @__PURE__ */ new Set(["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_PREFIX", "GIT_SHALLOW_FILE", "GIT_GRAFT_FILE", "GIT_IMPLICIT_WORK_TREE"]);
  return Object.fromEntries(Object.entries(env).filter(([name]) => !own.has(name)));
}
function workspaceFolder(root) {
  try {
    return configFolder(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).wayfinder?.config?.replace(/^\.\//, ""));
  } catch {
    return void 0;
  }
}
function hostRoot(top) {
  const own = path.resolve(top);
  for (let dir = path.dirname(own); path.dirname(dir) !== dir; dir = path.dirname(dir)) {
    if (!isGit(dir)) continue;
    const folder = workspaceFolder(dir);
    return folder !== void 0 && path.resolve(dir, folder) === own ? dir : top;
  }
  return top;
}
function submoduleUrl(text, folder) {
  if (!/submodule/i.test(text ?? "")) return void 0;
  let listed;
  try {
    listed = execFileSync("git", ["config", "--file", "-", "--list", "-z"], { input: text, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
  } catch {
    return void 0;
  }
  const values = new Map(listed.split("\0").filter(Boolean).map((row) => [row.split("\n", 1)[0], row.slice(row.indexOf("\n") + 1)]));
  for (const [key, value2] of values) if (/^submodule\..*\.path$/s.test(key) && value2 === folder) return values.get(`${key.slice(0, -"path".length)}url`) ?? "";
  return void 0;
}
function companionOf(root) {
  const folder = workspaceFolder(root);
  if (folder === void 0) return void 0;
  const at = path.join(root, folder);
  if (isGit(at)) return { folder, root: at, checkedOut: true };
  const modules = path.join(root, ".gitmodules");
  const isNamed = existsSync(modules) && submoduleUrl(readFileSync(modules, "utf8"), folder) !== void 0;
  return isNamed || hasPointerAlone(root, folder) ? { folder, root: at, checkedOut: false } : void 0;
}
function hasPointerAlone(root, folder) {
  if (!isGit(root) || existsSync(path.join(root, folder)) && readdirSync(path.join(root, folder)).length > 0) return false;
  try {
    return execFileSync("git", ["--literal-pathspecs", "ls-files", "--stage", "--", folder], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).startsWith("160000 ");
  } catch {
    return false;
  }
}
function withCompanionFiles(root, listed, flags, dirs = []) {
  const companion = companionOf(root);
  if (!companion) return listed;
  const host = listed.filter((file) => file !== companion.folder);
  if (!companion.checkedOut) return host;
  const own = execFileSync("git", ["ls-files", "-z", ...flags], { cwd: companion.root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024, env: companionGitEnv() });
  const all = own.split("\0").filter(Boolean).map((file) => `${companion.folder}/${file}`);
  return [...host, ...dirs.length === 0 ? all : all.filter((file) => dirs.some((dir) => under(file, dir.replace(/\/$/, ""))))];
}
function mainCheckout(root) {
  const git2 = (...args) => {
    try {
      return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return void 0;
    }
  };
  const common = git2("rev-parse", "--path-format=absolute", "--git-common-dir");
  if (!common) return void 0;
  const worktree = git2("config", "--file", path.join(common, "config"), "core.worktree");
  if (worktree) return path.resolve(common, worktree);
  return path.basename(common) === ".git" ? path.dirname(common) : void 0;
}
const EXPORTED = "generated";
function exportFolder(config) {
  const ws = configFolder(config);
  return ws === void 0 ? void 0 : `${ws}/${EXPORTED}`;
}
function rootOf(from) {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, ".git"))) return hostRoot(dir);
    if (path.dirname(dir) === dir) throw new Error(`${from} is not in a git repository`);
  }
}
const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
function tryGit(root, args) {
  try {
    return git(root, args);
  } catch {
    return void 0;
  }
}
function snapshotOf(root, at) {
  const listed = tryGit(root, at === "" ? ["ls-files", "-z", "--cached"] : ["ls-tree", "-r", "-z", "--name-only", "--full-tree", at]);
  if (listed === void 0) throw new Error(`git cannot list ${at === "" ? "its index" : at}`);
  const files = [...new Set(listed.split("\0"))].filter(Boolean).sort();
  const known = new Set(files);
  for (const file of files) for (let dir = path.posix.dirname(file); dir !== "." && !known.has(dir); dir = path.posix.dirname(dir)) known.add(dir);
  const texts = /* @__PURE__ */ new Map();
  const load2 = (wanted) => {
    const names = wanted.filter((file) => known.has(file) && !texts.has(file) && !file.includes("\n"));
    if (names.length === 0) return;
    const out = execFileSync("git", ["cat-file", "--batch"], { cwd: root, input: names.map((file) => `${at}:${file}
`).join(""), stdio: ["pipe", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 });
    let from = 0;
    for (const file of names) {
      const end = out.indexOf("\n", from);
      const size = /^[0-9a-f]+ blob (\d+)$/.exec(out.toString("utf8", from, end))?.[1];
      from = end + 1;
      if (size === void 0) continue;
      texts.set(file, out.toString("utf8", from, from + Number(size)));
      from += Number(size) + 1;
    }
  };
  const read = (file) => {
    if (!texts.has(file)) texts.set(file, git(root, ["show", `${at}:${file}`]));
    return texts.get(file);
  };
  return { files, exists: (file) => known.has(file.replace(/\/$/, "")), read, load: load2 };
}
function walk(root, dir = "") {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === ".git") return [];
    const at = dir ? `${dir}/${e.name}` : e.name;
    return e.isDirectory() ? walk(root, at) : [at];
  });
}
async function load(file) {
  const settings = (await import(pathToFileURL(file).href)).default;
  if (!settings || typeof settings.areas !== "object") throw new Error("it has no default export with areas");
  return settings;
}
const RELATIVE_IMPORT = /\b(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
async function settingsAt(root, pointer2, snapshot) {
  const config = path.posix.normalize(pointer2);
  const texts = /* @__PURE__ */ new Map();
  const wanted = [config];
  let leftOut = false;
  for (const file of wanted) {
    if (file.startsWith("../")) continue;
    const onDisk = existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : void 0;
    const text = snapshot ? snapshot.exists(file) ? snapshot.read(file) : void 0 : onDisk ?? tryGit(root, ["show", `HEAD:./${file}`]);
    if (text !== onDisk) leftOut = true;
    if (text === void 0) continue;
    texts.set(file, text);
    for (const [, from] of text.matchAll(RELATIVE_IMPORT)) {
      const target = path.posix.join(path.posix.dirname(file), from.replace(/[?#].*$/, ""));
      if (!wanted.includes(target)) wanted.push(target);
    }
  }
  if (!texts.has(config)) throw new Error(`${pointer2} (package.json wayfinder.config) is ${snapshot ? "not in the commit" : "neither in this checkout nor in its last commit"}`);
  if (!leftOut) {
    try {
      return await load(path.join(root, config));
    } catch (error) {
      throw new Error(`${pointer2} (package.json wayfinder.config) did not load: ${error.message}`);
    }
  }
  const folder = mkdtempSync(path.join(tmpdir(), "wayfinder-config-"));
  try {
    for (const [file, text] of texts) {
      mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
      writeFileSync(path.join(folder, file), text);
      for (let dir = path.posix.dirname(file); ; dir = path.posix.dirname(dir)) {
        const [from, to] = [path.join(root, dir, "node_modules"), path.join(folder, dir, "node_modules")];
        if (existsSync(from) && !existsSync(to)) symlinkSync(from, to, "junction");
        if (dir === ".") break;
      }
    }
    return await load(path.join(folder, config));
  } catch (error) {
    if (snapshot) throw new Error(`${pointer2} (package.json wayfinder.config) did not load as the commit has it: ${error.message.split("\n")[0]}`);
    throw new Error(
      `${pointer2} (package.json wayfinder.config), or a file it imports, is left out of this checkout, and its committed copy did not load without the workspace's install (${error.message.split("\n")[0]}): run this in the main checkout, or have the config import only types and files of the repository`
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
async function openRepository({ cwd = process.cwd(), env = process.env, at, workspace = true } = {}) {
  let root = rootOf(cwd);
  const hostedAt = env.WAYFINDER_WORKSPACE && path.join(root, ".workspaces", env.WAYFINDER_WORKSPACE);
  if (hostedAt && existsSync(hostedAt)) root = hostedAt;
  const snapshot = at === void 0 ? void 0 : snapshotOf(root, at);
  const onDisk = (file) => existsSync(path.join(root, file));
  let left;
  const leftOut = () => left ??= snapshot ? [] : leftOutOf(root);
  const committed = snapshot?.exists ?? ((file) => onDisk(file) || leftOut().some((f) => f === file || f.startsWith(`${file.replace(/\/$/, "")}/`)));
  const committedText = snapshot?.read ?? ((file) => onDisk(file) ? readFileSync(path.join(root, file), "utf8") : git(root, ["show", `:./${file}`]));
  const pointer2 = workspace && committed("package.json") ? JSON.parse(committedText("package.json")).wayfinder?.config : void 0;
  const hosted = committed(".wayfinder-hosted.json");
  const config = typeof pointer2 === "string" ? path.posix.normalize(pointer2) : void 0;
  const companion = config && !hosted ? companionIn(root, { config, snapshot, exists: committed, read: committedText }) : void 0;
  const inCompanion = (file) => companion && under(file, companion.folder);
  const exists = (file) => inCompanion(file) ? companion.base === void 0 || existsSync(path.join(companion.base, file)) : committed(file);
  const read = (file) => inCompanion(file) && companion.base ? readFileSync(path.join(companion.base, file), "utf8") : committedText(file);
  const pages = config && exportFolder(config);
  const exported = (f) => pages !== void 0 && f.startsWith(`${pages}/`);
  const files = (...dirs) => {
    if (snapshot) return snapshot.files.filter((f) => !exported(f)).filter((f) => dirs.length === 0 || dirs.some((d) => f.startsWith(`${d.replace(/\/$/, "")}/`)));
    const listed = tryGit(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...dirs]);
    const all = listed === void 0 ? walk(root).filter((f) => dirs.length === 0 || dirs.some((d) => f.startsWith(`${d}/`))) : withCompanionFiles(root, listed.split("\0"), ["--cached", "--others", "--exclude-standard"], dirs);
    return [...new Set(all)].filter((f) => f !== "" && !exported(f) && onDisk(f)).sort();
  };
  const held = (...dirs) => [.../* @__PURE__ */ new Set([...files(...dirs), ...leftOut().filter((f) => dirs.some((d) => f.startsWith(`${d.replace(/\/$/, "")}/`)))])].sort();
  const unwritten = companion?.base && !exists(config) && neverWritten(companion, config) ? pointer2 : void 0;
  if (companion?.base && !unwritten && !exists(config))
    throw new Error(`${pointer2} (package.json wayfinder.config) is not in ${companion.folder} as it is checked out: run git submodule update --init ${companion.folder}, or correct the name`);
  const settings = config === void 0 || unwritten || companion && !companion.base ? void 0 : await settingsAt(companion?.base ?? root, pointer2, companion ? void 0 : snapshot);
  const placed2 = (file) => settings === void 0 && !exists(file) && exists(path.posix.basename(file)) ? path.posix.basename(file) : file;
  const documents = documentPaths(settings).map((doc) => ({ ...doc, path: placed2(doc.path) }));
  const pathOf = (key) => documents.find((doc) => doc.key === key).path;
  const holdsSpecs = (dir) => held(dir).some((f) => f.endsWith(".md") && path.posix.dirname(f) === dir && hasState(read(f)));
  const specDirs = (settings?.areas?.audit?.specDirs ?? AUDIT_DEFAULTS.specDirs).map((dir) => {
    const own = placed2(dir);
    return own === dir || holdsSpecs(own) ? own : dir;
  });
  return {
    root,
    settings,
    unwritten,
    unread: companion && !companion.base ? companion.folder : void 0,
    hosted,
    paths: { roadmap: pathOf("roadmap"), todo: pathOf("todo"), completed: pathOf("completed"), architecture: pathOf("architecture") },
    documents,
    specDirs,
    holdsSpecs,
    read,
    exists,
    files,
    held,
    leftOut,
    load: snapshot?.load ?? (() => void 0),
    git: (args) => tryGit(root, args)
  };
}
function companionIn(root, { config, snapshot, exists, read }) {
  const folder = configFolder(config);
  if (folder === void 0) return void 0;
  const listed = exists(".gitmodules") && submoduleUrl(read(".gitmodules"), folder) !== void 0;
  if (!listed && (snapshot || !companionOf(root))) return void 0;
  const hasIt = (at) => at !== void 0 && existsSync(path.join(at, folder, ".git"));
  return { folder, base: hasIt(root) ? root : [mainCheckout(root)].find(hasIt) };
}
function neverWritten({ folder, base }, config) {
  const cwd = path.join(base, folder);
  const answer = (args) => {
    try {
      return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: companionGitEnv() }).trim();
    } catch {
      return void 0;
    }
  };
  const src = path.join(base, path.posix.dirname(config));
  if (existsSync(src) && readdirSync(src).length > 0) return false;
  return answer(["rev-parse", "--is-shallow-repository"]) === "false" && answer(["log", "--all", "--full-history", "-1", "--format=%h", "--", path.posix.relative(folder, config)]) === "";
}
function hasState(markdown) {
  try {
    return parseFrontMatter(markdown).data.state !== void 0;
  } catch {
    return /^---\r?\n(?:(?!---)[^\n]*\r?\n)*?state:/.test(markdown);
  }
}
function leftOutOf(root) {
  const listed = tryGit(root, ["ls-files", "-z", "-t"]) ?? "";
  return listed.split("\0").filter((row) => row.startsWith("S ")).map((row) => row.slice(2)).filter((file) => !existsSync(path.join(root, file)));
}
const REFUSED = 20;
const lines = (text) => (text ?? "").split("\n").filter(Boolean);
const commit = (repo, ...names) => {
  for (const name of names) {
    const sha = name && repo.git(["rev-parse", "-q", "--verify", `${name}^{commit}`])?.trim();
    if (sha) return sha;
  }
  return void 0;
};
const gitFile = (repo, name) => {
  const at = repo.git(["rev-parse", "--git-path", name])?.trim();
  return at && existsSync(path.resolve(repo.root, at)) ? readFileSync(path.resolve(repo.root, at), "utf8") : void 0;
};
const EVENTS = {
  "pre-commit": {
    stops: true,
    at: "",
    parents: (repo) => [{ name: "the last commit", commit: commit(repo, "HEAD") }, ...lines(gitFile(repo, "MERGE_HEAD")).map((sha) => ({ name: "the merged branch", commit: sha }))],
    what: "this commit"
  },
  "pre-merge-commit": {
    stops: true,
    at: "",
    parents: (repo, env) => [
      { name: "the last commit", commit: commit(repo, "HEAD") },
      ...Object.keys(env).flatMap((name) => /^GITHEAD_([0-9a-f]{40,64})$/.exec(name) ? [{ name: "the merged branch", commit: name.slice("GITHEAD_".length) }] : [])
    ],
    what: "this merge"
  },
  "post-merge": {
    at: "HEAD",
    // MERGE_HEAD is there for a merge made here. A fast-forward has none: what a merge it brings in left out was settled there.
    parents: (repo) => [{ name: "your branch before it", commit: commit(repo, "ORIG_HEAD") }, ...lines(gitFile(repo, "MERGE_HEAD")).map((sha) => ({ name: "the merged branch", commit: sha }))],
    what: "what this merge or pull brought in"
  },
  "post-rewrite": {
    at: "HEAD",
    // The first commit of a rebase by `git am` (`--apply`) is all that says what it was put on.
    parents: (repo) => [
      { name: "your branch before it", commit: commit(repo, gitFile(repo, "rebase-merge/orig-head")?.trim(), "ORIG_HEAD") },
      { name: "what it was put on", commit: commit(repo, gitFile(repo, "rebase-merge/onto")?.trim(), firstNew(gitFile(repo, "rebase-apply/rewritten"))) }
    ],
    what: "the result of this rebase"
  }
};
const firstNew = (rewritten) => {
  const [, sha] = lines(rewritten)[0]?.split(" ") ?? [];
  return sha && `${sha}^`;
};
const placesOf = ({ paths, specDirs }) => [...Object.values(paths), ...specDirs];
function changedSince(repo, at, { commit: parent, before }) {
  if (before && placesOf(before).join("\n") !== placesOf(repo).join("\n")) return true;
  const places = placesOf(repo).map((place) => `:(top,literal)${place}`);
  const diff = ["diff", "--name-only", "--no-renames", "--no-ext-diff", ...at === "" ? ["--cached", parent] : [parent, at], "--", ...places];
  return lines(repo.git(diff)).some((file) => file.endsWith(".md") || file.endsWith('.md"'));
}
const formatted = ({ paths, exists, read }) => Object.keys(paths).filter((key) => exists(paths[key]) && inFormat(read(paths[key])));
function everyItem(repo, prefix) {
  const { paths, read } = repo;
  const text = Object.fromEntries(formatted(repo).map((key) => [key, read(paths[key])]));
  if ([text.roadmap, text.todo].some((list) => list !== void 0 && readSettings(list).prefix !== prefix)) return [];
  try {
    const { milestones } = text.roadmap === void 0 ? { milestones: [] } : parseRoadmap(text.roadmap, { file: paths.roadmap });
    const { todos } = text.todo === void 0 ? { todos: [] } : parseTodos(text.todo, { file: paths.todo });
    const { rows: rows2 } = text.completed === void 0 ? { rows: [] } : parseLog(text.completed, { file: paths.completed, prefix });
    return [...milestones, ...milestones.flatMap((m) => m.phases), ...todos, ...rows2];
  } catch {
    return [];
  }
}
function lostItems(repo, { lists, had, parents }) {
  const { items, prefix } = lists;
  const unread = { roadmap: !lists.roadmap, todo: !lists.todos, completed: !lists.log };
  if ([...had, ...formatted(repo)].some((key) => unread[key])) return [];
  const lost = /* @__PURE__ */ new Map();
  for (const { name, commit: at, before } of parents) {
    for (const { id, title } of before ? everyItem(before, prefix) : [])
      if (!items.find(id) && !lost.has(itemKey(id)))
        lost.set(itemKey(id), `lost: ${id} "${title}" of ${name} (${at.slice(0, 7)}) is now on no list and not in ${repo.paths.completed}: put it back, or give it a row there (dropped, where it is not wanted)`);
  }
  return [...lost.values()];
}
async function runHook(event, { cwd = process.cwd(), env = process.env } = {}) {
  const kind = EVENTS[event];
  if (kind === void 0) throw new Error(`--hook needs one of ${Object.keys(EVENTS).join(", ")}`);
  const repo = await openRepository({ cwd, env: {}, at: kind.at });
  const parents = kind.parents(repo, env).filter((p) => p.commit !== void 0);
  for (const parent of parents) parent.before = await openRepository({ cwd: repo.root, env: {}, at: parent.commit }).catch(() => void 0);
  if (parents.length > 0 && !parents.some((p) => changedSince(repo, kind.at, p))) return { refused: false, lines: [] };
  repo.load([...Object.values(repo.paths), ...repo.held(...repo.specDirs).filter((f) => f.endsWith(".md"))]);
  const had = /* @__PURE__ */ new Set();
  for (const { before } of parents.filter((p) => p.before)) {
    before.load([...Object.values(before.paths), ...before.held(...before.specDirs).filter((f) => f.endsWith(".md"))]);
    for (const key of formatted(before)) had.add(key);
    before.specDirs.forEach((dir, i) => before.holdsSpecs(dir) && had.add(repo.specDirs[i]));
  }
  const { problems, notes, lists } = checkPlanning(repo, { had });
  problems.push(...lostItems(repo, { lists, had, parents }));
  if (problems.length === 0) return { refused: false, lines: notes };
  const count = `${problems.length} problem${problems.length === 1 ? "" : "s"}`;
  return {
    refused: kind.stops === true,
    lines: [
      kind.stops ? `wayfinder: ${kind.what} was stopped: the planning documents it holds have ${count}` : `wayfinder: ${kind.what} leaves the planning documents with ${count}. Nothing was stopped: repair them before another change to them`,
      ...problems,
      ...notes,
      "Repair them with the skill that keeps each: todo (the TODO list and the log), roadmap, spec-and-plan, document-repo (the architecture document).",
      ...kind.stops ? ["It read what is staged, not the files on disk: stage the repair, then commit again."] : []
    ]
  };
}
const short = (sha) => sha.slice(0, 9);
function resolveUrl(url, origin) {
  if (!/^\.\.?\//.test(url)) return url;
  let base = origin.replace(/\/+$/, "");
  let rest = url;
  let between = "/";
  for (; ; ) {
    if (rest.startsWith("./")) rest = rest.slice(2);
    else if (rest.startsWith("../")) {
      rest = rest.slice(3);
      const cut = Math.max(base.lastIndexOf("/"), base.lastIndexOf(":"));
      between = base[cut] === ":" ? ":" : "/";
      base = base.slice(0, Math.max(cut, 0));
    } else return `${base}${between}${rest}`;
  }
}
function companionAddress(root, folder) {
  const git2 = (...args) => {
    const { status, stdout } = spawnSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return status === 0 ? stdout : void 0;
  };
  const modules = git2("show", ":.gitmodules");
  if (modules === void 0) return { problem: ".gitmodules is not in git's index, or two sides of a merge clash there: settle it, and git add .gitmodules" };
  const url = submoduleUrl(modules, folder);
  if (!url) return { problem: `.gitmodules, as git's index has it, gives no address for ${folder}` };
  const origin = git2("remote", "get-url", "origin")?.trim();
  if (!origin && /^\.\.?\//.test(url)) return { problem: `.gitmodules gives ${folder} an address beside the repository's origin (${url}), and this checkout has no remote of that name: git remote add origin <the repository's address>` };
  return { url: resolveUrl(url, origin) };
}
function movePointer({ root }) {
  const companion = companionOf(root);
  if (!companion) return { code: 0, lines: ["no pointer to move: this repository has no workspace in a companion repository"] };
  const { folder } = companion;
  const git2 = (args, cwd = root, env = process.env) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env });
    return { ok: result.status === 0, out: (result.stdout ?? "").trim(), why: (result.stderr || result.error?.message || "").trim().split("\n")[0] };
  };
  const fail = (line) => ({ code: 1, lines: [`wayfinder: ${line}`] });
  const listed = git2(["--literal-pathspecs", "ls-files", "--stage", "--", folder]).out;
  const rows2 = [...listed.matchAll(/^160000 ([0-9a-f]+) (\d)\t/gm)].map((m) => ({ sha: m[1], stage: m[2] }));
  if (rows2.length === 0) return fail(`${folder} is not a submodule of this repository yet: git add ${quoted(folder)}, once the companion is pushed`);
  const settled = rows2.find((row) => row.stage === "0")?.sha;
  const { url, problem } = companionAddress(root, folder);
  if (problem) return fail(problem);
  const stays = settled ? `the pointer of ${folder} stays at ${short(settled)}` : `the pointer of ${folder} is as it was`;
  const asked = git2(["ls-remote", "--", url, `refs/heads/${COMPANION_BRANCH}`]);
  if (!asked.ok) return fail(`the companion could not be read (${asked.why}): ${stays}`);
  const sha = /^[0-9a-f]+/.exec(asked.out)?.[0];
  if (!sha) return fail(`the companion has no branch ${COMPANION_BRANCH} yet: ${stays}`);
  const lines2 = [];
  const branch = git2(["branch", "--show-current"]).out;
  if (sha === settled) lines2.push(`the pointer of ${folder} is at the companion's ${COMPANION_BRANCH} already (${short(sha)})`);
  else {
    const moved = git2(["update-index", "--cacheinfo", `160000,${sha},${folder}`]);
    if (!moved.ok) return fail(`git could not move the pointer (${moved.why}): ${stays}`);
    lines2.push(`moved the pointer of ${folder} ${settled ? `from ${short(settled)} ` : ""}to ${short(sha)}, the companion's ${COMPANION_BRANCH}. It is staged: the next commit${branch ? ` on ${branch}` : ""} has it`);
  }
  if (branch && git2(["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]).out === `origin/${branch}`)
    lines2.push(`${branch} is the repository's own branch: the pointer goes along with the next pull request, so commit it on a branch, or take it out again with git reset -- ${quoted(folder)}`);
  const here = companion.checkedOut ? git2(["rev-parse", "--verify", "--quiet", "HEAD"], companion.root, companionGitEnv()).out : "";
  if (here && here !== sha) lines2.push(`${folder} is checked out at another commit here (${short(here)}): commit without -a, which would put that one in the pointer`);
  return { code: 0, lines: lines2 };
}
const PHASE_STATUSES = ["not started", "specified", "planned", "in progress"];
function olderIdPatterns(prefix) {
  if (typeof prefix !== "string" || !ID_PREFIX.test(prefix))
    throw new TypeError(`the id prefix ${JSON.stringify(prefix)} is not ${PREFIX_RULE}`);
  const p = `${prefix}-`;
  return {
    prefix,
    milestone: new RegExp(`^${p}M(\\d+)$`),
    phase: new RegExp(`^${p}M(\\d+)\\.(\\d+)$`),
    x: new RegExp(`^${p}X(\\d+)$`),
    todo: new RegExp(`^${p}(\\d+)$`),
    /** A milestone, a phase or an X id: what a spec's or plan's Milestone line may name. */
    roadmap: new RegExp(`^${p}(?:M\\d+(?:\\.\\d+)?|X\\d+)$`)
  };
}
function olderSettingsOf(markdown, names, bad, older2) {
  const found = readSettings(markdown);
  for (const { line, message } of found.problems) bad.add(line, message);
  for (const name of names) {
    if (found[name] !== void 0 || found.written?.has(name)) continue;
    found[name] = older2?.[SETTINGS[name].older];
    if (found[name] === void 0 && name === "sources") found[name] = DEFAULT_SOURCES;
    if (found[name] === void 0 && found.at !== void 0)
      bad.add(found.at, `missing "${SETTINGS[name].line}: ${SETTINGS[name].example}" line beside "Reviewed:"`);
  }
  bad.stop();
  return found;
}
const UI_FIELDS = /* @__PURE__ */ new Set(["Status", "Kind", "Depends on", "Spec", "Plan"]);
function parseOlderRoadmap(markdown, { file = "ROADMAP.md", older: older2 } = {}) {
  const lines2 = scan(markdown);
  const bad = collector(file);
  const reviewedAt = headerDate(lines2, bad);
  const { prefix: P, kinds } = olderSettingsOf(markdown, ["prefix", "kinds"], bad, older2);
  const ids = olderIdPatterns(P);
  const roadmap = { reviewedAt, prefix: P, kinds, sequence: [], milestones: [], completed: [], nextX: NaN, outside: [], retired: [] };
  let section = null;
  let milestone = null;
  let phase = null;
  let summary = [];
  let body = [];
  let sawCompletedHeader = false;
  let sawOutsideHeader = false;
  let sawOutside = false;
  let skip = false;
  let badSection = false;
  let retired = "";
  let retiring = false;
  const closePhase = () => {
    if (!phase) return;
    phase.body = trimBlank(body);
    body = [];
    phase = null;
  };
  const closeMilestone = () => {
    closePhase();
    if (milestone) milestone.summary = trimBlank(summary);
    summary = [];
    milestone = null;
  };
  for (const l of lines2) {
    const h2 = !l.fenced && /^## (.+?)\s*$/.exec(l.text);
    const h3 = !l.fenced && /^### (.+?)\s*$/.exec(l.text);
    if (h2) {
      closeMilestone();
      skip = badSection = false;
      const m = /^(\S+)\. (.+)$/.exec(h2[1]);
      if (h2[1] === "Sequence") section = "sequence";
      else if (h2[1] === "Completed") section = "completed";
      else if (h2[1] === "Outside the roadmap") {
        section = "outside";
        sawOutside = true;
      } else if (m && ids.milestone.test(m[1])) {
        section = "milestone";
        milestone = { id: m[1], title: m[2], summary: "", phases: [] };
        roadmap.milestones.push(milestone);
      } else {
        bad.add(l.n, `unexpected section "${h2[1]}" — expected Sequence, Completed, Outside the roadmap or "${P}-M<n>. Title"`);
        section = null;
        skip = badSection = true;
      }
      continue;
    }
    if (h3) {
      closePhase();
      const m = /^(\S+) (.+)$/.exec(h3[1]);
      skip = badSection || section !== "milestone" || !m || !ids.phase.test(m[1]);
      if (skip) {
        if (!badSection) bad.add(l.n, `unexpected heading "${h3[1]}" — expected "${P}-M<n>.<k> Title" inside a milestone`);
        continue;
      }
      phase = { id: m[1], milestoneId: milestone.id, title: m[2], dependsOn: [], body: "", line: l.n };
      milestone.phases.push(phase);
      continue;
    }
    if (skip) continue;
    if (section === null) {
      retiring = !l.fenced && (/^Retired numbers\b/.test(l.text) || retiring && l.text.trim() !== "");
      if (retiring) retired += ` ${l.text}`;
    } else if (section === "sequence") {
      if (l.text.trim() === "" || l.text.startsWith(">")) continue;
      const m = /^\d+\. (\S+)$/.exec(l.text.trim());
      if (m) roadmap.sequence.push(m[1]);
      else bad.add(l.n, `Sequence lines must be "<n>. ${P}-M<n>.<k>"`);
    } else if (section === "completed") {
      const cells = tableCells(l.text);
      if (!cells) continue;
      if (!sawCompletedHeader) {
        sawCompletedHeader = true;
        continue;
      }
      if (cells.length !== 4) {
        bad.add(l.n, "Completed rows need 4 cells: ID, Title, Shipped, Spec / plan");
        continue;
      }
      if (!isDay(cells[2])) bad.add(l.n, `Shipped date "${cells[2]}" is not a day, as YYYY-MM-DD`);
      const row = { id: cells[0], title: cells[1], shipped: cells[2] };
      if (value(cells[3])) row.ref = value(cells[3]);
      roadmap.completed.push(row);
    } else if (section === "outside") {
      const next = /^Next X: (\d+)$/.exec(l.text.trim());
      if (next) {
        roadmap.nextX = Number(next[1]);
        continue;
      }
      const cells = tableCells(l.text);
      if (!cells) continue;
      if (!sawOutsideHeader) {
        sawOutsideHeader = true;
        continue;
      }
      if (cells.length !== 4) {
        bad.add(l.n, "Outside the roadmap rows need 4 cells: ID, Title, Spec, Plan");
        continue;
      }
      const row = { id: cells[0], title: cells[1] };
      if (value(cells[2])) row.spec = value(cells[2]);
      if (value(cells[3])) row.plan = value(cells[3]);
      roadmap.outside.push(row);
    } else if (phase) {
      const f = !l.fenced && FIELD.exec(l.text);
      if (f) applyPhaseField(phase, f[1], f[2], l.n, kinds, bad);
      if (!f || !UI_FIELDS.has(f[1])) body.push(l.text);
    } else if (milestone) {
      summary.push(l.text);
    }
  }
  closeMilestone();
  roadmap.retired = retired.replace(/\b(?:now|into|as|to|by)\s+[`*[]*[\w.-]+/g, "").split(/[^\w.-]+/).map((word) => word.replace(/\.$/, "")).filter((word) => ids.roadmap.test(word));
  if (sawOutside && !Number.isInteger(roadmap.nextX)) bad.add(1, 'Outside the roadmap is missing its "Next X: <n>" line');
  bad.done(validateRoadmap(roadmap));
  for (const m of roadmap.milestones) for (const p of m.phases) delete p.line;
  return roadmap;
}
function applyPhaseField(phase, label, raw, n, kinds, bad) {
  const v = value(raw);
  if (label === "Status") {
    if (!PHASE_STATUSES.includes(v)) bad.add(n, `${phase.id} status "${raw.trim()}" is not one of ${PHASE_STATUSES.join(" | ")}`);
    phase.status = v;
  } else if (label === "Kind") {
    if (!kinds.includes(v)) bad.add(n, `${phase.id} kind "${raw.trim()}" is not one of ${kinds.join(" | ")}`);
    phase.kind = v;
  } else if (label === "Goal") phase.goal = v;
  else if (label === "Not in scope") {
    if (v) phase.notInScope = v;
  } else if (label === "Depends on") phase.dependsOn = v ? v.split(",").map((s) => s.trim()).filter(Boolean) : [];
  else if (label === "Spec") {
    if (v) phase.spec = v;
  } else if (label === "Plan") {
    if (v) [phase.plan] = phase.plans = v.split(",").map((s) => s.trim()).filter(Boolean);
  }
}
function validateRoadmap(roadmap) {
  const ids = olderIdPatterns(roadmap.prefix);
  const P = ids.prefix;
  const problems = [];
  const open = roadmap.milestones.flatMap((m) => m.phases);
  const outside = roadmap.outside ?? [];
  const seen = /* @__PURE__ */ new Set();
  for (const id of [...roadmap.milestones.map((m) => m.id), ...open.map((p) => p.id), ...roadmap.completed.map((c) => c.id), ...outside.map((o) => o.id)]) {
    if (seen.has(id)) problems.push(`duplicate id ${id}`);
    seen.add(id);
  }
  for (const c of roadmap.completed) if (!ids.phase.test(c.id)) problems.push(`Completed id "${c.id}" is not ${P}-M<n>.<k>`);
  for (const o of outside) {
    const x = ids.x.exec(o.id);
    if (!x) problems.push(`Outside the roadmap id "${o.id}" is not ${P}-X<n>`);
    if (!o.title) problems.push(`${o.id} has no title`);
    if (!o.spec && !o.plan) problems.push(`${o.id} names neither a spec or plan`);
    if (Number.isInteger(roadmap.nextX) && x && Number(x[1]) >= roadmap.nextX) problems.push(`Next X ${roadmap.nextX} must be greater than ${o.id}`);
  }
  for (const m of roadmap.milestones) {
    if (m.phases.length === 0) problems.push(`${m.id} has no open phase — add one or delete the milestone`);
    if (!m.summary) problems.push(`${m.id} has no summary paragraph`);
    for (const p of m.phases) {
      if (!p.id.startsWith(`${m.id}.`)) problems.push(`${p.id} sits under ${m.id} but its id does not start with ${m.id}.`);
      if (!p.status) problems.push(`${p.id} is missing Status`);
      if (!p.kind) problems.push(`${p.id} is missing Kind`);
      if (!p.goal) problems.push(`${p.id} is missing Goal`);
      if (p.plans && new Set(p.plans).size !== p.plans.length) problems.push(`${p.id} names a plan twice`);
      if (p.status === "not started" && (p.spec || p.plan)) problems.push(`${p.id} is not started but names a spec or plan`);
      if (p.status === "specified" && (!p.spec || p.plan)) problems.push(`${p.id} is specified: needs a Spec and no Plan`);
      if ((p.status === "planned" || p.status === "in progress") && (!p.spec || !p.plan)) problems.push(`${p.id} is ${p.status}: needs both Spec and Plan`);
      for (const dep of p.dependsOn) if (ids.phase.test(dep) && !seen.has(dep)) problems.push(`${p.id} depends on unknown phase ${dep}`);
    }
  }
  const openIds = new Set(open.map((p) => p.id));
  const inSequence = /* @__PURE__ */ new Set();
  for (const id of roadmap.sequence) {
    if (!openIds.has(id)) problems.push(`${id} is in Sequence but is not an open phase`);
    if (inSequence.has(id)) problems.push(`${id} appears twice in Sequence`);
    inSequence.add(id);
  }
  for (const id of openIds) if (!inSequence.has(id)) problems.push(`${id} is open but missing from Sequence`);
  return problems;
}
function parseOlderTodos(markdown, { file = "TODO.md", older: older2 } = {}) {
  const lines2 = scan(markdown);
  const bad = collector(file);
  const reviewedAt = headerDate(lines2, bad);
  const { prefix, areas, sources } = olderSettingsOf(markdown, ["prefix", "areas", "sources"], bad, older2);
  const ids = olderIdPatterns(prefix);
  const list = { reviewedAt, prefix, areas, sources, nextId: NaN, todos: [] };
  let todo = null;
  let body = [];
  const close = () => {
    if (!todo) return;
    todo.body = trimBlank(body);
    body = [];
    todo = null;
  };
  for (const l of lines2) {
    const h2 = !l.fenced && /^## (.+?)\s*$/.exec(l.text);
    if (h2) {
      close();
      const m = /^(\S+) (.+)$/.exec(h2[1]);
      const n = m && ids.todo.exec(m[1]);
      if (!n) {
        bad.add(l.n, `heading "${h2[1]}" is not "${ids.prefix}-<n> Title"`);
        continue;
      }
      todo = { id: m[1], number: Number(n[1]), title: m[2], body: "" };
      list.todos.push(todo);
      continue;
    }
    if (!todo) {
      const next = /^Next ID: (\d+)$/.exec(l.text);
      if (next) list.nextId = Number(next[1]);
      continue;
    }
    const f = !l.fenced && FIELD.exec(l.text);
    if (f && f[1] === "Area") {
      if (!areas.includes(f[2].trim())) bad.add(l.n, `${todo.id} area "${f[2].trim()}" is not one of ${areas.join(" | ")}`);
      todo.area = f[2].trim();
    } else if (f && f[1] === "Source") todo.source = f[2].trim();
    else if (f && f[1] === "Added") {
      if (!isDay(f[2].trim())) bad.add(l.n, `${todo.id} Added "${f[2].trim()}" is not a day, as YYYY-MM-DD`);
      todo.added = f[2].trim();
    } else body.push(l.text);
  }
  close();
  bad.done(validateTodos(list));
  return list;
}
function validateTodos(list) {
  const problems = [];
  if (!Number.isInteger(list.nextId)) problems.push('missing "Next ID: <n>" line');
  const seen = /* @__PURE__ */ new Set();
  for (const t of list.todos) {
    if (seen.has(t.number)) problems.push(`duplicate id ${t.id}`);
    seen.add(t.number);
    for (const field of ["area", "source", "added"]) {
      if (!t[field]) problems.push(`${t.id} is missing ${field[0].toUpperCase()}${field.slice(1)}`);
    }
    if (Number.isInteger(list.nextId) && t.number >= list.nextId) problems.push(`Next ID ${list.nextId} must be greater than ${t.id}`);
  }
  return problems;
}
const ISSUE_SOURCE = "issues";
const BUG = "bug";
const cell = (text) => text.replace(/\s*\n\s*/g, " ").replace(/(?<!\\)\|/g, "\\|").trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const latest = (dates) => dates.filter(Boolean).sort().at(-1);
const datesIn = (text) => text?.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
const needsMove = ({ paths, exists, read }) => [paths.roadmap, paths.todo].some((file) => exists(file) && isOlderList(read(file)));
function planMove({ repo, issues, answers = /* @__PURE__ */ new Map(), today: today2, history = () => "", changed = () => void 0, random }) {
  const { paths, read, exists, specDirs, held } = repo;
  for (const [name, file] of [["roadmap", paths.roadmap], ["TODO list", paths.todo]])
    if (!exists(file)) throw new Error(`${file} is not there: write the ${name} first (document-repo), then move the lists`);
  if (exists(paths.completed)) throw new Error(`${paths.completed} is already there, and the move writes the log: move what it holds elsewhere first`);
  const texts = new Map([paths.roadmap, paths.todo].map((file) => [file, read(file)]));
  const roadmap = parseOlderRoadmap(texts.get(paths.roadmap), { file: paths.roadmap });
  const todos = parseOlderTodos(texts.get(paths.todo), { file: paths.todo });
  if (roadmap.prefix !== todos.prefix) throw new Error(`${paths.todo} Prefix ${todos.prefix} is not ${roadmap.prefix}, the Prefix of ${paths.roadmap}: a repository has one`);
  const several = roadmap.milestones.flatMap((m) => m.phases).filter((p) => p.plans?.length > 1);
  if (several.length > 0)
    throw new Error(`an item has one plan at a time now, and ${several.map((p) => `${p.id} names ${p.plans.length}`).join(", ")}: give each further plan a phase of its own, or mark it superseded, then move the lists`);
  const markdown = repo.files().filter((f) => f.endsWith(".md"));
  const everything = markdown.map((file) => read(file)).join("\n");
  const made = /* @__PURE__ */ new Set();
  const guid = () => {
    const next = newGuid((g) => made.has(g) || everything.includes(g), random);
    made.add(next);
    return next;
  };
  const kinds = roadmap.kinds.includes(BUG) ? roadmap.kinds : [...roadmap.kinds, BUG];
  const specFiles = held(...specDirs).filter((f) => f.endsWith(".md"));
  const { specStatus } = readSpecs({ specDirs, specDocs: specFiles.map((file) => ({ path: file, markdown: read(file) })), older: true });
  const documents = new Map(specStatus.map((row) => [row.path, row]));
  const questions = [];
  const ask = (id, about, question, choices, hint) => {
    const answer = answers.get(id);
    if (choices.includes(answer)) return answer;
    questions.push({ id, about, question, choices, ...hint ? { hint } : {}, answer: null });
    return void 0;
  };
  const outside = roadmap.outside.map((row) => {
    const own = [row.spec, row.plan].filter(Boolean);
    const states = own.map((file) => documents.get(file)?.state);
    let outcome;
    const isOpen = states.some((s) => [...ACTIVE_SPEC_STATES, "blocked"].includes(s));
    if (isOpen && states.includes("implemented"))
      outcome = ask(`outcome ${row.id}`, `${row.id} ${row.title}`, `One of its documents is implemented and one is not (${own.map((file) => `${file}: ${documents.get(file)?.state}`).join(", ")}): is it completed, dropped or open?`, ["completed", "dropped", "open"]);
    else if (isOpen) outcome = "open";
    else if (states.includes("implemented")) outcome = "completed";
    else if (states.length > 0 && states.every((s) => s === "superseded")) outcome = "dropped";
    else outcome = ask(`outcome ${row.id}`, `${row.id} ${row.title}`, `Its documents (${own.join(", ")}) do not say: is it completed, dropped or open?`, ["completed", "dropped", "open"]);
    const isClosed = (file) => CLOSED_SPEC_STATES.includes(documents.get(file)?.state);
    const [spec, plan] = [row.spec, row.plan].map((file) => file && isClosed(file) ? void 0 : file);
    const body = own.filter(isClosed).map((file) => `An earlier document of it: ${file} (${documents.get(file).state})`).join("\n");
    return { ...row, documents: own, outcome, ...outcome === "open" ? { spec, plan, body } : {} };
  });
  const reopened = outside.filter((row) => row.outcome === "open");
  const phases = roadmap.milestones.flatMap((m) => m.phases);
  const area = new Map(phases.map((p) => [p.id, ask(`area ${p.id}`, `${p.id} ${p.title}`, `Which part of the repository is it about (the "Areas:" line of ${paths.todo})?`, [...todos.areas])]));
  const kind = new Map([...todos.todos, ...reopened].map((t) => [t.id, ask(`kind ${t.id}`, `${t.id} ${t.title}`, `What kind of work is it (the "Kinds:" line of ${paths.roadmap}, with ${BUG} for a known problem)?`, [...kinds])]));
  for (const row of reopened) area.set(row.id, ask(`area ${row.id}`, `${row.id} ${row.title}`, "Which part of the repository is it about?", [...todos.areas]));
  const statusOf = new Map(phases.flatMap((p) => [p.spec, p.plan].filter(Boolean).map((file) => [file, `${p.id} is "${p.status}"`])));
  const direct = specStatus.filter((row) => specDirs.includes(path.posix.dirname(row.path)));
  const approved = /* @__PURE__ */ new Set();
  for (const row of direct.filter((r) => ["draft", "under-review", "blocked"].includes(r.state)))
    if (ask(`approved ${row.path}`, `${row.path} "${row.title}"`, `It is ${row.state}. Is it settled, so that it may be built as it stands?`, ["yes", "no"], statusOf.get(row.path)) === "yes") approved.add(row.path);
  const issueList = issues !== void 0 && exists(issues) ? readIssues(read(issues)) : void 0;
  for (const issue of issueList?.issues ?? []) {
    if (todos.areas.includes(issue.area)) continue;
    const told = value(issue.area ?? "");
    issue.area = ask(`area issue ${issue.title}`, `${issues}: ${issue.title}`, `Its area is "${told ?? ""}", which is not one of the TODO list's: which is it?`, [...todos.areas]);
    if (told) issue.body = [issue.body, `Its area was given as: ${told}`].filter(Boolean).join("\n\n");
  }
  const known = new Set([...phases, ...roadmap.completed, ...outside, ...roadmap.milestones].map((row) => row.id));
  let settled = false;
  const settle = (id, said2, choices) => {
    settled = true;
    return ask(`retired ${id}`, `${paths.roadmap}, "Retired numbers": ${said2}`, `What became of ${id}?`, choices);
  };
  const retired = retiredRows({ markdown: texts.get(paths.roadmap), prefix: roadmap.prefix, known, history: history(paths.roadmap), today: today2, settle });
  if (questions.length > 0) return { questions };
  const notes = [];
  const files = /* @__PURE__ */ new Map();
  const waits = /* @__PURE__ */ new Map();
  for (const row of direct) {
    const states = { from: row.state, to: approved.has(row.path) ? "approved" : row.state === "blocked" ? "draft" : row.state };
    if (states.from === states.to && row.blockedOn === void 0) continue;
    files.set(row.path, withState(read(row.path), states.to));
    if (row.blockedOn === void 0) continue;
    const [id] = documentIds(parseFrontMatter(read(row.path), row.path).body);
    const open = [...phases, ...reopened].filter((item) => item.id === id || item.spec === row.path || item.plan === row.path).map((item) => item.id);
    if (states.from === "blocked") for (const of of open) waits.set(of, [...waits.get(of) ?? [], row.blockedOn.trim().replace(/\s+/g, " ").replace(/,/g, ";")]);
    if (open.length === 0 || states.from !== "blocked")
      notes.push(`${row.path} said "blockedOn: ${row.blockedOn}", which is gone from it: ${open.join(" and ") || (id ?? "its item")} is ${open.length > 0 ? "open and it was not blocked" : "not open"}, so nothing took it over`);
  }
  const closed = [
    ...roadmap.completed.map((row) => ({ id: row.id, title: row.title, outcome: "completed", date: row.shipped, reference: row.ref })),
    ...outside.filter((row) => row.outcome !== "open").map((row) => ({
      id: row.id,
      title: row.title,
      outcome: row.outcome,
      date: latest(row.documents.flatMap((file) => datesIn(documents.get(file)?.evidence))) ?? latest(row.documents.map(changed)) ?? today2,
      reference: row.documents.join(", ")
    })),
    ...retired
  ];
  closed.push(...closedMilestones({ closed, roadmap, history: history(paths.roadmap) }));
  closed.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const moved = moveRoadmap(texts.get(paths.roadmap), { roadmap, kinds, area, waits, guid });
  files.set(paths.roadmap, dated(moved.text, today2));
  const entries = [
    ...reopened.map((row) => ({
      id: row.id,
      title: row.title,
      kind: kind.get(row.id),
      area: area.get(row.id),
      source: row.documents[0],
      added: datesIn(row.documents[0])[0] ?? changed(row.documents[0]) ?? today2,
      blockedBy: waits.get(row.id)?.join(", "),
      spec: row.spec,
      plan: row.plan,
      body: row.body
    })),
    ...(issueList?.issues ?? []).map((issue) => ({ ...issue, id: `${roadmap.prefix}-X-${guid()}`, kind: BUG, source: ISSUE_SOURCE, added: isDay(issue.added ?? "") ? issue.added : today2 }))
  ];
  const sources = issueList?.issues.length && !todos.sources.includes(ISSUE_SOURCE) ? [...todos.sources, ISSUE_SOURCE] : void 0;
  files.set(paths.todo, dated(moveTodos(texts.get(paths.todo), { kind, entries, sources }), today2));
  files.set(paths.completed, logText({ rows: closed, oldIds: lastIds({ roadmap, todos, closed }), today: today2 }));
  if (issueList) files.set(issues, null);
  const said = retiredText(texts.get(paths.roadmap));
  const left = [...said && (retired.length === 0 || settled) ? [{ from: `${paths.roadmap}, "Retired numbers"`, text: said }] : [], ...moved.left, ...issueList?.intro ? [{ from: `${issues}, its introduction`, text: issueList.intro }] : []];
  if (left.length > 0) {
    const at = `${TO_REVIEW_DIR}/moved-lists.md`;
    const before = exists(at) ? `${read(at).trimEnd()}
` : "# Left by the move of the lists\n\nWhat the lists said that has no place in their format since 0.8.0. Put it where it belongs, or delete it.\n";
    files.set(at, `${before}${left.map(({ from, text }) => `
## ${from} (${today2})

${text}
`).join("")}`);
    notes.push(`${at} holds ${plural(left.length, "text")} with no place in the new format`);
  }
  for (const file of [paths.roadmap, paths.todo])
    for (const { n, text } of introOf(files.get(file)))
      if (/\*\*Completed\*\*|"Completed"|Outside the roadmap|Retired numbers|Next (?:ID|X)|-X?<n>|-M<n>|never reused|deletes? (?:it|an entry)|entry deletes/i.test(text)) notes.push(`${file}:${n}: its introduction tells the older format: ${text.trim()}`);
  if (issueList) notes.push(...mentionsOf(path.posix.basename(issues), { markdown, read, exists, except: [issues, paths.roadmap, paths.todo, ...specFiles] }));
  const summary = `${plural(phases.length, "phase")} and ${plural(todos.todos.length, "TODO")} keep their ids; ${plural(closed.length, "row")} in ${paths.completed}; ${plural(reopened.length, "open row")} from outside the roadmap and ${plural(issueList?.issues.length ?? 0, "issue")} are TODOs`;
  return { files, notes, summary };
}
const dated = (markdown, day) => markdown.replace(/^Reviewed: .*$/m, `Reviewed: ${day}`);
function introOf(markdown) {
  const lines2 = scan(markdown);
  const end = lines2.findIndex((l) => !l.fenced && l.text.startsWith("## "));
  return (end === -1 ? lines2 : lines2.slice(0, end)).filter((l) => !l.fenced && !/^(?:Reviewed|Prefix|Kinds|Areas|Sources):/.test(l.text));
}
function withState(markdown, state) {
  const [, block] = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  const lines2 = block.split("\n");
  const out = [];
  let dropping = false;
  for (const line of lines2) {
    if (/^\S/.test(line)) dropping = /^blockedOn:/.test(line);
    if (!dropping) out.push(line.replace(/^state:.*?(\r?)$/, `state: ${state}$1`));
  }
  return markdown.replace(block, () => out.join("\n"));
}
function moveRoadmap(markdown, { roadmap, kinds, area, waits, guid }) {
  const ids = olderIdPatterns(roadmap.prefix);
  const out = [];
  const left = /* @__PURE__ */ new Map();
  let removed = null;
  let phase = null;
  let retiring = false;
  let inIntro = true;
  const named = /* @__PURE__ */ new Set();
  const blockedBy = (before) => {
    named.add(phase);
    const all = [before, ...waits.get(phase) ?? []].filter(Boolean);
    return all.length > 0 ? [`- **Blocked by:** ${all.join(", ")}`] : [];
  };
  for (const { text: text2, fenced } of scan(markdown)) {
    const h2 = !fenced && /^## (.+?)\s*$/.exec(text2);
    const h3 = !fenced && /^### (\S+) /.exec(text2);
    if (h2) {
      removed = ["Completed", "Outside the roadmap"].includes(h2[1]) ? h2[1] : null;
      phase = null;
      inIntro = false;
      if (removed) {
        left.set(removed, []);
        continue;
      }
      out.push(text2);
      const id = /^(\S+)\. /.exec(h2[1])?.[1];
      if (id && ids.milestone.test(id)) out.push("", `Guid: ${guid()}`);
      continue;
    }
    if (removed) {
      if (!fenced && (/^\s*\|.*\|\s*$/.test(text2) || /^Next X: \d+$/.test(text2.trim()))) continue;
      left.get(removed).push(text2);
      continue;
    }
    if (inIntro && !fenced) {
      retiring = /^Retired numbers\b/.test(text2) || retiring && text2.trim() !== "";
      if (retiring) continue;
      if (text2.trim() === "" && out.at(-1)?.trim() === "") continue;
    }
    if (h3) {
      phase = h3[1];
      out.push(text2);
      continue;
    }
    const f = phase && !fenced && FIELD.exec(text2);
    if (!f) out.push(text2);
    else if (f[1] === "Status") continue;
    else if (f[1] === "Kind") out.push(text2, `- **Area:** ${area.get(phase)}`);
    else if (f[1] === "Depends on") out.push(...blockedBy(value(f[2])));
    else {
      if (f[1] === "Spec" && waits.has(phase) && !named.has(phase)) out.push(...blockedBy());
      if (!(["Not in scope", "Spec", "Plan"].includes(f[1]) && value(f[2]) === void 0)) out.push(text2);
    }
  }
  const text = `${trimBlank(out)}
`.replace(/^Kinds:.*$/m, `Kinds: ${kinds.join(", ")}`);
  return { text, left: [...left].map(([title, lines2]) => ({ from: `ROADMAP.md, "${title}"`, text: trimBlank(lines2) })).filter((l) => l.text !== "") };
}
function moveTodos(markdown, { kind, entries, sources }) {
  const out = [];
  let todo = null;
  let named = false;
  const lines2 = scan(markdown);
  const placeholder = entries.length > 0 && lines2.some((l) => !l.fenced && l.text.startsWith("> **Not generated yet.**"));
  for (const { text, fenced } of lines2) {
    if (!fenced && !todo && /^Next ID: \d+\s*$/.test(text)) continue;
    if (!fenced && placeholder && /^> \*\*(?:Not generated yet\.|To fill:)\*\*/.test(text)) continue;
    const h2 = !fenced && /^## (\S+) /.exec(text);
    if (h2) {
      todo = h2[1];
      named = false;
    }
    if (todo && !named && !fenced && FIELD.test(text)) {
      out.push(`- **Kind:** ${kind.get(todo)}`);
      named = true;
    }
    out.push(text);
  }
  let moved = trimBlank(out);
  if (sources) {
    const line = `Sources: ${sources.join(", ")}`;
    const settings = readSettings(moved);
    moved = settings.written.has("sources") ? moved.replace(/^Sources:.*$/m, line) : moved.replace(/^Areas:.*$/m, (areas) => `${areas}
${line}`);
  }
  return `${[moved, ...entries.map(entryText)].join("\n\n")}
`;
}
const FIELDS = [["Kind", "kind"], ["Area", "area"], ["Source", "source"], ["Added", "added"], ["Workaround", "workaround"], ["Blocked by", "blockedBy"], ["Spec", "spec"], ["Plan", "plan"]];
const entryText = (entry) => [`## ${entry.id} ${entry.title}`, "", ...FIELDS.filter(([, key]) => entry[key]).map(([name, key]) => `- **${name}:** ${entry[key]}`), ...entry.body ? ["", entry.body] : []].join("\n");
function readIssues(markdown) {
  const issues = [];
  const intro = [];
  let current = null;
  let field = null;
  for (const { text, fenced } of scan(markdown)) {
    const h2 = !fenced && /^## (.+?)\s*$/.exec(text);
    if (h2) {
      current = { title: h2[1], lines: [], values: {} };
      issues.push(current);
      field = null;
      continue;
    }
    if (!current) {
      if (!/^(?:# |Reviewed: |> \*\*(?:Not generated yet|To fill))/.test(text)) intro.push(text);
      continue;
    }
    const f = !fenced && /^(?:Area|Found|Workaround|Fix)$/.test(FIELD.exec(text)?.[1] ?? "") ? FIELD.exec(text) : null;
    if (f) current.values[field = f[1]] = f[2].trim();
    else if (field && /^\s+\S/.test(text)) current.values[field] += ` ${text.trim()}`;
    else {
      field = null;
      current.lines.push(text);
    }
  }
  const own = trimBlank(intro).split(/\n\s*\n/).filter((p) => !/^Known problems and limits in what exists today\./.test(p.trim())).join("\n\n").trim();
  return {
    intro: own || void 0,
    issues: issues.map(({ title, lines: lines2, values }) => {
      const fix = value(values.Fix ?? "");
      return { title, area: values.Area, added: values.Found, workaround: value(values.Workaround ?? ""), body: [trimBlank(lines2), fix && `What would fix it: ${fix}`].filter(Boolean).join("\n\n") };
    })
  };
}
function titlesIn(history, prefix) {
  const titles = /* @__PURE__ */ new Map();
  for (const line of history.split("\n")) {
    const m = /^[-+ ](?:##|###) (?:([A-Z][A-Z0-9]*)-)?([MX][\d.]*\d)\.? (.+?)\s*$/.exec(line) ?? /^[-+ ]\|\s*(?:([A-Z][A-Z0-9]*)-)?([MX][\d.]*\d)\s*\|\s*(.+?)\s*(?<!\\)\|/.exec(line);
    if (!m || (m[1] ?? prefix) !== prefix) continue;
    const id = `${prefix}-${m[2]}`;
    if (!titles.has(id)) titles.set(id, m[3].replace(/\\\|/g, "|"));
  }
  return titles;
}
const NO_TITLE = "(title not recorded)";
const GIVEN_UP = /\b(?:drop|cancel|abandon|withdr[ae]w|reject|scrap|give[ns]? up|gave up|never (?:built|started|done|made)|not (?:needed|wanted|built|done)|no longer (?:needed|wanted))/i;
const NOT_GIVEN_UP = /(?:\b(?:not|never|nor)|n['’]t)\s+(?:\w+\s+)?(?:drop|cancel|abandon|withdr[ae]w|reject|scrap|give[ns]? up)|(?<!\b(?:not|never) )\b(?:shipped|completed|delivered|released|finished)\b/i;
function retiredText(markdown) {
  const lines2 = introOf(markdown).map((l) => l.text);
  const start = lines2.findIndex((l) => /^Retired numbers\b/.test(l));
  if (start === -1) return void 0;
  const end = lines2.findIndex((l, i) => i > start && l.trim() === "");
  return lines2.slice(start, end === -1 ? void 0 : end).join(" ").replace(/^Retired numbers[^:]*:?\s*/, "");
}
function retiredRows({ markdown, prefix, known = /* @__PURE__ */ new Set(), history, today: today2, settle = () => void 0 }) {
  const text = retiredText(markdown) ?? "";
  const titles = titlesIn(history, prefix);
  const form = `(?:${prefix}-)?((?:M\\d+(?:\\.\\d+)?|X\\d+))(?![\\w-]|\\.\\d)`;
  const became = `\\b(?:now|into|as|to|by|renamed|renumbered|became|becomes)\\s+[\`*[]*`;
  const named = [...new Set([...text.matchAll(new RegExp(`(?<![\\w-])${form}`, "g"))].map((m) => `${prefix}-${m[1]}`))];
  const read = (left) => {
    const places = [...text.matchAll(new RegExp(`(?<![\\w-])(?<!${became})${form}`, "g"))].map((m) => ({ id: `${prefix}-${m[1]}`, at: m.index, end: m.index + m[0].length })).filter(({ id }, i, all) => !known.has(id) && !left.has(id) && all.findIndex((p) => p.id === id) === i);
    const words = places.map(({ end }, i) => text.slice(end, places[i + 1]?.at).replace(/^[\s`*\])]*[,;:—–-]*\s*/, "").replace(/[\s`*[(]*$/, "").replace(/[;,]$/, ""));
    const rows3 = [];
    for (let i = places.length - 1; i >= 0; i--) {
      const said = /^(?:and|or)?$/.test(words[i]) ? rows3[0]?.said ?? "" : words[i];
      const to = new RegExp(`${became}${form}`).exec(said)?.[1];
      rows3.unshift({ id: places[i].id, said, became: to && `${prefix}-${to}` });
    }
    return rows3;
  };
  const answers = /* @__PURE__ */ new Map();
  for (const { id, said, became: to } of read(/* @__PURE__ */ new Set()))
    if ((GIVEN_UP.test(said) && !NOT_GIVEN_UP.test(said)) === Boolean(to)) answers.set(id, settle(id, text, ["dropped", "completed", "not retired", ...named.filter((other) => other !== id).map((other) => `became ${other}`)]));
  const rows2 = read(new Set([...answers].filter(([, answer]) => answer === "not retired").map(([id]) => id))).map((row) => {
    const answer = answers.get(row.id);
    return answer === void 0 ? row : { ...row, became: /^became (.+)$/.exec(answer)?.[1], completed: answer === "completed" };
  });
  let last;
  return rows2.map(({ id, said, became: to, completed }) => {
    const [own] = datesIn(said);
    const date = own ?? (/\bsame day\b/.test(said) ? last : void 0);
    last = date ?? last;
    return {
      id,
      title: titles.get(id) ?? NO_TITLE,
      outcome: to ? "promoted" : completed ? "completed" : "dropped",
      date: date ?? today2,
      reference: to,
      note: [said, date ? "" : "its day was not recorded: this is the day of the move"].filter(Boolean).join("; ")
    };
  });
}
function closedMilestones({ closed, roadmap, history }) {
  const open = /* @__PURE__ */ new Set([...roadmap.milestones.map((m) => m.id), ...closed.map((row) => row.id)]);
  const titles = titlesIn(history, roadmap.prefix);
  const own = Map.groupBy(closed.filter((row) => row.outcome === "completed" && parseId(row.id).kind === "phase"), (row) => parseId(row.id).milestone);
  return [...own].filter(([id]) => !open.has(id) && titles.has(id)).map(([id, rows2]) => ({ id, title: titles.get(id), outcome: "completed", date: latest(rows2.map((r) => r.date)) }));
}
function lastIds({ roadmap, todos, closed }) {
  const P = roadmap.prefix;
  const last = [];
  if (todos.nextId > 1) last.push(`${P}-${todos.nextId - 1}`);
  if (roadmap.nextX > 1) last.push(`${P}-X${roadmap.nextX - 1}`);
  for (const m of roadmap.milestones) {
    const numbers = [...m.phases, ...closed].map((row) => parseId(row.id)).filter((id) => id.kind === "phase" && id.milestone === m.id).map((id) => id.number);
    last.push(`${m.id}.${Math.max(...numbers)}`);
  }
  return last;
}
function logText({ rows: rows2, oldIds, today: today2 }) {
  return `# Completed

Reviewed: ${today2}
${oldIds.length > 0 ? `Old ids end at: ${oldIds.join(", ")}
` : ""}
${LOG_INTRO}

| ID | Title | Outcome | Date | Reference | Note |
| --- | --- | --- | --- | --- | --- |
${rows2.map((r) => `| ${[r.id, r.title, r.outcome, r.date, r.reference ?? "", r.note ?? ""].map(cell).join(" | ")} |
`).join("")}`;
}
const LOG_INTRO = `Every item that is no longer open, a row each: ${OUTCOMES[0]}, ${OUTCOMES[1]} to another item, or ${OUTCOMES[2]}. The branch that closes
an item takes it off its list and adds its row at the end, in one commit. When two branches add a row, keep both.`;
function mentionsOf(name, { markdown, read, exists, except }) {
  const found = [];
  const kits = (file) => path.posix.basename(file) === "SKILL.md" && exists(`${path.posix.dirname(file)}/scripts/check-process.mjs`);
  for (const file of markdown.filter((f) => !except.includes(f) && !inToReview(f) && !kits(f)))
    read(file).split("\n").forEach((text, i) => {
      if (text.includes(name)) found.push(`${file}:${i + 1}: names ${name}, which is gone: ${text.trim().slice(0, 120)}`);
    });
  return found;
}
function guidsTaken(repo) {
  const all = repo.files().filter((f) => f.endsWith(".md")).map(repo.read).join("\n");
  return (guid) => all.includes(guid);
}
const highest = (ids) => Math.max(0, ...ids.map((id) => parseId(id).number));
function newId({ kind, of, prefix, roadmap, log: log2, taken, random }) {
  const guid = newGuid(taken, random);
  if (kind === "todo") return `${prefix}-X-${guid}`;
  if (kind === "milestone") return `${prefix}-M-${guid}`;
  if (kind !== "phase") throw new Error(`--new-id takes todo, milestone or phase, not ${JSON.stringify(kind)}`);
  if (!roadmap) throw new Error("--new-id phase needs a roadmap that is right: check it first");
  const milestone = roadmap.milestones.find((m) => m.id === of || m.guid === of);
  if (!milestone && parseId(of)?.kind === "milestone" && !parseId(of).older) return `${prefix}-M-1-${parseId(of).guid}-${guid}`;
  if (!milestone) throw new Error(`--new-id phase takes its milestone (${roadmap.milestones.map((m) => m.id).join(", ") || "the roadmap has none"}), not ${JSON.stringify(of)}`);
  const { numbered } = itemsOf({ roadmap, todos: null, log: log2 });
  return `${prefix}-M-${highest(numbered.get(milestone.guid) ?? []) + 1}-${milestone.guid}-${guid}`;
}
function placed(markdown, prefix) {
  const ids = idPatterns(prefix);
  const phases = [];
  let milestone;
  for (const { text, fenced } of scan(markdown)) {
    if (fenced) continue;
    const [, mark, id] = /^(##|###) (\S+?)\.? /.exec(text) ?? [];
    if (mark === "##") milestone = ids.milestone.test(id) ? { id, guid: parseId(id).guid } : void 0;
    else if (mark === "###" && milestone && ids.phase.test(id)) phases.push({ id, milestone });
    const own = /^Guid: *(\S+)/.exec(text)?.[1];
    if (own && milestone && !milestone.guid) milestone.guid = own;
  }
  return phases;
}
function renumber({ id, to, prefix, markdown, texts, log: log2 }) {
  if (parseId(id)?.kind !== "phase" || parseId(id).older) throw new Error(`--renumber takes a phase's id (${idForms(prefix).phase}), not ${JSON.stringify(id)}: a counted id keeps its number for life`);
  const phases = placed(markdown, prefix);
  const own = phases.find((p) => itemKey(p.id) === itemKey(id));
  if (!own) throw new Error(`${id} is no open phase of the roadmap`);
  const { guid, number } = parseId(own.id);
  const others = [
    ...phases.filter((p) => p !== own && p.milestone === own.milestone).map((p) => p.id),
    ...(log2?.rows ?? []).map((row) => row.id).filter((other) => parseId(other).kind === "phase" && [own.milestone.guid, own.milestone.id].includes(parseId(other).milestone))
  ];
  const used = others.map((other) => parseId(other).number);
  const next = to ?? (used.includes(number) ? highest(others) + 1 : number);
  if (used.includes(next)) throw new Error(`phase ${next} of ${own.milestone.id} is ${others.find((other) => parseId(other).number === next)}`);
  const now = `${prefix}-M-${next}-${own.milestone.guid}-${guid}`;
  const mention = new RegExp(`(?<![\\w-])${prefix}-M-\\d+-[0-9a-z]{7}-${guid}(?![0-9a-z])`, "gi");
  const files = /* @__PURE__ */ new Map();
  for (const [file, text] of texts) {
    const changed = text.replace(mention, (was) => was.startsWith(prefix) ? now : now.toLowerCase());
    if (changed !== text) files.set(file, changed);
  }
  return { from: own.id, to: now, files };
}
function roadmapOrNull(markdown, file) {
  try {
    return parseRoadmap(markdown, { file });
  } catch {
    return null;
  }
}
const after = (argv, name) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : void 0;
function listsOf({ paths, exists, read }) {
  const prefix = [paths.roadmap, paths.todo].map((file) => exists(file) ? readSettings(read(file)).prefix : void 0).find(Boolean);
  if (prefix === void 0) throw new Error(`neither ${paths.roadmap} nor ${paths.todo} has a "Prefix:" line`);
  const markdown = exists(paths.roadmap) ? read(paths.roadmap) : "";
  return { prefix, markdown, roadmap: roadmapOrNull(markdown, paths.roadmap), log: exists(paths.completed) ? parseLog(read(paths.completed), { file: paths.completed, prefix }) : null };
}
function printNewId(repo, argv) {
  if (needsMove(repo)) throw new Error("the lists are in the format from before 0.8.0: move them first (--move)");
  const { prefix, roadmap, log: log2 } = listsOf(repo);
  const at = argv.indexOf("--new-id");
  return newId({ kind: argv[at + 1], of: argv[at + 2], prefix, roadmap, log: log2, taken: guidsTaken(repo) });
}
function write({ root, hosted }, files, asked) {
  if (!asked) return;
  if (hosted) throw new Error("this is a hosted folder: write in the repository it hosts");
  const run2 = randomUUID();
  const beside = (at) => `${at}.${run2}.tmp`;
  const all = [...files].map(([file, text]) => ({ at: path.join(root, file), text }));
  const waiting = [];
  const done = [];
  try {
    for (const { at, text } of all.filter((f) => f.text !== null)) {
      mkdirSync(path.dirname(at), { recursive: true });
      waiting.push(beside(at));
      writeFileSync(beside(at), text, { flag: "wx" });
    }
    for (const { at, text } of all.toSorted((a, b) => (a.text === null) - (b.text === null))) {
      const before = existsSync(at) ? readFileSync(at) : null;
      done.push({ at, before });
      if (text === null) rmSync(at);
      else renameSync(beside(at), at);
    }
  } catch (error) {
    for (const { at, before } of done.reverse()) {
      if (before === null) rmSync(at, { force: true });
      else writeFileSync(at, before);
    }
    throw new Error(`nothing is written, every file is as it was: ${error.message}`);
  } finally {
    for (const at of waiting) rmSync(at, { force: true });
  }
}
const HOW = "dry run; --write writes it";
function runRenumber(repo, argv) {
  const { prefix, markdown, log: log2 } = listsOf(repo);
  const number = after(argv, "--to");
  if (argv.includes("--to") && !/^[1-9]\d*$/.test(number ?? "")) throw new Error(`--to takes a number, not ${JSON.stringify(number)}`);
  const texts = new Map(repo.files().filter((f) => f.endsWith(".md")).map((file) => [file, repo.read(file)]));
  const { from, to, files } = renumber({ id: after(argv, "--renumber"), to: number && Number(number), prefix, markdown, texts, log: log2 });
  if (files.size === 0) return `${from} is right as it is`;
  const asked = argv.includes("--write");
  write(repo, files, asked);
  return [`${from} ${asked ? "is" : "would be"} ${to}, in ${files.size} file(s)${asked ? "" : ` (${HOW})`}:`, ...[...files.keys()].map((f) => `  ${f}`)].join("\n");
}
function readAnswers(file) {
  if (file === void 0) return /* @__PURE__ */ new Map();
  const list = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(list)) throw new Error(`${file} is not the list of questions --move printed`);
  return new Map(list.map(({ id, answer }) => [id, answer]));
}
function runMove(repo, argv) {
  const { paths, exists, read, git: git2 } = repo;
  if (!needsMove(repo)) return "nothing to move: the lists are in the format of 0.8.0";
  const asked = argv.includes("--write");
  const issues = [`${DOCUMENTS_DIR}/ISSUES.md`, "ISSUES.md"].find(exists);
  const { questions, files, notes, summary } = planMove({
    repo,
    issues,
    answers: readAnswers(after(argv, "--answers")),
    today,
    history: (file) => git2(["log", "-p", "--format=", "--follow", "--", file]) ?? "",
    changed: (file) => git2(["log", "-1", "--format=%cs", "--", file])?.trim() || void 0
  });
  if (questions) {
    if (argv.includes("--answers")) throw new Error(`${questions.length} question(s) still lack one of their choices as the answer. Fill it in, and add a question the file does not have as { "id": …, "answer": … }:
${questions.map((q) => `  ${q.id}: ${q.choices.join(" | ")}`).join("\n")}`);
    console.error(`${questions.length} question(s) the documents do not answer. Keep them in a file, fill in every "answer" with one of its choices, and run --move --answers <file>. Nothing is written.`);
    return JSON.stringify(questions, null, 2);
  }
  const has = (file) => files.has(file) ? files.get(file) !== null : exists(file);
  const moved = { read: (file) => files.get(file) ?? read(file), exists: has };
  const lists = checkLists({ paths: Object.fromEntries(Object.entries(paths).filter(([, file]) => has(file))), repo: moved });
  const broken = lists.problems.filter((p) => p.startsWith("malformed: ") || p.startsWith("duplicate: "));
  if (broken.length > 0) throw new Error(`the moved lists would not be right, so nothing is written: correct the lists first
${broken.join("\n")}`);
  const documents = documentProblems({ lists, paths, repo: { ...repo, ...moved } });
  write(repo, files, asked);
  return [
    `${asked ? "moved" : `would move (${HOW})`}: ${summary}`,
    ...[...files].map(([file, text]) => `  ${text === null ? "delete" : exists(file) && !asked ? "change" : "write"} ${file}`),
    ...[...lists.problems, ...documents, ...lists.notes, ...notes].map((line) => `left to do: ${line}`)
  ].join("\n");
}
function checkProcess(repo) {
  const { root, settings, documents, specDirs, read, exists, held } = repo;
  const required = settings !== void 0;
  const set2 = checkDocuments({ root, settings, today, paths: documents, required, dated: Object.keys(repo.paths), leftOut: repo.leftOut(), exists, read });
  const planning = checkPlanning(repo);
  const problems = [...set2.problems, ...planning.problems];
  const notes = [...set2.notes, ...planning.notes];
  if (repo.unwritten) notes.unshift(`note: ${repo.unwritten} (package.json wayfinder.config) is not written yet: read as a repository without the workspace, until wayfinder-onboard writes it`);
  if (repo.unread) notes.unshift(`note: ${repo.unread} is checked out neither here nor in the main checkout, so its config was not read: the documents are taken to be in docs/`);
  const kept = keptSpecDirs(repo);
  for (const dir of specDirs.filter((d) => !kept.includes(d) && inSpecDirs(held(d), [d]).length > 0))
    notes.push(`note: not checked: ${dir} holds no document with a state in its front matter (spec-and-plan writes them)`);
  const direct = kept.length > 0 ? inSpecDirs(held(...kept), kept) : [];
  return { problems, notes, placeholders: set2.placeholders, summary: `${planning.lists.summary}; ${direct.length} specs and plans; ${set2.summary}` };
}
async function run(print, options) {
  try {
    console.log(await print(await openRepository(options), process.argv.slice(2)));
  } catch (error) {
    stopped(error);
  }
}
function stopped(error) {
  console.error(error.message.startsWith("wayfinder: ") ? error.message : `wayfinder: ${error.message}`);
  process.exitCode = 1;
}
const listSkills = () => run(({ root, settings, leftOut }) => describeInventory(skillInventory({ root, settings, leftOut: leftOut() })));
const findSigns = () => run(({ root, settings }) => voiceSignLines(findVoiceSigns(settings, root)).join("\n"));
const addIdPrefix = () => run(runAddIdPrefix);
function describePaths({ documents, specDirs, exists }) {
  const [specs, ...plans] = specDirs;
  const rows2 = [...documents.map((doc) => [doc.key, doc.path]), ["specs", specs], ...plans.map((dir) => ["plans", dir])];
  return rows2.map(([name, at]) => `${name}: ${at}${exists(at) ? "" : " (not there yet)"}`).join("\n");
}
async function hook(event) {
  try {
    const { refused, lines: lines2 } = await runHook(event);
    for (const line of lines2) console.error(line);
    if (refused) process.exitCode = REFUSED;
  } catch (error) {
    stopped(error);
  }
}
function pointer({ root }) {
  const { code, lines: lines2 } = movePointer({ root });
  if (code !== 0) throw new Error(lines2.join("\n"));
  return lines2.join("\n");
}
const COMMANDS = { "--pointer": pointer, "--paths": describePaths, "--new-id": printNewId, "--renumber": runRenumber, "--move": runMove };
const check = () => run((repo, argv) => {
  const command = Object.keys(COMMANDS).find((name) => argv.includes(name));
  if (command) return COMMANDS[command](repo, argv);
  const { problems, notes, placeholders, summary } = checkProcess(repo);
  const waiting = placeholders.map(describePlaceholder);
  if (argv.includes("--strict")) problems.push(...waiting.map((line) => `${line} (--strict)`));
  for (const note of notes) console.log(note);
  if (problems.length > 0) throw new Error(`the process documents have ${problems.length} problem(s)
${problems.join("\n")}`);
  return [`process OK — ${summary}`, ...waiting].join("\n");
}, { workspace: !process.argv.includes("--pointer") });
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  await (process.argv[2] === "--hook" ? hook(process.argv[3]) : check());
export {
  addIdPrefix,
  checkProcess,
  findSigns,
  listSkills
};
