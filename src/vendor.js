import { createClient } from "@supabase/supabase-js";
import { zipSync, strToU8 } from "fflate";
import { drawGarden } from "./garden.js";
window.Ghiras = {
  drawGarden,
  zipSync,
  strToU8,
  db: GHIRAS_KEY
    ? createClient("https://lzezjvshyaulfvsvyvcn.supabase.co", GHIRAS_KEY)
    : null,
};
