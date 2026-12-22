import { gameText as t } from "./game-ui-locale.js";
/**
 * Player interaction UI: profile detail in the People tab (stats, add
 * friend, give cash, race/duel challenges with stakes), challenge invite
 * toast with Accept/Decline, and event banners. Server logic lives in
 * shared/player-interactions.js; race finish marker is drawn by main.js
 * via the onRaceChange callback.
 */

export function statRows(s = {}) {
  const money = (n) => `$${new Intl.NumberFormat("en-US").format(n || 0)}`;
  return [
    ["Kills", s.kills ?? 0], ["Cops killed", s.copsKilled ?? 0], ["Ran over", s.runOvers ?? 0],
    ["Cars stolen", s.carsStolen ?? 0], ["Vehicles wrecked", s.vehiclesWrecked ?? 0],
    ["Explosions", s.explosionsCaused ?? 0], ["Stars earned", s.starsEarned ?? 0],
    ["Escapes", s.escapes ?? 0], ["Times busted", s.timesBusted ?? 0],
    ["Times wasted", s.timesWasted ?? 0], ["Deaths by cop", s.deathsByCop ?? 0],
    ["Fines paid", money(s.finesPaid)], ["Missions", s.missions ?? 0],
    ["Missions failed", s.missionsFailed ?? 0], ["Taxi fares", s.fares ?? 0],
    ["Races W/L", `${s.racesWon ?? 0}/${s.racesLost ?? 0}`],
    ["Duels W/L", `${s.duelsWon ?? 0}/${s.duelsLost ?? 0}`],
    ["Resprays", s.resprays ?? 0], ["Cars bought", s.carsBought ?? 0],
    ["Flamingos", s.flamingosCollected ?? 0], ["Pickups", s.pickupsCollected ?? 0],
    ["Cash earned", money(s.cashEarned)], ["Cash spent", money(s.cashSpent)],
    ["Biggest payout", money(s.biggestPayout)],
    ["Drowned", s.deathsByDrowning ?? 0], ["Own explosion", s.deathsByOwnExplosion ?? 0],
  ];
}

const GIVE_AMOUNTS = [10, 50, 100, 500];
const STAKES = [0, 50, 100, 250];

export function createPlayerInteractionsUI({ apiUrl, getToken, sendAction, friendsPanel, onRaceChange, closeMenu }) {
  const banner = document.createElement("div");
  banner.id = "playerEventBanner";
  banner.hidden = true;
  document.body.appendChild(banner);
  let bannerTimer = null;

  const invite = document.createElement("div");
  invite.id = "challengeInvite";
  invite.hidden = true;
  document.body.appendChild(invite);
  let inviteTimer = null;

  function showBanner(text, ms = 4200) {
    banner.textContent = t(text);
    banner.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  }

  function hideInvite() {
    invite.hidden = true;
    invite.replaceChildren();
    clearTimeout(inviteTimer);
  }

  function showInvite(msg) {
    hideInvite();
    const kindLabel = t(msg.kind === "race" ? "🏁 Race" : "⚔️ Duel");
    const stakeLabel = msg.stake > 0 ? ` for $${msg.stake} (winner takes $${msg.stake * 2})` : " (friendly, no stake)";
    const text = document.createElement("div");
    text.className = "challenge-invite-text";
    text.textContent = t(`${msg.otherName} challenges you: ${kindLabel}`) + " " + t(stakeLabel.trim());
    const row = document.createElement("div");
    row.className = "challenge-invite-actions";
    const accept = document.createElement("button");
    accept.type = "button";
    accept.className = "friend-btn is-primary";
    accept.textContent = t("Accept");
    accept.addEventListener("click", () => {
      sendAction({ action: "respond", challengeId: msg.challengeId, accept: true });
      hideInvite();
    });
    const decline = document.createElement("button");
    decline.type = "button";
    decline.className = "friend-btn";
    decline.textContent = t("Decline");
    decline.addEventListener("click", () => {
      sendAction({ action: "respond", challengeId: msg.challengeId, accept: false });
      hideInvite();
    });
    row.append(accept, decline);
    invite.append(text, row);
    invite.hidden = false;
    const ttl = Math.max(1000, (msg.expiresAt || Date.now() + 30000) - Date.now());
    inviteTimer = setTimeout(hideInvite, ttl);
  }

  function onEvent(msg) {
    switch (msg.event) {
      case "money_sent":
        showBanner(`💸 Sent $${msg.amount} to ${msg.toName}`);
        break;
      case "money_received":
        showBanner(`💸 ${msg.fromName} gave you $${msg.amount}`);
        break;
      case "challenge_invite":
        showInvite(msg);
        break;
      case "challenge_sent":
        showBanner(`Challenge sent to ${msg.otherName} — waiting…`);
        break;
      case "challenge_started":
        hideInvite();
        closeMenu?.();
        if (msg.kind === "race" && msg.finish) {
          onRaceChange?.(msg.finish);
          showBanner(`🏁 Race vs ${msg.otherName}! First to the pink ring wins${msg.stake ? ` $${msg.stake * 2}` : ""}.`, 6000);
        } else {
          showBanner(`⚔️ Duel vs ${msg.otherName}! First knockout wins${msg.stake ? ` $${msg.stake * 2}` : ""}.`, 6000);
        }
        break;
      case "challenge_ended": {
        hideInvite();
        onRaceChange?.(null);
        const label = msg.kind === "race" ? "Race" : "Duel";
        if (msg.reason === "declined") showBanner(`${msg.otherName} declined the ${label.toLowerCase()}. Stake refunded.`);
        else if (msg.reason === "expired") showBanner(`${label} invite expired. Stake refunded.`);
        else if (msg.reason === "cancelled") showBanner(`${label} cancelled. Stake refunded.`);
        else if (msg.draw) showBanner(`${label} vs ${msg.otherName}: draw. Stakes refunded.`);
        else if (msg.won) showBanner(`🏆 You beat ${msg.otherName}!${msg.payout ? ` +$${msg.payout}` : ""}`, 6000);
        else showBanner(`${msg.otherName} beat you.${msg.stake ? ` -$${msg.stake}` : ""}`, 6000);
        break;
      }
      case "action_error":
        showBanner(msg.message || "That didn't work.");
        break;
    }
  }

  /** Render the profile/action detail into the People list container. */
  async function openDetail(container, player, onBack) {
    container.classList.add("has-detail");
    container.replaceChildren();
    const back = document.createElement("button");
    back.type = "button";
    back.className = "friend-btn";
    back.textContent = t("← People");
    back.addEventListener("click", () => { container.classList.remove("has-detail"); onBack(); });
    const card = document.createElement("div");
    card.className = "person-card player-detail";
    const title = document.createElement("strong");
    title.className = "player-detail-name";
    title.textContent = player.username || "Player";
    const sub = document.createElement("span");
    sub.textContent = `${t(`Level ${player.level ?? 1}`)}${player.title ? ` · ${t(player.title)}` : ""} · ${t("loading stats…")}`;
    card.append(title, sub);
    container.append(back, card);

    let profile = null;
    try {
      const res = await fetch(`${apiUrl}/players/${encodeURIComponent(player.id)}/profile`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) profile = await res.json();
    } catch {}
    if (!card.isConnected) return;
    if (profile) {
      sub.textContent = `${t(`Level ${profile.level}`)} · ${t(profile.title)}` +
        (profile.inGame ? ` · ${t("In game")}${profile.regionName ? ` · ${profile.regionName}` : ""}` : "");
      const stats = document.createElement("div");
      stats.className = "player-detail-stats";
      const rows = statRows(profile.stats);
      for (const [label, value] of rows) {
        const cell = document.createElement("div");
        cell.className = "profile-stat";
        const l = document.createElement("span");
        l.textContent = t(label);
        const v = document.createElement("strong");
        v.textContent = String(value);
        cell.append(l, v);
        stats.append(cell);
      }
      card.append(stats);
    }

    const status = document.createElement("div");
    status.className = "friends-status";
    const actions = document.createElement("div");
    actions.className = "player-detail-actions";

    if (!profile?.isFriend && !friendsPanel.knownIds().has(player.id)) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "friend-btn is-primary";
      add.textContent = t("+ Friend");
      add.addEventListener("click", async () => {
        add.disabled = true;
        try {
          const res = await friendsPanel.addFriend(player.id);
          add.textContent = t(res.status === "accepted" ? "Friends ✓" : "Request sent");
        } catch { add.textContent = t("Try again"); add.disabled = false; }
      });
      actions.append(add);
    }

    function chipRow(label, amounts, format, onPick) {
      const wrap = document.createElement("div");
      wrap.className = "player-action-row";
      const head = document.createElement("span");
      head.className = "player-action-label";
      head.textContent = t(label);
      wrap.append(head);
      for (const amount of amounts) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "friend-btn player-chip";
        chip.textContent = t(format(amount));
        chip.addEventListener("click", () => onPick(amount));
        wrap.append(chip);
      }
      return wrap;
    }

    actions.append(
      // Give cash disabled (Thiago, 2026-12-20): no reason for it.
      // chipRow("Give cash", GIVE_AMOUNTS, (a) => `$${a}`, (amount) => {
      //   sendAction({ action: "give", targetId: player.id, amount });
      //   status.textContent = `Sending $${amount}…`;
      // }),
      chipRow("🏁 Race stake", STAKES, (a) => (a ? `$${a}` : "Free"), (stake) => {
        sendAction({ action: "challenge", kind: "race", targetId: player.id, stake });
        status.textContent = t("Race challenge sent…");
      }),
      chipRow("⚔️ Duel stake", STAKES, (a) => (a ? `$${a}` : "Free"), (stake) => {
        sendAction({ action: "challenge", kind: "duel", targetId: player.id, stake });
        status.textContent = t("Duel challenge sent…");
      }),
    );
    card.append(actions, status);
  }

  return { onEvent, openDetail, showBanner };
}
