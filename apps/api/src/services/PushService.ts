/**
 * PushService — Firebase Cloud Messaging (Spec 48)
 *
 * Uses a dynamic import so the server starts fine even without firebase-admin
 * installed.  To enable push:
 *   pnpm add firebase-admin --filter @forge/api
 *   Set env vars: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _messaging: any = null;

async function getMessaging() {
  if (_messaging) return _messaging;

  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) return null;

  try {
    // Dynamic import — won't crash if firebase-admin isn't installed yet
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = await import("firebase-admin" as any);
    if (!admin.apps?.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId:   FIREBASE_PROJECT_ID,
          clientEmail: FIREBASE_CLIENT_EMAIL,
          privateKey:  FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
      });
    }
    _messaging = admin.messaging();
    return _messaging;
  } catch {
    console.warn("[PushService] firebase-admin not available — push notifications disabled");
    return null;
  }
}

export const PushService = {
  async send(
    token: string,
    title: string,
    body: string,
    data?: Record<string, string>
  ): Promise<boolean> {
    const messaging = await getMessaging();
    if (!messaging) return false;
    try {
      await messaging.send({ token, notification: { title, body }, data: data ?? {} });
      return true;
    } catch (err) {
      console.error("[PushService] send failed", err);
      return false;
    }
  },

  async broadcast(
    tokens: string[],
    title: string,
    body: string,
    data?: Record<string, string>
  ): Promise<{ success: number; failure: number }> {
    const messaging = await getMessaging();
    if (!messaging || tokens.length === 0) return { success: 0, failure: tokens.length };
    try {
      // FCM multicast supports up to 500 tokens per request
      const chunks: string[][] = [];
      for (let i = 0; i < tokens.length; i += 500) chunks.push(tokens.slice(i, i + 500));
      let success = 0; let failure = 0;
      for (const chunk of chunks) {
        const resp = await messaging.sendEachForMulticast({
          tokens: chunk, notification: { title, body }, data: data ?? {},
        });
        success += resp.successCount;
        failure += resp.failureCount;
      }
      return { success, failure };
    } catch (err) {
      console.error("[PushService] broadcast failed", err);
      return { success: 0, failure: tokens.length };
    }
  },
};
