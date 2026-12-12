// GDPR consent popup, drawn by the game (hscore.config.js privacy.consentFlow "custom", 2026-12-11).
//
// The Android app's ads come from Unity LevelPlay (ironSource) with NO Google ads (no AdMob adapter, AdMob /
// Google bidding off in the LevelPlay dashboard), so the game may ask for GDPR consent itself instead of
// Google's certified form. HSCore decides WHEN (EEA / UK / CH players old enough to consent: first launch,
// privacy.custom.version raised, after renewDays, and Settings > Privacy > Privacy settings) and stores the
// answer; this file only draws the question. Guide: HSCore/docs/ads.md "Your own consent popup".
//
// GDPR rules this card follows: nothing pre-selected, Reject exactly as big and easy as Accept, says what is
// collected and why, names the partners with links, links the privacy policy, no closing without an answer.
// It uses HSCore's own card (ctx.dialog), so it gets the stitched linen + wood frame from index.html's CSS.
// Plain English, no em dashes (owner rule for player-facing text).
(function (global) {
  'use strict';
  const HS = global.HSCore;
  if (!HS || !HS.Privacy || typeof HS.Privacy.setConsentUI !== 'function') return;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };

  function consentPopup(ctx) {
    if (!ctx || typeof ctx.dialog !== 'function') return Promise.reject(new Error('no consent dialog'));
    const settings = ctx.reason === 'settings';
    const noAds = ctx.declined === 'noAds';
    return ctx.dialog({
      className: 'is-consent tug-consent',
      title: settings ? 'Privacy settings' : 'Your privacy',
      // Same kind = same size and style for both answers (no nudging).
      buttons: [
        { label: 'Accept', kind: 'primary', value: true },
        { label: 'Reject', kind: 'primary', value: false }
      ],
      build(body) {
        // GDPR "informed consent": who asks, what data, why, which partners, refusing is fine, how to change it.
        body.appendChild(el('p', 'tc-lead',
          'Tug & Spool is free because of ads. With your OK, Hit Square and our ad partners will use data from your device, such as its advertising ID, IP address and how you interact with ads, to:'));
        const list = el('ul', 'tc-list');
        ['Show you ads based on your interests', 'Measure how well ads work'].forEach((t) => list.appendChild(el('li', '', t)));
        body.appendChild(list);
        body.appendChild(el('p', 'tc-note', noAds
          ? 'It is your choice. If you reject, you will not see ads until you accept. You can change your choice at any time in Settings > Privacy.'
          : 'It is your choice. If you reject, you still see ads, but they will not be based on your interests. You can change your choice at any time in Settings > Privacy.'));

        if (settings && ctx.current && typeof ctx.current.ads === 'boolean') {
          body.appendChild(el('p', 'tc-now', 'Your choice now: ' + (ctx.current.ads ? 'Accepted' : 'Rejected')));
        }

        const links = el('div', 'hs-pv-partners tc-links');
        const link = (label, url) => {
          if (!url) { links.appendChild(document.createTextNode(label)); return; }
          const a = el('button', 'hs-pv-inline-link', label);
          a.type = 'button';
          a.addEventListener('click', () => ctx.openUrl(url));
          links.appendChild(a);
        };
        const nets = ctx.networks || [];
        if (nets.length) {
          links.appendChild(document.createTextNode(nets.length > 1 ? 'Ad partners: ' : 'Ad partner: '));
          nets.forEach((n, i) => { if (i) links.appendChild(document.createTextNode(', ')); link(n.name, n.privacyUrl); });
          links.appendChild(document.createTextNode('. '));
        }
        if (ctx.privacyUrl) link('Privacy Policy', ctx.privacyUrl);
        if (links.childNodes.length) body.appendChild(links);
      }
    });
    // Resolves true / false (ads only): HSCore asks the analytics question with its own card afterwards.
  }

  HS.Privacy.setConsentUI(consentPopup);
})(window);
