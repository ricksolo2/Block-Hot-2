# Camera

The V2 camera uses a horizontal and vertical dead zone, velocity-based look
ahead, and exponential smoothing. Grounded framing keeps the player lower in
the view so upcoming platforms remain readable. Airborne framing shifts the
player toward the center to show landing options.

Large landings add a short downward response. Combat can add bounded screen
shake through the same camera, so effects do not bypass camera limits. Worlds
smaller than 1280x720 are centered instead of pinned to the upper-left.
