# AI_BUG_REPORT.md — Iqra

## Known iOS PWA Rendering Considerations
- **iOS Standalone WebClip Blur Behavior**: In standalone PWA mode (`display-mode: standalone`), modern WebKit versions (iOS 26/27+) enforce a system-level progressive scroll-edge blur overlay over the top status-bar / Safe Area region.
- **Verification Requirement**: Simulating device viewports in Chromium does not replicate WebKit's native compositor behavior. Any fix or verification of standalone PWA top-edge rendering requires physical iOS device inspection or diagnostic builds.
