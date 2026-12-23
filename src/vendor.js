import { clearOldExports, nativeShare } from "./native-share.js";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { scheduler, calendar } from "./reminders.js";
import { createClient } from "@supabase/supabase-js";
import { zipSync, strToU8 } from "fflate";
import { drawGarden } from "./garden.js";
import * as rewards from "./reward-policy.js";
import * as identity from "./dhikr-identity.js";
import * as annual from "./annual-growth.js";
import * as life from "./garden-life.js";
import * as world from "./orchard-world.js";
if (Capacitor.isNativePlatform()) clearOldExports();
const endpoint = "https://lzezjvshyaulfvsvyvcn.supabase.co";
async function connectionCheck() {
  if (!GHIRAS_KEY) return false;
  const signal = AbortSignal.timeout(9000);
  const headers = { apikey: GHIRAS_KEY, accept: "application/json" };
  const [auth, totals] = await Promise.all([
    fetch(endpoint + "/auth/v1/settings", {
      headers,
      signal,
      cache: "no-store",
    }),
    fetch(endpoint + "/rest/v1/rpc/ghiras_totals", {
      headers,
      signal,
      cache: "no-store",
    }),
  ]);
  if (!auth.ok || !totals.ok) return false;
  const a = await auth.json(),
    t = await totals.json();
  return a.external?.email === true && Number.isFinite(t.total);
}
window.Ghiras = {
  nativeShare: Capacitor.isNativePlatform() ? nativeShare : null,
  drawGarden,
  life,
  world,
  annual,
  identity,
  rewards,
  connectionCheck,
  calendar,
  nativeReminder: Capacitor.isNativePlatform()
    ? scheduler(LocalNotifications)
    : null,
  zipSync,
  strToU8,
  db: GHIRAS_KEY ? createClient(endpoint, GHIRAS_KEY) : null,
};
