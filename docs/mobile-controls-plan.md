# Mobile Web Controls

## Device detection and orientation

- Treat a browser as a touch device when it reports touch points and a coarse primary pointer. Keep keyboard and mouse controls unchanged everywhere else.
- On touch devices, provide a landscape-only game surface. While the viewport is portrait, hide gameplay UI and controls behind a rotate prompt.
- Try `screen.orientation.lock("landscape")` once on entering portrait. If the browser requires a gesture, a tap anywhere on the prompt requests fullscreen and retries the lock. If locking is unsupported, show manual rotation instructions without a button. Resume play automatically when the viewport becomes wider than it is tall.

## Touch control scheme

- Left virtual joystick maps to the game's existing forward, reverse, and steering inputs. It also controls vehicle steering and throttle.
- Drag in the open middle/right play area to orbit the camera. A centered reticle is the touch aim point.
- FIRE (hold) fires continuously; ENTER/EXIT interacts with nearby cars; RELOAD and RUN are context-aware foot controls.
- In a vehicle, the joystick drives, BRAKE is held to slow down, and HORN is held to sound the horn.
- CHAT and MENU provide access to existing game panels. Existing weapon slots remain tappable for weapon selection.
- Buttons use pointer events with capture and cancel handling so interrupted touch gestures cannot leave movement, fire, sprint, brake, or horn stuck on.

## Optional gyro camera

- Gyro is off by default and has a visible on/off toggle plus a calibration control.
- Enabling it requires a direct user gesture. Request the iOS motion permission when that API exists; otherwise subscribe to `deviceorientation` when available.
- Calibrate to the current handset pose and apply relative yaw/pitch to camera orbit. Do not send sensor data to the server or use it for player movement.
- If permission or sensor support is unavailable, show an actionable status and keep swipe camera control available.

## Validation

- Verify desktop pointer and keyboard behavior is unchanged.
- Verify touch controls appear for coarse-pointer touch devices, joystick directions map correctly, and all held actions release on pointer-up/cancel/blur.
- Verify portrait on touch devices blocks gameplay and landscape restores it; test both native orientation locking and the manual-rotation fallback.
- Verify gyro permission, toggle, calibration, unavailable-sensor behavior, and camera range limits on supported mobile browsers.
