import { useState, type FormEvent } from "react";
import {
  addPassword,
  api,
  changePassword,
  closeDevice,
  closeOtherDevices,
  confirmTwoFactor,
  deleteAccount,
  getUser,
  listDevices,
  newBackupCodes,
  startTwoFactor,
  stopTwoFactor,
  type CloudUser,
} from "./auth.ts";
import { clearLocalData } from "./sync.ts";
import { Badge, Button, Field, Message, Panel, useAction, useLoad } from "./ui.tsx";

const value = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "");

const load = async () => {
  const [user, services] = await Promise.all([getUser(), api<{ hasPassword: boolean }>("/api/integrations")]);
  if (!user) throw new Error("Ta session a expiré. Recharge la page.");
  return { user, hasPassword: services.hasPassword };
};

/** Mot de passe, double authentification et appareils connectés. */
export function SecurityPanel() {
  const { data, error, reload } = useLoad(load);
  if (error) return <Message tone="error">{error}</Message>;
  if (!data) return <p className="text-sm text-[var(--foreground-muted)]">Chargement…</p>;
  return (
    <div className="xelup-in space-y-5">
      <PasswordPanel {...data} onChanged={reload} />
      <TwoFactorPanel {...data} onChanged={reload} />
      <DevicesPanel />
    </div>
  );
}

interface AccountProps {
  user: CloudUser;
  hasPassword: boolean;
  onChanged: () => void;
}

function PasswordPanel({ user, hasPassword, onChanged }: AccountProps) {
  const [open, setOpen] = useState(false);
  const { busy, run, clear, message } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const next = value(form, "next");
    const ok = await run(async () => {
      if (next !== value(form, "again")) throw new Error("Les deux nouveaux mots de passe sont différents.");
      if (hasPassword) await changePassword(user.email, value(form, "current"), next);
      else await addPassword(user.email, next);
    }, hasPassword ? "Mot de passe changé. Tes autres appareils ont été déconnectés." : "Mot de passe ajouté.");
    if (!ok) return;
    setOpen(false);
    if (!hasPassword) onChanged();
  };

  return (
    <Panel
      title="Mot de passe"
      intro={
        hasPassword
          ? `Compte ${user.email}. Ton mot de passe n'est jamais envoyé : seule une empreinte quitte cet appareil.`
          : "Tu te connectes avec un service externe. Ajoute un mot de passe pour garder un accès si ce service change."
      }
      aside={
        !open && (
          <Button onClick={() => (clear(), setOpen(true))}>{hasPassword ? "Changer" : "Ajouter un mot de passe"}</Button>
        )
      }
    >
      {open && (
        <form onSubmit={(e) => void submit(e)} className="xelup-in max-w-sm space-y-4">
          <input type="hidden" name="username" autoComplete="username" value={user.email} readOnly />
          {hasPassword && (
            <Field label="Mot de passe actuel" name="current" type="password" required autoComplete="current-password" />
          )}
          <Field
            label="Nouveau mot de passe"
            name="next"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            hint="10 caractères au moins."
          />
          <Field label="Écris-le encore une fois" name="again" type="password" required autoComplete="new-password" />
          <div className="flex gap-2.5">
            <Button type="submit" tone="main" busy={busy}>
              Enregistrer
            </Button>
            <Button disabled={busy} onClick={() => (clear(), setOpen(false))}>
              Annuler
            </Button>
          </div>
        </form>
      )}
      {message}
    </Panel>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed">
        <strong>Garde ces codes de secours</strong> sur papier ou dans un endroit sûr. Ils te feront entrer si tu perds ton
        téléphone. Ils ne seront plus affichés.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 font-mono text-sm sm:max-w-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <Button onClick={() => void navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true))}>
        {copied ? "Copiés" : "Copier les codes"}
      </Button>
    </div>
  );
}

function TwoFactorPanel({ user, hasPassword, onChanged }: AccountProps) {
  const [step, setStep] = useState<"idle" | "password" | "scan" | "codes">("idle");
  const [goal, setGoal] = useState<"start" | "stop" | "codes">("start");
  const [setup, setSetup] = useState<{ picture: string; secret: string; codes: string[] } | null>(null);
  const { busy, run, clear, message } = useAction();
  const on = Boolean(user.twoFactorEnabled);

  const ask = (next: typeof goal) => {
    clear();
    setGoal(next);
    setStep("password");
  };

  const unlock = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = value(e.currentTarget, "password");
    await run(async () => {
      if (goal === "stop") {
        await stopTwoFactor(user.email, password);
        setStep("idle");
        onChanged();
      } else if (goal === "codes") {
        setSetup({ picture: "", secret: "", codes: await newBackupCodes(user.email, password) });
        setStep("codes");
      } else {
        const { uri, backupCodes } = await startTwoFactor(user.email, password);
        const { toDataURL } = await import("qrcode");
        setSetup({
          picture: await toDataURL(uri, { margin: 2, width: 220 }),
          secret: new URL(uri).searchParams.get("secret") ?? "",
          codes: backupCodes,
        });
        setStep("scan");
      }
    });
  };

  const confirm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = value(e.currentTarget, "code");
    if (await run(() => confirmTwoFactor(code), "La double authentification est active.")) setStep("codes");
  };

  return (
    <Panel
      title="Double authentification"
      intro="À la connexion, un code s'ajoute au mot de passe. Même si quelqu'un devine ton mot de passe, il ne peut pas entrer."
      aside={<Badge on={on || step === "codes"}>{on || step === "codes" ? "Active" : "Inactive"}</Badge>}
    >
      {!hasPassword && (
        <p className="text-sm text-[var(--foreground-muted)]">
          Ajoute d&apos;abord un mot de passe. Sans lui, c&apos;est le service avec lequel tu te connectes qui protège ton compte.
        </p>
      )}
      {hasPassword && step === "idle" && (
        <div className="flex flex-wrap gap-2.5">
          {on ? (
            <>
              <Button onClick={() => ask("codes")}>Créer de nouveaux codes de secours</Button>
              <Button tone="danger" onClick={() => ask("stop")}>
                Désactiver
              </Button>
            </>
          ) : (
            <Button tone="main" onClick={() => ask("start")}>
              Activer
            </Button>
          )}
        </div>
      )}
      {step === "password" && (
        <form onSubmit={(e) => void unlock(e)} className="xelup-in max-w-sm space-y-4">
          <Field label="Confirme ton mot de passe" name="password" type="password" required autoFocus autoComplete="current-password" />
          <div className="flex gap-2.5">
            <Button type="submit" tone={goal === "stop" ? "danger" : "main"} busy={busy}>
              {goal === "stop" ? "Désactiver" : "Continuer"}
            </Button>
            <Button disabled={busy} onClick={() => (clear(), setStep("idle"))}>
              Annuler
            </Button>
          </div>
        </form>
      )}
      {step === "scan" && setup && (
        <form onSubmit={(e) => void confirm(e)} className="xelup-in space-y-5">
          <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed">
            <li>Ouvre une application d&apos;authentification gratuite : Google Authenticator, Microsoft Authenticator ou 2FAS.</li>
            <li>
              Ajoute un compte en scannant cette image.
              <img src={setup.picture} alt="Code à scanner avec ton application" width={220} height={220} className="mt-3 rounded-xl" />
              <details className="mt-2 text-[var(--foreground-muted)]">
                <summary className="cursor-pointer">Tu es déjà sur ton téléphone ? Copie cette clé</summary>
                <code className="mt-2 block break-all text-[var(--foreground)]">{setup.secret}</code>
              </details>
            </li>
            <li>Écris le code à 6 chiffres qu&apos;elle affiche.</li>
          </ol>
          <div className="flex max-w-sm flex-wrap items-end gap-2.5">
            <Field label="Code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="flex-1" />
            <Button type="submit" tone="main" busy={busy}>
              Vérifier
            </Button>
          </div>
        </form>
      )}
      {step === "codes" && setup && (
        <div className="xelup-in space-y-4">
          <BackupCodes codes={setup.codes} />
          <Button
            tone="main"
            onClick={() => {
              setSetup(null);
              setStep("idle");
              clear();
              onChanged();
            }}
          >
            C&apos;est noté
          </Button>
        </div>
      )}
      {message}
      {on && (
        <p className="text-xs leading-relaxed text-[var(--foreground-muted)]">
          Si tu te connectes avec Google, Microsoft, Apple ou Notion, c&apos;est ce service qui vérifie ton identité.
        </p>
      )}
    </Panel>
  );
}

const DEVICES: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/CrOS/, "Chromebook"],
  [/Windows/, "Windows"],
  [/Mac OS/, "Mac"],
  [/Linux/, "Linux"],
];
const BROWSERS: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR/, "Opera"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
const find = (list: [RegExp, string][], agent: string) => list.find(([re]) => re.test(agent))?.[1];
export const deviceName = (agent = "") =>
  [find(DEVICES, agent), find(BROWSERS, agent)].filter(Boolean).join(" · ") || "Appareil inconnu";

const when = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });

function DevicesPanel() {
  const { data, error, reload } = useLoad(listDevices);
  const { busy, run, message } = useAction();
  const close = async (action: () => Promise<unknown>, done: string) => {
    if (await run(action, done)) reload();
  };
  const devices = [...(data?.devices ?? [])].sort((a, b) => Number(b.token === data?.current) - Number(a.token === data?.current));
  return (
    <Panel
      title="Appareils connectés"
      intro="Un appareil que tu ne reconnais pas ? Déconnecte-le, puis change ton mot de passe."
      aside={
        devices.length > 1 && (
          <Button busy={busy} onClick={() => void close(closeOtherDevices, "Tes autres appareils sont déconnectés.")}>
            Déconnecter les autres
          </Button>
        )
      }
    >
      {error && <Message tone="error">{error}</Message>}
      <ul className="divide-y divide-[var(--border-subtle)]">
        {devices.map((device) => (
          <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div>
              <p className="text-sm font-medium">{deviceName(device.userAgent ?? "")}</p>
              <p className="mt-0.5 text-xs text-[var(--foreground-muted)]">Connecté le {when.format(new Date(device.createdAt))}</p>
            </div>
            {device.token === data?.current ? (
              <Badge on>Cet appareil</Badge>
            ) : (
              <Button disabled={busy} onClick={() => void close(() => closeDevice(device.token), "Appareil déconnecté.")}>
                Déconnecter
              </Button>
            )}
          </li>
        ))}
      </ul>
      {message}
    </Panel>
  );
}

/** Suppression définitive du compte en ligne, avec le mot de passe. */
export function DeleteAccountPanel() {
  const { data } = useLoad(load);
  const [open, setOpen] = useState(false);
  const { busy, run, message } = useAction();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    await run(async () => {
      if (value(form, "word").trim().toUpperCase() !== "SUPPRIMER") throw new Error("Écris SUPPRIMER pour confirmer.");
      await deleteAccount(data!.user.email, value(form, "password"));
      clearLocalData();
      location.reload();
    });
  };
  return (
    <Panel
      title="Supprimer mon compte"
      intro="Tes cours, fichiers, cartes et discussions seront effacés pour toujours, et un éventuel abonnement sera arrêté."
      aside={
        !open && (
          <Button tone="danger" disabled={!data} onClick={() => setOpen(true)}>
            Supprimer
          </Button>
        )
      }
    >
      {open && data && (
        <form onSubmit={(e) => void submit(e)} className="xelup-in max-w-sm space-y-4">
          {data.hasPassword && (
            <Field label="Ton mot de passe" name="password" type="password" required autoComplete="current-password" />
          )}
          <Field label="Écris SUPPRIMER" name="word" required autoComplete="off" />
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" tone="danger" busy={busy}>
              Supprimer pour toujours
            </Button>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              Garder mon compte
            </Button>
          </div>
        </form>
      )}
      {message}
    </Panel>
  );
}
