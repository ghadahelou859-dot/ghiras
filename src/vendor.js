import { clearOldExports, nativeShare } from "./native-share.js";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { scheduler, calendar } from "./reminders.js";
import { createClient } from "@supabase/supabase-js";
import { zipSync, strToU8 } from "fflate";
import { drawGarden } from "./garden.js";
if (Capacitor.isNativePlatform()) clearOldExports();
window.Ghiras = {
  nativeShare: Capacitor.isNativePlatform() ? nativeShare : null,
  drawGarden,
  calendar,
  nativeReminder: Capacitor.isNativePlatform()
    ? scheduler(LocalNotifications)
    : null,
  zipSync,
  strToU8,
  db: GHIRAS_KEY
    ? createClient("https://lzezjvshyaulfvsvyvcn.supabase.co", GHIRAS_KEY)
    : null,
};
