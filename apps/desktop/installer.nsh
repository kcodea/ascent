; Included by electron-builder's NSIS script (electron-builder.json nsis.include). The install is per-user, so
; $LOCALAPPDATA is the player's own. Uninstalling removes the game packs the launcher downloaded (packs.cjs packsDir).
; This also runs when an installer update uninstalls the old version first: packs are stale after an engine update.
!macro customUnInstall
  RMDir /r "$LOCALAPPDATA\ASCENT\packs"
!macroend
