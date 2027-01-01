# The phone app's update notice is a big bar (R-MOBILE-UPDATE-BIG-01)

**Owner ask (2027-01-01):** "Can we adjust the update now button on mobile to be much larger and easier to see when a new
update is installed?"

It reused the desktop notice: 20 stage px of text, about 7 px on an iPhone, in a plate that looked like a label. It is now
a full-width bar at the foot of the Play screen with a gold button (Download, then Update now). The whole bar is the button.

- It is a row of `.ph-stage`, not a portal: the card and START move up, and it cannot cover START, a drawer or a dialog
  (the old one drew over the Terms window). `--ph-updrow` tells sideNav.css how much room the row took.
- When the newer game needs a newer app there is no button, and the bar says to update the app first.
- The desktop notice is unchanged.
