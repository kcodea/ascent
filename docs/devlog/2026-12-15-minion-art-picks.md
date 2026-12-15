# 2026-12-15: Owner picks between the old and the Final Picks minion art

The owner compared every minion picture #3163 replaced, old beside new, and picked one for each.

- **70 go back** to the picture they wore right before #3163. Files are the exact bytes from `746714f35^`, not re-encoded.
- **87 keep the new picture.** Clockwork Assistant and Ancient Wanderer were not picked, so they keep the new one too.
- **Framing returns with the art.** #3163 cleared the `cardArt.data.json` entries of replaced pictures; the 27 that belong
  to a restored picture are back.
- **Flashover's after-Quest form (`d2_flashover_lit`)** goes back to the old Flashover picture. It used to borrow it through
  `ART_ALIAS`, but Suulo (`d2_flashover`) keeps its new picture, so the form now has its own file with the old one.
- Equipment pictures were not part of the review and are unchanged.

**If the Final Picks folder is ever wired again**, skip these 70 or it will undo the picks:

    b2_armadiyo b2_bullseye b2_dawnclaw b2_derenor b2_echohorn b2_elderhorn b2_florida b2_mammoth b2_oona b2_petah b2_raven b2_solaris b2_spots b2_stonehorn b2_sunmane b2_voidmother
    d2_broodfire d2_chorus d2_flamebeat d2_flashover_lit d2_mirrorwing d2_orivax d2_recaller d2_scalechanter d2_shrieker d2_spellkeeper d3_choosey d3_morro
    dm_behemoth dm_butcher dm_chosenfiend dm_grobbus dm_hank dm_hungerling dm_hydraskus dm_jumbo dm_malphas dm_todd dm_tormentor dm_velvet
    dw3_beergutbud dw3_kegrunner dw3_pourman dw3_tankerchief dw_anvilshade dw_bladethrower dw_brakka dw_drunkdaniel dw_edward dw_mountainbond dw_wardkeeper
    k3_porkbelly k3_runespark k_alchemist k_beggy k_blazer k_chipwick k_faultline k_gembastion k_gemheart k_gemline k_gemstorm k_stormchaser
    manasaber n2_deepchef n2_lastlight n2_reflector n2_salesman n2_spellmaiden n2_standardbearer
