/**
 * Tests RLS sur un Postgres embarqué (PGlite). Les schémas auth / storage / realtime
 * de Supabase sont simulés : à rejouer aussi sur le vrai projet avant production.
 */
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const stubs = `
create role anon; create role authenticated;
create schema auth; create schema storage; create schema realtime;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('test.uid', true), ''))::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial, bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create table realtime.messages (id serial, topic text);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as
  $$ select current_setting('test.topic', true) $$;
create publication supabase_realtime;
grant usage on schema public, auth, storage, realtime to anon, authenticated;
grant all on storage.objects, realtime.messages to authenticated;
grant usage on all sequences in schema storage, realtime to authenticated;
-- Reproduit les droits par défaut de Supabase.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
`;

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";
let db: PGlite;
let conv: string;

async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
  await db.exec(`set role authenticated; set test.uid = '${user}';`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role; reset test.uid;");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(stubs);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir).sort()) {
    await db.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  for (const [id, name] of [[A, "alice"], [B, "bob"], [C, "carol"]]) {
    await db.query("insert into auth.users values ($1, $2)", [id, { username: name }]);
  }
}, 60_000);

afterAll(() => db.close());

describe("contacts", () => {
  it("interdit une conversation sans contact accepté", async () => {
    await expect(as(A, "select get_or_create_direct_conversation($1)", [B])).rejects.toThrow("not_allowed");
  });

  it("seul le destinataire accepte la demande", async () => {
    await as(A, "insert into friend_requests (receiver_id) values ($1)", [B]);
    expect(await as(C, "select * from friend_requests")).toHaveLength(0);
    const [{ id }] = await as<{ id: string }>(B, "select id from friend_requests");
    await expect(as(A, "select accept_friend_request($1)", [id])).rejects.toThrow("request_not_found");
    await as(B, "select accept_friend_request($1)", [id]);
    expect(await as(A, "select * from friendships")).toHaveLength(1);
  });

  it("interdit de créer une amitié directement", async () => {
    await expect(as(C, "insert into friendships values ($1, $2)", [A, C])).rejects.toThrow("permission denied");
  });
});

describe("messagerie", () => {
  it("les membres échangent des messages", async () => {
    const [row] = await as<{ id: string }>(A, "select get_or_create_direct_conversation($1) as id", [B]);
    conv = row.id;
    await as(A, "insert into messages (conversation_id, content) values ($1, 'salut')", [conv]);
    expect(await as(B, "select * from messages")).toHaveLength(1);
    const [summary] = await as<{ unread: number }>(B, "select * from list_conversations()");
    expect(Number(summary.unread)).toBe(1);
  });

  it("un non-membre ne lit et n'écrit rien", async () => {
    expect(await as(C, "select * from messages")).toHaveLength(0);
    expect(await as(C, "select * from conversations")).toHaveLength(0);
    await expect(
      as(C, "insert into messages (conversation_id, content) values ($1, 'intrus')", [conv]),
    ).rejects.toThrow("row-level security");
  });

  it("on ne peut ni usurper l'expéditeur ni modifier le message d'autrui", async () => {
    await expect(
      as(B, "insert into messages (conversation_id, sender_id, content) values ($1, $2, 'x')", [conv, A]),
    ).rejects.toThrow("permission denied");
    await as(B, "update messages set content = 'piraté'");
    expect((await as(A, "select content from messages"))[0].content).toBe("salut");
  });

  it("la suppression efface le contenu", async () => {
    await as(A, "update messages set deleted_at = now()");
    expect((await as(B, "select content from messages"))[0].content).toBe("");
  });

  it("l'horodatage privé de lecture reste inaccessible", async () => {
    await expect(as(B, "select last_read_at from conversation_members")).rejects.toThrow("permission denied");
  });

  it("sans accusé de lecture, « vu » n'est pas publié", async () => {
    await as(B, "update profiles set read_receipts = false where id = $1", [B]);
    await as(B, "select mark_conversation_read($1)", [conv]);
    const [row] = await as(A, "select shared_read_at from conversation_members where user_id = $1", [B]);
    expect(row.shared_read_at).toBeNull();
  });
});

describe("réactions aux messages", () => {
  it("réservées aux membres, sans usurpation", async () => {
    const [{ id }] = await as<{ id: string }>(A, "insert into messages (conversation_id, content) values ($1, 'à aimer') returning id", [conv]);
    await as(B, "insert into message_reactions (message_id, emoji) values ($1, '👍')", [id]);
    expect(await as(A, "select emoji from message_reactions")).toEqual([{ emoji: "👍" }]);
    expect(await as(C, "select * from message_reactions")).toHaveLength(0);
    await expect(as(C, "insert into message_reactions (message_id, emoji) values ($1, '👍')", [id])).rejects.toThrow("row-level security");
    await as(A, "delete from message_reactions");
    expect(await as(B, "select * from message_reactions")).toHaveLength(1);
  });
});

describe("appels", () => {
  it("entre contacts seulement, et seule la personne appelée répond", async () => {
    await expect(
      as(C, "insert into calls (callee_id, kind, offer) values ($1, 'audio', 'x')", [A]),
    ).rejects.toThrow("row-level security");
    await as(A, "insert into calls (callee_id, kind, offer) values ($1, 'video', 'x')", [B]);
    expect(await as(C, "select * from calls")).toHaveLength(0);
    await expect(as(A, "update calls set status = 'accepted', answer = 'y'")).rejects.toThrow("not_allowed");
    await as(B, "update calls set status = 'accepted', answer = 'y'");
    await as(A, "update calls set status = 'ended'");
    await expect(as(B, "update calls set status = 'accepted'")).rejects.toThrow("call_ended");
  });
});

describe("identification des amis", () => {
  it("l'auteur identifie ses contacts seulement, qui reçoivent une alerte", async () => {
    const [{ id }] = await as<{ id: string }>(A, "insert into posts (content, feeling) values ('ensemble', 'party') returning id");
    await expect(as(A, "insert into post_tags values ($1, $2)", [id, C])).rejects.toThrow("row-level security");
    await expect(as(B, "insert into post_tags values ($1, $2)", [id, A])).rejects.toThrow("row-level security");
    await as(A, "insert into post_tags values ($1, $2)", [id, B]);
    expect(await as(B, "select type from notifications where post_id = $1", [id])).toEqual([{ type: "post_tag" }]);
    expect(await as(C, "select * from post_tags")).toHaveLength(0);
    await as(A, "delete from posts where id = $1", [id]);
  });
});

describe("profils, notifications, fichiers, canaux", () => {
  it("on ne modifie que son profil", async () => {
    await as(C, "update profiles set bio = 'pirate' where id = $1", [A]);
    expect((await as(A, "select bio from profiles where id = $1", [A]))[0].bio).toBe("");
  });

  it("les notifications sont privées", async () => {
    expect(await as(C, "select * from notifications")).toHaveLength(0);
    await expect(
      as(C, "insert into notifications (user_id, actor_id, type) values ($1, $2, 'message')", [A, C]),
    ).rejects.toThrow("permission denied");
  });

  it("pièces jointes réservées aux membres", async () => {
    const insert = "insert into storage.objects (bucket_id, name) values ('message-attachments', $1)";
    await as(A, insert, [`${conv}/${A}/photo.png`]);
    await expect(as(C, insert, [`${conv}/${C}/x.png`])).rejects.toThrow("row-level security");
    expect(await as(C, "select * from storage.objects")).toHaveLength(0);
    expect(await as(B, "select * from storage.objects")).toHaveLength(1);
  });

  it("canaux temps réel réservés aux personnes concernées", async () => {
    const allowed = async (user: string, topic: string, writing = false) =>
      (await as<{ ok: boolean }>(user, "select can_use_topic($1, $2) as ok", [topic, writing]))[0].ok;
    expect(await allowed(B, `conversation:${conv}`, true)).toBe(true);
    expect(await allowed(C, `conversation:${conv}`)).toBe(false);
    expect(await allowed(B, `presence:${A}`)).toBe(true);
    expect(await allowed(B, `presence:${A}`, true)).toBe(false);
    expect(await allowed(C, `presence:${A}`)).toBe(false);
  });

  it("un visiteur anonyme n'a aucun accès", async () => {
    await db.exec("set role anon");
    await expect(db.query("select * from profiles")).rejects.toThrow("permission denied");
    await expect(db.query("select * from list_conversations()")).rejects.toThrow("permission denied");
    await db.exec("reset role");
  });
});

describe("amis en commun et suggestions", () => {
  const D = "00000000-0000-4000-8000-00000000000d";

  it("compte les amis en commun sans proposer les contacts ni soi-même", async () => {
    await db.query("insert into auth.users values ($1, $2)", [D, { username: "dora" }]);
    // B et D deviennent contacts : D a un ami en commun avec A (B).
    await as(D, "insert into friend_requests (receiver_id) values ($1)", [B]);
    const [{ id }] = await as<{ id: string }>(B, "select id from friend_requests where sender_id = $1", [D]);
    await as(B, "select accept_friend_request($1)", [id]);

    const found = await as<{ id: string; mutual: number }>(A, "select * from friend_suggestions()");
    expect(found.map((r) => r.id).sort()).toEqual([C, D]);
    expect(found[0]).toMatchObject({ id: D });
    expect(Number(found[0].mutual)).toBe(1);
    const counts = await as<{ id: string; mutual: number }>(A, "select * from mutual_friend_counts($1)", [[D, C]]);
    expect(counts.map((r) => [r.id, Number(r.mutual)])).toEqual([[D, 1]]);
  });
});

describe("invitation avec message", () => {
  const E = "00000000-0000-4000-8000-00000000000e";
  const F = "00000000-0000-4000-8000-00000000000f";

  it("le message n'arrive dans la conversation qu'après acceptation", async () => {
    await db.query("insert into auth.users values ($1, $2), ($3, $4)", [E, { username: "eric" }, F, { username: "fara" }]);
    await as(E, "insert into friend_requests (receiver_id, message) values ($1, 'on se connaît')", [F]);
    expect(await as(F, "select * from messages")).toHaveLength(0);
    const [{ id }] = await as<{ id: string }>(F, "select id from friend_requests");
    await as(F, "select accept_friend_request($1)", [id]);
    expect(await as(F, "select sender_id, content from messages")).toEqual([{ sender_id: E, content: "on se connaît" }]);
    await db.query("delete from auth.users where id in ($1, $2)", [E, F]);
  });
});

describe("groupes", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000010${n}`);
  const [G, H, I] = ids;

  it("création avec des contacts, accès par clé, retrait et départ", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `membre${i}` }]);
    await as(G, "insert into friend_requests (receiver_id) values ($1)", [H]);
    const [{ id: request }] = await as<{ id: string }>(H, "select id from friend_requests");
    await as(H, "select accept_friend_request($1)", [request]);

    // I n'est pas un contact de G : il n'est pas ajouté d'office.
    const [{ group }] = await as<{ group: string }>(G, "select create_group('Famille', $1) as group", [[H, I]]);
    expect(await as(G, "select user_id from conversation_members where conversation_id = $1", [group])).toHaveLength(2);
    expect(await as(I, "select * from group_keys")).toHaveLength(0);
    expect((await as<{ id: string | null }>(I, "select join_group('FAUSSECLE') as id"))[0].id).toBeNull();
    await expect(as(I, "insert into messages (conversation_id, content) values ($1, 'intrus')", [group])).rejects.toThrow("row-level security");

    const [{ key }] = await as<{ key: string }>(G, "select key from group_keys where conversation_id = $1", [group]);
    await as(I, "select join_group($1)", [key.toLowerCase()]);
    await as(I, "insert into messages (conversation_id, content) values ($1, 'bonjour')", [group]);
    expect(await as(H, "select content from messages where conversation_id = $1", [group])).toEqual([{ content: "bonjour" }]);
    expect((await as<{ members: number }>(H, "select * from list_groups()"))[0]).toMatchObject({ name: "Famille" });

    await expect(as(H, "select remove_group_member($1, $2)", [group, I])).rejects.toThrow("not_allowed");
    await as(G, "select remove_group_member($1, $2)", [group, I]);
    expect((await as<{ id: string | null }>(I, "select join_group($1) as id", [key]))[0].id).toBeNull();
    expect(await as(I, "select * from messages")).toHaveLength(0);

    await as(G, "select leave_group($1)", [group]);
    expect(await as(H, "select role from conversation_members where conversation_id = $1", [group])).toEqual([{ role: "owner" }]);
    await as(H, "select leave_group($1)", [group]);
    expect((await db.query("select * from conversations where id = $1", [group])).rows).toHaveLength(0);
    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("groupe fermé et admins", () => {
  const ids = ["1", "2"].map((n) => `00000000-0000-4000-8000-00000000020${n}`);
  const [J, K] = ids;

  it("seuls les admins écrivent ; les rôles sont protégés", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `chef${i}` }]);
    const [{ group }] = await as<{ group: string }>(J, "select create_group('Classe', '{}') as group");
    const [{ key }] = await as<{ key: string }>(J, "select key from group_keys where conversation_id = $1", [group]);
    await as(K, "select join_group($1)", [key]);
    const send = (user: string) => as<{ id: string }>(user, "insert into messages (conversation_id, content) values ($1, 'x') returning id", [group]);
    const [{ id: early }] = await send(K);

    await expect(as(K, "select set_admins_only($1, true)", [group])).rejects.toThrow("not_allowed");
    await as(J, "select set_admins_only($1, true)", [group]);
    await expect(send(K)).rejects.toThrow("row-level security");
    await expect(as(K, "update messages set content = 'contourné' where id = $1", [early])).rejects.toThrow("not_allowed");
    await as(K, "insert into message_reactions (message_id, emoji) values ($1, '👍')", [early]);
    await as(K, "update messages set deleted_at = now() where id = $1", [early]);
    await send(J);

    await expect(as(K, "select set_group_admin($1, $2, true)", [group, K])).rejects.toThrow("not_allowed");
    await as(J, "select set_group_admin($1, $2, true)", [group, K]);
    await send(K);
    await expect(as(K, "select remove_group_member($1, $2)", [group, J])).rejects.toThrow("not_allowed");
    await as(K, "select set_group_admin($1, $2, false)", [group, J]);
    expect(await as(J, "select role from conversation_members where conversation_id = $1 and user_id = $2", [group, J])).toEqual([{ role: "owner" }]);
    await db.query("delete from auth.users where id = any($1)", [ids]);
    await db.query("delete from conversations where id = $1", [group]);
  });
});

describe("pseudos et photo de groupe", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000030${n}`);
  const [L, M, N] = ids;

  it("réservés aux membres ; la photo aux admins", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `pseudo${i}` }]);
    const [{ group }] = await as<{ group: string }>(L, "select create_group('Amis', '{}') as group");
    const [{ key }] = await as<{ key: string }>(L, "select key from group_keys where conversation_id = $1", [group]);
    await as(M, "select join_group($1)", [key]);

    await as(M, "select set_nickname($1, $2, 'Capitaine')", [group, L]);
    expect(await as(L, "select nickname from conversation_nicknames")).toEqual([{ nickname: "Capitaine" }]);
    expect(await as(N, "select * from conversation_nicknames")).toHaveLength(0);
    await expect(as(N, "select set_nickname($1, $2, 'x')", [group, L])).rejects.toThrow("not_allowed");
    await as(L, "select set_nickname($1, $2, '  ')", [group, L]);
    expect(await as(M, "select * from conversation_nicknames")).toHaveLength(0);

    await expect(as(M, "select set_group_photo($1, $2)", [group, `${group}/a.webp`])).rejects.toThrow("not_allowed");
    await expect(as(M, "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${group}/a.webp`])).rejects.toThrow("row-level security");
    await as(L, "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${group}/a.webp`]);
    await as(L, "select set_group_photo($1, $2)", [group, `${group}/a.webp`]);

    await db.query("delete from auth.users where id = any($1)", [ids]);
    await db.query("delete from storage.objects where name = $1", [`${group}/a.webp`]);
  });
});

describe("mentions et réponses", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000040${n}`);
  const [L, M, N] = ids;
  const received = (user: string) => as<{ type: string }>(user, "select type from notifications where type in ('mention', 'comment_reply') order by type");

  it("prévient seulement ceux qui peuvent voir ; réponses sur un niveau", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `mention${i}` }]);
    await db.query("insert into friendships (user_low, user_high) values ($1, $2)", [L, M]);

    await as(L, "insert into posts (content) values ('Salut @mention1 et @mention2, écris à a@mention1.mg')");
    expect(await received(M)).toEqual([{ type: "mention" }]);
    expect(await received(N)).toHaveLength(0);
    const [{ id: post }] = await as<{ id: string }>(L, "select id from posts where author_id = $1", [L]);

    await db.query("delete from notifications");
    await as(L, "update posts set content = 'Toujours @mention1' where id = $1", [post]);
    expect(await received(M)).toHaveLength(0);
    await as(L, "update posts set content = '@à la une !' where id = $1", [post]);
    expect(await received(M)).toEqual([{ type: "mention" }]);

    await db.query("delete from notifications");
    const [{ id: first }] = await as<{ id: string }>(L, "insert into post_comments (post_id, content) values ($1, 'un') returning id", [post]);
    const [{ id: second }] = await as<{ id: string }>(M, "insert into post_comments (post_id, content, parent_id) values ($1, 'deux @mention0', $2) returning id", [post, first]);
    expect(await received(L)).toEqual([{ type: "comment_reply" }]);
    const [third] = await as<{ parent_id: string }>(L, "insert into post_comments (post_id, content, parent_id) values ($1, 'trois', $2) returning parent_id", [post, second]);
    expect(third.parent_id).toBe(first);
    await expect(as(L, "select notify_mentions('@mention1', '', null, $1, 'public')", [L])).rejects.toThrow("permission denied");

    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("messages programmés", () => {
  const ids = ["1", "2"].map((n) => `00000000-0000-4000-8000-00000000050${n}`);
  const [L, M] = ids;

  it("envoyés à l'échéance, seulement si l'auteur en a encore le droit", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `prog${i}` }]);
    await db.query("insert into friendships (user_low, user_high) values ($1, $2)", [L, M]);
    const [{ id: chat }] = await as<{ id: string }>(L, "select get_or_create_direct_conversation($1) as id", [M]);
    const plan = "insert into scheduled_messages (conversation_id, content, send_at) values ($1, $2, now() + interval '1 hour')";

    await expect(as(L, "insert into scheduled_messages (conversation_id, content, send_at) values ($1, 'hier', now() - interval '1 day')", [chat])).rejects.toThrow("invalid_date");
    await as(L, plan, [chat, "Bon anniversaire"]);
    expect(await as(M, "select * from scheduled_messages")).toHaveLength(0);
    await expect(as(L, "select deliver_due_messages()")).rejects.toThrow("permission denied");
    expect(await as(L, "select deliver_my_scheduled() as n")).toEqual([{ n: 0 }]);

    await db.query("update scheduled_messages set send_at = now() where sender_id = $1", [L]);
    await db.query("select deliver_due_messages()");
    expect(await as(M, "select sender_id, content from messages where conversation_id = $1", [chat])).toEqual([{ sender_id: L, content: "Bon anniversaire" }]);
    expect(await as(L, "select * from scheduled_messages")).toHaveLength(0);

    await as(L, plan, [chat, "Trop tard"]);
    await db.query("delete from friendships where user_low = $1 and user_high = $2", [L, M]);
    await db.query("update scheduled_messages set send_at = now() where sender_id = $1", [L]);
    expect(await as(L, "select deliver_my_scheduled() as n")).toEqual([{ n: 0 }]);
    expect(await as(L, "select failed from scheduled_messages")).toEqual([{ failed: true }]);

    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("thèmes de discussion", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000060${n}`);
  const [L, M, N] = ids;

  it("changés par les membres uniquement", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `theme${i}` }]);
    await db.query("insert into friendships (user_low, user_high) values ($1, $2)", [L, M]);
    const [{ id: chat }] = await as<{ id: string }>(L, "select get_or_create_direct_conversation($1) as id", [M]);
    const photo = `${chat}/fond.webp`;
    const add = "insert into storage.objects (bucket_id, name) values ('chat-themes', $1)";

    await expect(as(N, add, [photo])).rejects.toThrow("row-level security");
    await as(M, add, [photo]);
    expect(await as(N, "select * from storage.objects where name = $1", [photo])).toHaveLength(0);
    await as(M, "select set_chat_theme($1, 'ocean', $2)", [chat, photo]);
    expect(await as(L, "select theme, wallpaper_path from conversations where id = $1", [chat])).toEqual([{ theme: "ocean", wallpaper_path: photo }]);
    await expect(as(N, "select set_chat_theme($1, 'rose', null)", [chat])).rejects.toThrow("not_allowed");
    await expect(as(M, "select set_chat_theme($1, 'autre', null)", [chat])).rejects.toThrow("check constraint");
    await expect(as(M, "select set_chat_theme($1, null, 'ailleurs/x.webp')", [chat])).rejects.toThrow("check constraint");

    await db.query("delete from storage.objects where name = $1", [photo]);
    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("discussions archivées et supprimées", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000070${n}`);
  const [L, M, N] = ids;
  let chat: string;
  const state = (user: string) => as(user, "select archived, hidden from my_conversation_states()");
  const contents = async (user: string) =>
    (await as<{ content: string }>(user, "select content from messages where conversation_id = $1 order by created_at", [chat])).map((r) => r.content);
  const say = (user: string, text: string) => as(user, "insert into messages (conversation_id, content) values ($1, $2)", [chat, text]);

  it("pour soi seulement, et un nouveau message les fait revenir", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `arch${i}` }]);
    await db.query("insert into friendships (user_low, user_high) values ($1, $2)", [L, M]);
    [{ id: chat }] = await as<{ id: string }>(L, "select get_or_create_direct_conversation($1) as id", [M]);
    await say(M, "ancien");

    await as(L, "select set_conversation_archived($1, true)", [chat]);
    expect(await state(L)).toEqual([{ archived: true, hidden: false }]);
    expect(await state(M)).toHaveLength(0);
    expect(await as(L, "select unread from list_conversations()")).toEqual([{ unread: 0 }]);
    await expect(as(M, "select archived_at from conversation_members")).rejects.toThrow("permission denied");
    await expect(as(N, "select set_conversation_archived($1, true)", [chat])).rejects.toThrow("not_allowed");

    await say(M, "réveil");
    expect(await state(L)).toEqual([{ archived: false, hidden: false }]);

    await as(L, "select clear_conversation($1)", [chat]);
    expect(await state(L)).toEqual([{ archived: false, hidden: true }]);
    expect(await contents(L)).toEqual([]);
    expect(await contents(M)).toEqual(["ancien", "réveil"]);
    await expect(as(N, "select clear_conversation($1)", [chat])).rejects.toThrow("not_allowed");

    await say(M, "nouveau");
    expect(await state(L)).toEqual([{ archived: false, hidden: false }]);
    expect(await contents(L)).toEqual(["nouveau"]);

    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("favoris et corbeille", () => {
  const ids = ["1", "2", "3"].map((n) => `00000000-0000-4000-8000-00000000080${n}`);
  const [L, M, N] = ids;

  it("publications : cachées, restaurables, puis supprimées définitivement", async () => {
    for (const [i, id] of ids.entries()) await db.query("insert into auth.users values ($1, $2)", [id, { username: `trash${i}` }]);
    await db.query("insert into friendships (user_low, user_high) values ($1, $2)", [L, M]);
    await as(L, "insert into posts (content) values ('à jeter')");
    const [{ id: post }] = await as<{ id: string }>(M, "select id from posts where author_id = $1", [L]);
    await as(M, "insert into favorites (post_id) values ($1)", [post]);
    await expect(as(N, "insert into favorites (post_id) values ($1)", [post])).rejects.toThrow("row-level security");
    expect(await as(L, "select * from favorites")).toHaveLength(0);

    await expect(as(M, "select trash_post($1)", [post])).rejects.toThrow("not_allowed");
    await as(L, "select trash_post($1)", [post]);
    expect(await as(M, "select * from posts where id = $1", [post])).toHaveLength(0);
    expect(await as(L, "select * from posts where id = $1", [post])).toHaveLength(0);
    await expect(as(M, "insert into post_comments (post_id, content) values ($1, 'trop tard')", [post])).rejects.toThrow("row-level security");
    expect(await as(M, "select * from my_trashed_posts()")).toHaveLength(0);
    expect(await as(L, "select content from my_trashed_posts()")).toEqual([{ content: "à jeter" }]);

    await as(L, "select restore_post($1)", [post]);
    expect(await as(M, "select * from posts where id = $1", [post])).toHaveLength(1);
    await expect(as(L, "select purge_post($1)", [post])).rejects.toThrow("not_allowed");
    await as(L, "select trash_post($1)", [post]);
    await db.query("update posts set deleted_at = now() - interval '31 days' where id = $1", [post]);
    await expect(as(L, "select restore_post($1)", [post])).rejects.toThrow("not_allowed");
    await as(L, "select purge_expired_posts()");
    expect((await db.query("select * from posts where id = $1", [post])).rows).toHaveLength(0);
    expect(await as(M, "select * from favorites")).toHaveLength(0);
  });

  it("discussions : restaurables depuis la corbeille", async () => {
    const [{ id: chat }] = await as<{ id: string }>(L, "select get_or_create_direct_conversation($1) as id", [M]);
    const count = async () => (await as(L, "select * from messages where conversation_id = $1", [chat])).length;
    await as(M, "insert into messages (conversation_id, content) values ($1, 'salut')", [chat]);
    const [{ id: message }] = await as<{ id: string }>(L, "select id from messages where conversation_id = $1", [chat]);
    await as(L, "insert into favorites (message_id) values ($1)", [message]);
    await expect(as(N, "insert into favorites (message_id) values ($1)", [message])).rejects.toThrow("row-level security");

    await as(L, "select clear_conversation($1)", [chat]);
    expect(await count()).toBe(0);
    expect(await as(L, "select title from my_trashed_conversations()")).toEqual([{ title: "trash1" }]);
    expect(await as(M, "select * from my_trashed_conversations()")).toHaveLength(0);
    await as(L, "select restore_conversation($1)", [chat]);
    expect(await count()).toBe(1);

    await as(L, "select clear_conversation($1)", [chat]);
    await as(L, "select purge_conversation($1)", [chat]);
    expect(await as(L, "select * from my_trashed_conversations()")).toHaveLength(0);
    await expect(as(L, "select restore_conversation($1)", [chat])).rejects.toThrow("not_allowed");
    await as(M, "insert into messages (conversation_id, content) values ($1, 'suite')", [chat]);
    await as(L, "select clear_conversation($1)", [chat]);
    await as(L, "select restore_conversation($1)", [chat]);
    expect(await count()).toBe(1); // ce qui a été supprimé définitivement ne revient pas

    await db.query("delete from auth.users where id = any($1)", [ids]);
  });
});

describe("publications", () => {
  let post: string;

  it("« contacts » : visible par les contacts seulement", async () => {
    await as(A, "insert into posts (content) values ('entre nous')");
    [{ id: post }] = await as<{ id: string }>(B, "select id from posts");
    expect(await as(C, "select * from posts")).toHaveLength(0);
    await expect(as(C, "insert into post_comments (post_id, content) values ($1, 'x')", [post])).rejects.toThrow("row-level security");
    await expect(as(C, "insert into post_reactions (post_id, emoji) values ($1, '👍')", [post])).rejects.toThrow("row-level security");
  });

  it("réactions et commentaires, sans usurpation ni modification d'autrui", async () => {
    await as(B, "insert into post_reactions (post_id, emoji) values ($1, '❤️')", [post]);
    await as(B, "insert into post_comments (post_id, content) values ($1, 'bravo')", [post]);
    await expect(as(B, "insert into posts (author_id, content) values ($1, 'faux')", [A])).rejects.toThrow("permission denied");
    await as(B, "delete from posts");
    await as(B, "update posts set content = 'piraté'");
    expect((await as(A, "select content from posts"))[0].content).toBe("entre nous");
  });

  it("une publication publique est visible, et ses images suivent la visibilité", async () => {
    await as(A, "insert into posts (content, image_path, visibility) values ('à tous', $1, 'public')", [A + "/a.webp"]);
    await as(A, "insert into posts (image_path) values ($1)", [A + "/prive.webp"]);
    for (const file of ["a.webp", "prive.webp"]) {
      await as(A, "insert into storage.objects (bucket_id, name) values ('post-media', $1)", [A + "/" + file]);
    }
    expect(await as(C, "select * from posts")).toHaveLength(1);
    expect(await as(C, "select * from storage.objects where bucket_id = 'post-media'")).toHaveLength(1);
    await expect(as(C, "insert into posts (content, image_path) values ('x', $1)", [A + "/a.webp"])).rejects.toThrow("posts_image_path");
  });
});

describe("stories", () => {
  it("visible par les contacts seulement, et pendant 24 h", async () => {
    await as(A, "insert into stories (content) values ('ma story')");
    const [{ id }] = await as<{ id: string }>(B, "select id from stories");
    expect(await as(C, "select * from stories")).toHaveLength(0);
    await expect(as(C, "insert into story_views (story_id) values ($1)", [id])).rejects.toThrow("row-level security");
    await expect(as(A, "insert into stories (content, expires_at) values ('x', now() + interval '1 year')")).rejects.toThrow("permission denied");

    await as(B, "insert into story_views (story_id) values ($1)", [id]);
    // B a désactivé les accusés de lecture plus haut : A ne voit pas sa visite.
    expect(await as(A, "select * from story_views")).toHaveLength(0);
    await as(B, "update profiles set read_receipts = true where id = $1", [B]);
    expect(await as(A, "select * from story_views")).toHaveLength(1);

    await db.query("update stories set expires_at = now() - interval '1 minute'");
    expect(await as(B, "select * from stories")).toHaveLength(0);
    expect(await as(A, "select * from stories")).toHaveLength(1);
  });
});

describe("blocage et suppression", () => {
  it("le blocage coupe tous les accès", async () => {
    await as(B, "insert into user_blocks (blocked_id) values ($1)", [A]);
    await expect(
      as(A, "insert into messages (conversation_id, content) values ($1, 'encore')", [conv]),
    ).rejects.toThrow("row-level security");
    await expect(as(A, "insert into friend_requests (receiver_id) values ($1)", [B])).rejects.toThrow(
      "row-level security",
    );
    expect(await as(A, "select * from profiles where id = $1", [B])).toHaveLength(0);
    expect(await as(A, "select * from list_conversations()")).toHaveLength(0);
    expect(await as(B, "select * from profiles where id = $1", [A])).toHaveLength(1);
    expect(await as(A, "select * from posts where author_id = $1", [B])).toHaveLength(0);
    expect(await as(B, "select * from posts")).toHaveLength(0);
  });

  it("supprimer un compte supprime ses conversations privées", async () => {
    await db.query("delete from auth.users where id = $1", [A]);
    expect((await db.query("select * from conversations")).rows).toHaveLength(0);
    expect((await db.query("select * from messages")).rows).toHaveLength(0);
  });
});
