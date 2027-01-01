create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");

-- Données de travail de chaque utilisateur : une ligne par clé locale de l'application.
-- value = NULL : la clé a été supprimée (la version reste, pour les autres appareils).
create table "user_data" (
  "user_id" text not null references "user" ("id") on delete cascade,
  "key" text not null,
  "value" text,
  "version" integer not null,
  "updated_at" integer not null,
  primary key ("user_id", "key")
) without rowid;

-- Fichiers de cours. Le contenu est dans KV ("<user_id>/<id>"), la fiche est ici.
create table "user_file" (
  "user_id" text not null references "user" ("id") on delete cascade,
  "id" text not null,
  "mime" text not null,
  "size" integer not null,
  "created_at" integer not null,
  "deleted_at" integer,
  primary key ("user_id", "id")
) without rowid;

create index "user_file_deleted_idx" on "user_file" ("deleted_at");
