# Custom Lame shopping and engraving

## Approved rules

- A Club member may reserve a one-of-a-kind piece exclusively for 60 minutes.
- The reserved piece remains visible. Other customers cannot reserve it during that hour.
- Opening the editor, retracing an action, or requesting the hold again does not extend the deadline.
- An unpaid hold becomes available at its deadline. A paid piece leaves the available collection.
- Laser graphics cost $8 per product for one composed engraving image. The same server-side price applies to every product in the LoneSlice store; a client-supplied fee is ignored.
- Customers can use lettering or upload a PNG logo, then move, resize, and rotate the artwork on a product preview.
- Offline mode stops live app requests and external links/video playback. The downloaded HTML includes all game textures, product photos, and the Sammy reference image, so it can play without downloading them again. Hosted first-load delivery still uses data; no claim of zero-data first installation is made.

## Implemented review

The current game and cut renderer are preserved. `public/shop.mjs`, `engraver.mjs`, `connection.mjs`, `commerce-rules.mjs`, and `shop.css` add the shopping and engraving surface beneath the game. The two official product cards link to their matching store pages. Design files and preview images can be exported. The shop's product configuration supports three explicit-click, non-autoplay video windows per product; no video files have been supplied yet.

`worker/commerce.mjs` implements one-hour atomic exclusive claims, ownership checks, expiry, fixed engraving pricing, payment confirmation, and visible reserved versus hidden paid state. Generated migration `0001_tired_skrulls.sql` creates only the hold table. Tests cover simultaneous claim attempts, repeat requests, deadline boundaries, ownership, late payment rejection, and fixed pricing.

## Connections still required

The public commerce endpoints deliberately report **not connected**. No real inventory is imported, no real customer is made a member, no product is held, and no checkout charge is added by this review.

Before activating them, the existing store integration must:

1. Resolve an active Club member through the approved membership source. A game browser cookie does not prove Club membership. Whether Club means the existing Rewards membership is still unanswered.
2. Load authoritative products, stock, images, prices, and engraving surfaces from the actual LoneSlice commerce system. The public product pages presently discovered are website product pages; no WooCommerce API or current store backend was assumed from URL shape.
3. Check canonical stock before accepting a Club claim and enforce that claim in **every** relevant purchase path, including the main store. A game-only hold cannot block a separate store checkout.
4. Attach the engraving design and the server-calculated $8 add-on to the matching cart line. The exported preview is not evidence of an order or payment.
5. Confirm the matching current hold before payment capture, then use an authenticated payment event to mark it paid. Stale/expired payment must be reconciled by the real checkout integration; an arbitrary browser callback cannot mark a piece sold.

Sourdough Sammy now sits in the masthead beside a native hamburger disclosure menu. The menu contains Rewards, LoneSlice Home, Baking Assistant, and the existing My designs / How to play controls. Both assistant links share `STORE.sammy.url`; until the real URL is supplied, they open an honest connection-status dialog. The existing `IMG_3191.jpeg` character image is preserved. Game modes and the connection switch share the console toolbar below the masthead, including in Bake-off mode.

## Media provenance and limitations

- Full-size Lame: https://www.loneslice.com/product/loneslice-lame-knife/4Q2SSM4ZOEXYEZIXV23GTZQT
- Mini Lame: https://www.loneslice.com/product/lone-slice-mini-lame/XPJ5DJKLIKOGXQFSUFZ7I46A
- Both product PNGs are unchanged official `og:image` assets. The knives occupy a small part of their photos, especially the Mini, so close-up engraving detail is limited. Owner-supplied close-up photos and approved engraving zones are still needed for production ordering.
- Header medallion: owner-uploaded `0C6C2F60-5931-49D2-B577-66425B1AE0BE.jpeg` (`libfile_f028c5532f848191af5fe50cc8507e80`), copied byte-for-byte and displayed with a circular CSS crop.
- Sammy: uploaded Library reference `libfile_ed4f82674d6081919470b6aebb011477`, copied without editing.

The native console component tests exercise text and real PNG loading, selection, removal/undo, the online switch, and offline link blocking. No browser or physical-device performance test was performed for this update.
