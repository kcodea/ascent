; Included by electron-builder's NSIS script (electron-builder.json nsis.include). The install is per-user, so
; $LOCALAPPDATA is the player's own. Uninstalling removes the game packs the launcher downloaded, from both places
; packs.cjs packsDir can put them: the default one, and inside an install folder the player chose.
; This also runs when an installer update uninstalls the old version first: packs are stale after an engine update.
; The second line must run here, before electron-builder's own file removal: on an update that moves every file left in
; $INSTDIR to the temp folder one by one, which for a pack means copying about half a GB to another drive.
!macro customUnInstall
  RMDir /r "$LOCALAPPDATA\ASCENT\packs"
  RMDir /r "$INSTDIR\packs"
  ; A real uninstall only (an update has its own retries). Windows can hold ASCENT.exe for a moment as it goes, most often
  ; soon after an update, and electron-builder deletes once and gives up: the 246 MB file stayed behind. Retry for 30 s.
  ${IfNot} ${isUpdated}
    Push $R9
    ${For} $R9 1 60
      Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ${ExitFor}
      ${EndIf}
      Sleep 500
    ${Next}
    Pop $R9
  ${EndIf}
!macroend

; The installer is a wizard so the player can choose the install folder (nsis.allowToChangeInstallationDirectory).
; Keep it per-user and skip the "just me / all users" page: an all-users install would need admin for every update,
; and $LOCALAPPDATA above would stop being the player's own folder.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
