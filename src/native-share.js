import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const folder = { directory: Directory.Cache, path: "ghiras-exports" };
// The receiving app may read the file after the chooser has closed.
// Remove old exports on the next cold start, never touch other cached data.
let cleanup;
export function clearOldExports() {
  cleanup = Filesystem.rmdir({ ...folder, recursive: true }).catch(() => {});
}
export async function nativeShare(blob, name) {
  await cleanup;
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({
    directory: Directory.Cache,
    path: folder.path + "/" + crypto.randomUUID() + "-" + name,
    recursive: true,
    data,
  });
  await Share.share({
    title: "غِراس",
    files: [uri],
    dialogTitle: "مشاركة أو حفظ الملف",
  });
}
