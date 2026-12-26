export type DevicePermissionKind = "microphone" | "camera" | "notifications";

export type DevicePermissionState = "granted" | "denied" | "prompt" | "unsupported";

export interface DevicePermissionsSnapshot {
  microphone: DevicePermissionState;
  camera: DevicePermissionState;
  notifications: DevicePermissionState;
}

export interface PermissionRequestResult {
  kind: DevicePermissionKind;
  state: DevicePermissionState;
  error?: string;
}

const STORAGE_KEY = "xelup_device_permissions_v1";

function readCachedStates(): Partial<DevicePermissionsSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedState(kind: DevicePermissionKind, state: DevicePermissionState): void {
  if (typeof window === "undefined") return;
  try {
    const prev = readCachedStates();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prev, [kind]: state }));
  } catch {
    // ignore storage errors
  }
}

function normalizePermissionState(value: string | undefined | null): DevicePermissionState {
  if (value === "granted") return "granted";
  if (value === "denied") return "denied";
  if (value === "prompt" || value === "default") return "prompt";
  return "unsupported";
}

export async function queryPermissionStatus(kind: DevicePermissionKind): Promise<DevicePermissionState> {
  if (typeof window === "undefined") return "unsupported";

  if (kind === "notifications") {
    if (!("Notification" in window)) return "unsupported";
    const state = normalizePermissionState(Notification.permission);
    writeCachedState("notifications", state);
    return state;
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return "unsupported";
  }

  if (navigator.permissions && typeof navigator.permissions.query === "function") {
    try {
      const descriptor = { name: kind as PermissionName };
      const status = await navigator.permissions.query(descriptor);
      const state = normalizePermissionState(status.state);
      writeCachedState(kind, state);
      return state;
    } catch {
      // Safari / Firefox / iframe policies may reject camera/microphone permission queries.
    }
  }

  const cached = readCachedStates()[kind];
  if (cached) return cached;
  return "prompt";
}

export async function queryAllPermissions(): Promise<DevicePermissionsSnapshot> {
  const [microphone, camera, notifications] = await Promise.all([
    queryPermissionStatus("microphone"),
    queryPermissionStatus("camera"),
    queryPermissionStatus("notifications"),
  ]);
  return { microphone, camera, notifications };
}

export async function requestMicrophonePermission(): Promise<PermissionRequestResult> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return {
      kind: "microphone",
      state: "unsupported",
      error: "L'accès au microphone n'est pas disponible sur ce navigateur.",
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    writeCachedState("microphone", "granted");
    return { kind: "microphone", state: "granted" };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    const denied = name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError";
    const state: DevicePermissionState = denied ? "denied" : name === "NotFoundError" ? "unsupported" : "prompt";
    writeCachedState("microphone", state);
    return {
      kind: "microphone",
      state,
      error: denied
        ? "Autorisation microphone refusée. Vous pouvez la réactiver dans les réglages du navigateur."
        : name === "NotFoundError"
          ? "Aucun microphone détecté sur cet appareil."
          : "Impossible d'activer le microphone pour le moment.",
    };
  }
}

export async function requestCameraPermission(): Promise<PermissionRequestResult> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return {
      kind: "camera",
      state: "unsupported",
      error: "L'accès à la caméra n'est pas disponible sur ce navigateur.",
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
    });
    stream.getTracks().forEach((track) => track.stop());
    writeCachedState("camera", "granted");
    return { kind: "camera", state: "granted" };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    const denied = name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError";
    const state: DevicePermissionState = denied ? "denied" : name === "NotFoundError" ? "unsupported" : "prompt";
    writeCachedState("camera", state);
    return {
      kind: "camera",
      state,
      error: denied
        ? "Autorisation caméra refusée. Vous pouvez la réactiver dans les réglages du navigateur."
        : name === "NotFoundError"
          ? "Aucune caméra détectée sur cet appareil."
          : "Impossible d'activer la caméra pour le moment.",
    };
  }
}

export async function requestNotificationPermission(): Promise<PermissionRequestResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      kind: "notifications",
      state: "unsupported",
      error: "Les notifications ne sont pas prises en charge sur ce navigateur.",
    };
  }
  try {
    if (Notification.permission === "granted") {
      writeCachedState("notifications", "granted");
      return { kind: "notifications", state: "granted" };
    }
    const permission = await Notification.requestPermission();
    const state = normalizePermissionState(permission);
    writeCachedState("notifications", state);
    return {
      kind: "notifications",
      state,
      error:
        state === "denied"
          ? "Autorisation des notifications refusée. Vous pouvez la réactiver dans les réglages du navigateur."
          : undefined,
    };
  } catch {
    return {
      kind: "notifications",
      state: "denied",
      error: "Impossible de demander l'autorisation des notifications.",
    };
  }
}

export async function requestPermission(kind: DevicePermissionKind): Promise<PermissionRequestResult> {
  if (kind === "microphone") return requestMicrophonePermission();
  if (kind === "camera") return requestCameraPermission();
  return requestNotificationPermission();
}

export function sendLocalNotification(
  title: string,
  options?: { body?: string; tag?: string; icon?: string },
): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    new Notification(title, {
      body: options?.body,
      tag: options?.tag,
      icon: options?.icon,
    });
    return true;
  } catch {
    return false;
  }
}

export function getPermissionStateLabel(state: DevicePermissionState): string {
  switch (state) {
    case "granted":
      return "Autorisé";
    case "denied":
      return "Refusé";
    case "unsupported":
      return "Indisponible";
    default:
      return "À autoriser";
  }
}
