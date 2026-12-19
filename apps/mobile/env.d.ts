interface ImportMetaEnv {
  /** A test server that serves phone.json and the zip from one folder. Unset in a store build. */
  readonly VITE_PHONE_FEED?: string;
  /** '1' in the CI emulator build only: start the download with nobody to tap the button. */
  readonly VITE_BOOT_AUTOSTART?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
