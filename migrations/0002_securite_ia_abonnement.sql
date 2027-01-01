-- Double authentification (Better Auth).
alter table "user" add column "twoFactorEnabled" integer default 0;

create table "twoFactor" ("id" text not null primary key, "secret" text not null, "backupCodes" text not null, "userId" text not null references "user" ("id") on delete cascade, "verified" integer default 1, "failedVerificationCount" integer default 0, "lockedUntil" date);
create index "twoFactor_secret_idx" on "twoFactor" ("secret");
create index "twoFactor_userId_idx" on "twoFactor" ("userId");

-- Compteurs d'utilisation : demandes par minute et par jour, consommation de l'IA.
create table "quota" (
  "bucket" text not null primary key,
  "amount" real not null,
  "expires_at" integer not null
) without rowid;
create index "quota_expires_idx" on "quota" ("expires_at");

-- Abonnement, tenu à jour par les messages signés de Stripe.
create table "subscription" (
  "user_id" text not null primary key references "user" ("id") on delete cascade,
  "customer_id" text not null unique,
  "subscription_id" text,
  "price_id" text,
  "status" text not null,
  "period_end" integer,
  "cancel_at_period_end" integer not null default 0,
  "updated_at" integer not null
) without rowid;

-- Réponses partagées par lien.
create table "shared_response" (
  "id" text not null primary key,
  "user_id" text not null references "user" ("id") on delete cascade,
  "payload" text not null,
  "expires_at" integer not null
) without rowid;
create index "shared_response_user_idx" on "shared_response" ("user_id");
create index "shared_response_expires_idx" on "shared_response" ("expires_at");
