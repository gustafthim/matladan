---
name: mobile-test
description: Test Matlådan on a phone after a UI change - real finger gestures in Chromium (Pixel), WebKit at iPhone size, a screenshot of every guided-tour step to look at, and a walk on the owner's own iPhone over the local network. Use after any change to a view, the guided tour, the store search, dragging, swiping or anything else a visitor touches, and whenever asked to check or validate the app on mobile, iPhone or Android.
---

# Mobile test

Run from the repo root. A change that a visitor sees or touches is not done until steps 1 and 2 pass.

## 1. The phone suite

```
npm run test:mobile
```

- Runs `tour.spec.ts`, `plan.spec.ts` and `store-picker.spec.ts` on the `mobile` (Pixel 7, Chromium) and `iphone`
  (iPhone 15, WebKit) projects.
- The gate is `turen går från startsidan till Laga med riktiga tryck, alla elva steg`: the whole guided tour,
  walked with a finger. It must pass on both projects.
- A failure in a test that taps with `finger` is a bug a visitor hits until shown otherwise: read the trace
  (`npx playwright show-trace <trace.zip>`) before changing the test.

## 2. Look at every step

```
npm run tour:shots
```

Read every `test-results/tour-turen-*-{mobile,iphone}/steps/*.png` with the Read tool and check, for each:

- the tomato ring sits on the element the sentence is about, not above or beside it;
- the bubble covers nothing the step asks the visitor to tap (search results, a day, a row's buttons);
- the bubble has "Nästa" (or "Klar" on the last step) and "Hoppa över guiden";
- nothing is cut off by the tab bar, the sticky search bar or the screen's edge.

Report each step that fails a check, with its screenshot path.

## 3. Write gestures with a real finger

- In e2e, tap, drag and swipe with `finger(page, testInfo)` from `tests/e2e/finger.ts`, never `click()`,
  `page.mouse` or a dispatched pointer event, where the test is about touch.
- `finger.tap` fails when something lies over the element: fix the overlap, don't scroll around it.
- Holds, drags and swipes are real only where `gestures` is true (Chromium). In WebKit, test the same outcome
  with taps (a stack, then a day) and leave the gesture to step 4.

## 4. The owner's iPhone

Playwright can't drive iOS Safari, its keyboard or its scrolling. Before asking the owner to merge a change to
the tour, the store search, dragging or swiping:

1. `npm run build`, then `npm run serve` (it listens on every network interface).
2. Find the PC's address on the Wi-Fi (`ipconfig`, the IPv4 address) and give the owner
   `http://<address>:4173/matladan/` to open in Safari on the phone, on the same network. Windows may ask to
   let Node through the firewall.
3. Ask the owner to switch on Demo, tap "Visa guiden" in the footer and walk the tour: type in the store search
   with the keyboard up, drag one lunchbox onto a day, swipe one row on Handla.
4. Ask what they saw at each of those three, and fix what they report before the PR is merged.
