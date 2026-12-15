; Included by electron-builder's NSIS script (electron-builder.json nsis.include). The install is per-user, so
; $LOCALAPPDATA is the player's own. Uninstalling removes the game packs the launcher downloaded (packs.cjs packsDir).
; This also runs when an installer update uninstalls the old version first: packs are stale after an engine update.
!macro customUnInstall
  RMDir /r "$LOCALAPPDATA\ASCENT\packs"
!macroend

; The installer is a wizard so the player can choose the install folder (nsis.allowToChangeInstallationDirectory).
; Keep it per-user and skip the "just me / all users" page: an all-users install would need admin for every update,
; and $LOCALAPPDATA above would stop being the player's own folder.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
