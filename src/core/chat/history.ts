// SPDX-FileCopyrightText: 2026 Aneesh Mulye
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Chat history in plugin data, one file per chat (INVARIANTS.md H1–H3).
 * Stores the transcript only; from the context milestone on, a context
 * manifest (paths and hashes), never note contents (DESIGN.md § Privacy).
 */

import { z } from 'zod';
import { type Chip, EMPTY_CONTEXT } from '../context/state';
import type { ModelRef } from '../providers/types';
import { VERDICTS } from '../findings/findings';
import { PRESET_OUTPUTS, PRESET_TOOLS } from '../presets/preset';
import { ATTACHMENT_MODES, DISPLAY_MODES, ModelRefSchema } from '../settings';
import type { Storage } from '../storage';
import type { Chat } from './types';

/** The preset a user message ran, as it was then (INVARIANTS.md H6). */
const PresetSnapshot = z.strictObject({
  id: z.string(),
  name: z.string(),
  icon: z.string(),
  model: ModelRefSchema.optional(),
  tools: z.array(z.enum(PRESET_TOOLS)),
  display: z.enum(DISPLAY_MODES).optional(),
  output: z.enum(PRESET_OUTPUTS),
  searches: z.number().optional(),
  fetches: z.number().optional(),
  prompt: z.string(),
});

const UserMessage = z.strictObject({
  id: z.string(),
  role: z.literal('user'),
  content: z.string(),
  createdAt: z.number(),
  preset: PresetSnapshot.optional(),
});

const Manifest = z.strictObject({
  notes: z.array(z.strictObject({ path: z.string(), hash: z.string() })),
  selections: z.array(z.strictObject({ path: z.string(), hash: z.string() })),
  attachments: z.array(z.strictObject({ path: z.string(), hash: z.string() })).optional(),
  backlinkLists: z.number(),
  excluded: z.number(),
});

const AssistantMessage = z.strictObject({
  id: z.string(),
  role: z.literal('assistant'),
  content: z.string(),
  reasoning: z.string(),
  status: z.enum(['streaming', 'complete', 'stopped', 'truncated', 'error']),
  error: z.string().optional(),
  model: ModelRefSchema,
  createdAt: z.number(),
  usage: z.strictObject({ inputTokens: z.number().optional(), outputTokens: z.number().optional() }).optional(),
  context: Manifest.optional(),
  promptEstimate: z.number().optional(),
  contextHash: z.string().optional(),
  notice: z.string().optional(),
  steps: z
    .array(
      z.strictObject({
        text: z.string(),
        calls: z.array(
          z.strictObject({
            id: z.string(),
            name: z.string(),
            arguments: z.unknown(),
            result: z
              .strictObject({
                ok: z.boolean(),
                content: z.string(),
                summary: z.string(),
                limit: z.boolean().optional(),
                urls: z.array(z.string()).optional(),
                proposalId: z.string().optional(),
                findingsId: z.string().optional(),
                contextHash: z.string().optional(),
              })
              .optional(),
          }),
        ),
      }),
    )
    .optional(),
  fencedProposals: z.array(z.string()).optional(),
  fencedFindings: z.array(z.string()).optional(),
});

const FindingSetRecord = z.strictObject({
  id: z.string(),
  path: z.string(),
  expect: z.string(),
  selectionOnly: z.boolean().optional(),
  findings: z.array(
    z.strictObject({
      id: z.string(),
      quote: z.string(),
      at: z.number(),
      kind: z.string(),
      explanation: z.string(),
      verdict: z.enum(VERDICTS).optional(),
      sources: z.array(z.strictObject({ url: z.string(), known: z.boolean() })),
      status: z.enum(['open', 'dismissed']),
    }),
  ),
  createdAt: z.number(),
  model: ModelRefSchema,
});

const Proposal = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('edit'),
    id: z.string(),
    path: z.string(),
    edits: z.array(z.strictObject({ find: z.string(), replace: z.string(), reason: z.string().optional() })),
    anchors: z.array(z.number()),
    expect: z.string(),
    selectionOnly: z.boolean().optional(),
    settled: z.array(z.string()).optional(),
    hunks: z.array(
      z.strictObject({
        id: z.string(),
        edit: z.number(),
        start: z.number(),
        end: z.number(),
        after: z.string(),
        status: z.enum(['pending', 'accepted', 'rejected', 'dropped']),
        dropReason: z.string().optional(),
      }),
    ),
    createdAt: z.number(),
    model: ModelRefSchema,
  }),
  z.strictObject({
    kind: z.literal('note'),
    id: z.string(),
    path: z.string(),
    content: z.string(),
    status: z.enum(['pending', 'created', 'dismissed']),
    createdAt: z.number(),
    model: ModelRefSchema,
  }),
]);

/** Chips as stored: selections are a path, range and hash, never text (INVARIANTS.md H4). */
const ChipRecord = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('note'),
    id: z.string(),
    path: z.string(),
    depth: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    backlinkContents: z.boolean(),
    current: z.boolean(),
    lastHash: z.string().optional(),
  }),
  z.strictObject({ kind: z.literal('folder'), id: z.string(), path: z.string(), recursive: z.boolean() }),
  z.strictObject({
    kind: z.literal('selection'),
    id: z.string(),
    path: z.string(),
    from: z.int().min(0),
    to: z.int().min(0),
    hash: z.string(),
  }),
  z.strictObject({ kind: z.literal('attachment'), id: z.string(), path: z.string(), lastHash: z.string().optional() }),
]);

const ContextRecord = z.strictObject({
  followActive: z.boolean(),
  chips: z.array(ChipRecord),
  attachmentMode: z.enum(ATTACHMENT_MODES).optional(),
  withheld: z.array(z.string()).optional(),
});

const ChatV1 = z.strictObject({
  id: z.string(),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  model: ModelRefSchema.nullable(),
  messages: z.array(z.discriminatedUnion('role', [UserMessage, AssistantMessage])),
});

const ChatV2 = ChatV1.extend({
  context: ContextRecord,
  sentContext: z.record(z.string(), z.string()).optional(),
  toolsDisabled: z.boolean().optional(),
  proposals: z.record(z.string(), Proposal).optional(),
  displayMode: z.enum(DISPLAY_MODES).optional(),
  findings: z.record(z.string(), FindingSetRecord).optional(),
});

const FileSchema = z.discriminatedUnion('version', [
  z.strictObject({ format: z.literal('lektor-chat'), version: z.literal(1), chat: ChatV1 }),
  z.strictObject({ format: z.literal('lektor-chat'), version: z.literal(2), chat: ChatV2 }),
]);

/** What is written to disk: selection text and "changed" marks are left out. */
function toRecord(chat: Chat): unknown {
  const chips = chat.context.chips.map((c): unknown => {
    if (c.kind === 'selection') {
      const { text: _text, ...rest } = c;
      return rest;
    }
    if (c.kind === 'note' || c.kind === 'attachment') {
      const { changed: _changed, ...rest } = c;
      return rest;
    }
    return c;
  });
  // A pending approval is never saved: it can only be answered in the session that asked.
  const messages = chat.messages.map((m) => {
    if (m.role !== 'assistant' || m.approval === undefined) return m;
    const { approval: _a, ...rest } = m;
    return rest;
  });
  const { attachmentMode, withheld } = chat.context;
  return {
    ...chat,
    messages,
    context: { followActive: chat.context.followActive, chips, ...(attachmentMode ? { attachmentMode } : {}), ...(withheld ? { withheld } : {}) },
  };
}

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  model: ModelRef | null;
}

export class ChatHistory {
  #pending = Promise.resolve();

  constructor(private readonly storage: Storage) {}

  /** Order writes across sessions, including a stopped chat's last save before deletion. */
  private writeInOrder(operation: () => Promise<void>): Promise<void> {
    const result = this.#pending.then(operation);
    this.#pending = result.catch(() => undefined);
    return result;
  }

  /** Rejects with StorageError if the chat id is not a valid storage key. */
  async save(chat: Chat): Promise<void> {
    await this.writeInOrder(() => this.storage.write('chats', chat.id, JSON.stringify({ format: 'lektor-chat', version: 2, chat: toRecord(chat) })));
  }

  /** The chat, or null if it is missing or unreadable. A reply saved mid-stream loads as stopped. */
  async load(id: string): Promise<Chat | null> {
    await this.#pending;
    return this.parse(id, await this.storage.read('chats', id));
  }

  /** Readable chats, newest first, and how many files could not be read. */
  async list(): Promise<{ chats: ChatSummary[]; unreadable: number }> {
    await this.#pending;
    const chats: ChatSummary[] = [];
    let unreadable = 0;
    for (const id of await this.storage.list('chats')) {
      const chat = this.parse(id, await this.storage.read('chats', id));
      if (chat === null) {
        unreadable += 1;
        continue;
      }
      chats.push({ id, title: chat.title, updatedAt: chat.updatedAt, messageCount: chat.messages.length, model: chat.model });
    }
    chats.sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    return { chats, unreadable };
  }

  /** Chats that sent this note or attachment to a model (from their replies' context manifests). */
  async chatsSending(path: string): Promise<string[]> {
    await this.#pending;
    const out: string[] = [];
    const sent = (m: Chat['messages'][number]) =>
      m.role === 'assistant' && (m.context?.notes.some((n) => n.path === path) || m.context?.selections.some((s) => s.path === path) || m.context?.attachments?.some((a) => a.path === path));
    for (const id of await this.storage.list('chats')) {
      const chat = this.parse(id, await this.storage.read('chats', id));
      if (chat?.messages.some(sent)) out.push(id);
    }
    return out;
  }

  async delete(id: string): Promise<void> {
    await this.writeInOrder(() => this.storage.remove('chats', id));
  }

  /** Delete every chat file, readable or not. */
  async clearAll(): Promise<void> {
    await this.writeInOrder(async () => {
      for (const id of await this.storage.list('chats')) await this.storage.remove('chats', id);
    });
  }

  private parse(id: string, text: string | null): Chat | null {
    if (text === null) return null;
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return null;
    }
    const parsed = FileSchema.safeParse(value);
    if (!parsed.success || parsed.data.chat.id !== id) return null;
    const file = parsed.data;
    // Older selection-only results used whole-note matching. Their manifests have hashes
    // but no ranges with which to verify an old anchor. Preserve the cards as stale.
    if (file.version === 2) {
      const { proposals, findings, messages } = file.chat;
      for (const reply of messages) {
        if (reply.role !== 'assistant' || !reply.context?.selections.length) continue;
        const restricted = new Set(reply.context.selections.map((s) => s.path));
        for (const { path } of reply.context.notes) restricted.delete(path);
        const markStale = (record?: { path: string; selectionOnly?: boolean | undefined; expect: string }) => {
          if (record && restricted.has(record.path) && record.selectionOnly === undefined) {
            record.selectionOnly = true;
            record.expect = ''; // No note has this fingerprint.
          }
        };
        const calls = reply.steps?.flatMap((s) => s.calls) ?? [];
        for (const id of [...(reply.fencedProposals ?? []), ...calls.flatMap((c) => c.result?.proposalId ?? [])]) {
          const p = proposals?.[id];
          if (p?.kind === 'edit') markStale(p);
        }
        for (const id of [...(reply.fencedFindings ?? []), ...calls.flatMap((c) => c.result?.findingsId ?? [])]) markStale(findings?.[id]);
      }
    }
    const chat = (file.version === 1 ? { ...file.chat, context: EMPTY_CONTEXT } : { ...file.chat, context: { ...file.chat.context, chips: file.chat.context.chips as Chip[] } }) as Chat;
    return {
      ...chat,
      messages: chat.messages.map((m) => (m.role === 'assistant' && m.status === 'streaming' ? { ...m, status: 'stopped' } : m)),
    };
  }
}
