# The targeting pointers, cheaper on slow processors

- Measured on Michael's PC (PR 3479 against `?aim=off`): no difference at normal speed, but with the processor slowed 6 times a held aim ran about 35% slower.
- Cause: script, not drawing. The six stacked sheets were computed point by point each frame, and over a valid minion the whole pointer was built, sent and
  copied a second time to clear the ring beneath it.
- Now one sheet is built and sent once; the vertex shader sinks the other five along the sheet's own normal. The ring and its cut-out are drawn in one go and
  copied to the card once.
- In a cloud browser with the same 6x slowdown, script per frame over a minion went from about 11 ms to 3 ms (spell) and 9 ms to 2.5 ms (Ruby), leaving out the
  copy to the card. The picture was compared with the old one on all three pointers while forming, aiming and firing: at most 8 pixel values differ, by 7 of 255.
- Not yet measured on a real graphics card.
