import {
  cases,
  openScenario,
  rehearsePledge,
  rehearseRefund,
  shops,
} from "./rehearsal.js";

const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
const netPromise = () => import("./wallet.js");
let mode = "demo",
  demo = openScenario("fill"),
  live = null,
  network = null,
  account = "",
  busy = false;
let networkProof = null;
let publishedReceipts = [];

async function loadPublishedReceipts(lot, deployment) {
  if (!deployment?.contractAddress || deployment.chainId !== 44005) return [];
  const sameAddress = (candidate, expected) =>
    typeof candidate === "string" &&
    /^0x[0-9a-f]{40}$/i.test(candidate) &&
    candidate.toLowerCase() === expected.toLowerCase();
  const [file, field, title] = lot.settled
    ? ["aevum-proof.json", "settlementTx", "Supplier payment"]
    : ["aevum-refund.json", "refundTx", "Buyer refund"];
  if (!lot.settled && !isExpired(lot)) return [];
  try {
    const response = await fetch(new URL(file, import.meta.url), {
      cache: "no-store",
    });
    if (!response.ok) return [];
    const proof = await response.json();
    const hash = proof?.[field];
    if (
      proof?.chainId !== deployment.chainId ||
      !sameAddress(proof.contract, deployment.contractAddress) ||
      !sameAddress(proof.token, deployment.token) ||
      typeof proof.lotId !== "string" ||
      !/^[1-9][0-9]*$/.test(proof.lotId) ||
      proof.lotId !== String(lot.id) ||
      typeof hash !== "string" ||
      !/^0x[0-9a-f]{64}$/i.test(hash) ||
      /^0x0+$/i.test(hash)
    )
      return [];
    return [
      {
        id: proof.lotId,
        title,
        url: "https://explorer-test.qday.info/tx/" + hash,
      },
    ];
  } catch {
    return [];
  }
}

let amount = 3,
  showCreate = false,
  liveEvents = [],
  status = "",
  receipt = null,
  requestSeq = 0;
const directLot = new URL(location.href).searchParams.get("lot");
const own = (lot) =>
  mode === "demo" ? lot.reservations[lot.buyer] : lot.ownUnits;
const lotNow = () => (mode === "demo" ? demo : live);
const isExpired = (lot) => Math.floor(Date.now() / 1000) >= lot.deadline;
const fmtTime = (seconds) =>
  new Date(seconds * 1000).toLocaleString("en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
const shorten = (value) =>
  /^0x[0-9a-f]{40}$/i.test(value)
    ? value.slice(0, 6) + "…" + value.slice(-4)
    : value;
function total(price, units) {
  if (
    !/^\d+(\.\d{1,6})?$/.test(String(price)) ||
    !Number.isSafeInteger(Number(units)) ||
    Number(units) < 0
  )
    return "—";
  const [whole, decimal = ""] = String(price).split(".");
  const product =
    (BigInt(whole) * 1000000n + BigInt(decimal.padEnd(6, "0"))) * BigInt(units);
  const fraction = String(product % 1000000n)
    .padStart(6, "0")
    .replace(/0+$/, "");
  return (
    (product / 1000000n).toLocaleString("en-US") +
    (fraction ? "." + fraction : "")
  );
}
const link = (url, title, className = "") => {
  try {
    if (new URL(url).protocol !== "https:") return esc(title);
  } catch {
    return esc(title);
  }
  return (
    '<a class="' +
    className +
    '" target="_blank" rel="noopener noreferrer" href="' +
    esc(url) +
    '">' +
    esc(title) +
    "</a>"
  );
};
const explorerAddress = (address) =>
  network?.explorer
    ? link(network.explorer.replace(/\/$/, "") + "/address/" + address, address)
    : esc(address);
function boxes(lot) {
  const filled = Math.floor((12 * lot.pledgedUnits) / lot.targetUnits);
  let cells = "";
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const idx = row * 4 + col;
      const x = 94 + (col - row) * 35,
        y = (col + row) * 18 + 6;
      cells +=
        '<span class="box ' +
        (idx < filled ? "" : "empty") +
        '" style="left:' +
        x +
        "px;top:" +
        y +
        "px;z-index:" +
        (1 + row + col) +
        '"><i class="face top"></i><i class="face front"></i><i class="face side"></i></span>';
    }
  return (
    '<div class="hero-art" aria-hidden="true"><div class="packing">' +
    cells +
    '</div><span class="visual-tag">LOT FILL / 12-CELL MAP</span></div>'
  );
}
function renderSetup() {
  $("#mode-demo").setAttribute("aria-pressed", mode === "demo");
  $("#mode-live").setAttribute("aria-pressed", mode === "live");
  $("#mode-demo").disabled = busy;
  $("#mode-live").disabled = busy;
  $("#context").innerHTML =
    '<span class="context-label">' +
    (mode === "demo"
      ? "Browser rehearsal · no wallet"
      : "Aevum testnet · chain 44005") +
    "</span>";
  if (mode === "demo") {
    $("#setup").innerHTML =
      '<div class="tools"><div class="case-field"><label for="scenario">Rehearsal case</label><select id="scenario">' +
      Object.entries(cases)
        .map(
          ([key, name]) =>
            '<option value="' +
            key +
            '" ' +
            (demo.key === key ? "selected" : "") +
            ">" +
            name +
            "</option>",
        )
        .join("") +
      '</select></div><button id="reset" class="ghost" type="button">Reset case ↺</button></div>';
    return;
  }
  const lock = busy ? " disabled" : "";
  $("#setup").innerHTML =
    '<div class="live-tools"><form class="open-form" id="open-lot"><label for="lot-id">Lot number</label><input type="number" id="lot-id" min="1" step="1" placeholder="1" value="' +
    esc(live?.id ?? directLot ?? 1) +
    '" required><button class="ghost"' +
    lock +
    '>Open lot</button></form><div class="actions"><button type="button" id="check-network" class="ghost"' +
    lock +
    '>Check network</button><button type="button" id="toggle-create" class="ghost"' +
    lock +
    ">" +
    (showCreate ? "Close form" : "Create a lot") +
    '</button><button type="button" id="connect" class="ghost"' +
    (busy || account ? " disabled" : "") +
    ">" +
    esc(account ? shorten(account) : "Connect wallet") +
    "</button></div></div>";
}
function createForm() {
  if (!showCreate || mode !== "live") return "";
  const now = new Date(),
    soon = new Date(
      now.getTime() + 24 * 3600 * 1000 - now.getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 16);
  return (
    '<section class="panel create-box"><h2>Create a purchasing lot</h2><form id="create-lot" class="create-form"><label>Lot name<input name="label" maxlength="120" required placeholder="House blend coffee"></label><label>Supplier address<input name="supplier" required spellcheck="false" placeholder="0x…"></label><label>Unit price (tUSD8)<input name="unitPrice" type="text" inputmode="decimal" required placeholder="2.50"></label><label>Total units<input name="targetUnits" type="number" min="1" max="4294967295" step="1" required></label><label>Cutoff (local time)<input name="deadline" type="datetime-local" value="' +
    soon +
    '" required></label><button class="primary" ' +
    (busy ? "disabled" : "") +
    ">Create lot on Aevum</button></form></section>"
  );
}
function renderHero(lot) {
  const state = lot.settled
    ? "Settled"
    : isExpired(lot)
      ? "Cutoff reached"
      : "Taking orders";
  const key = lot.settled ? "settled" : isExpired(lot) ? "expired" : "";
  const unit = mode === "demo" ? "cases" : "units";
  return (
    '<section class="lot-card"><div class="hero"><div class="hero-copy"><span class="pill ' +
    key +
    '">' +
    state +
    '</span><span class="cap">PURCHASE LOT / ' +
    esc(String(lot.id).padStart(3, "0")) +
    "</span><h2>" +
    esc(lot.label) +
    '</h2><p class="description">' +
    (mode === "demo"
      ? "Wholesale order · 10 kg cases"
      : "Fixed-price group purchase") +
    "</p></div>" +
    boxes(lot) +
    '</div><div class="hero-stats"><div><small>Units committed</small><b>' +
    lot.pledgedUnits +
    " / " +
    lot.targetUnits +
    " <em>" +
    unit +
    "</em></b></div><div><small>Per " +
    (mode === "demo" ? "case" : "unit") +
    "</small><b>" +
    esc(lot.unitPrice) +
    " <em>tUSD8</em></b></div><div><small>Supplier total</small><b>" +
    total(lot.unitPrice, lot.targetUnits) +
    " <em>tUSD8</em></b></div></div></section>"
  );
}
function terms(lot) {
  const pct = Math.floor((100 * lot.pledgedUnits) / lot.targetUnits);
  const amountLabel = lot.settled
    ? "Paid to supplier"
    : isExpired(lot)
      ? "Committed before cutoff"
      : "Held for this lot";
  return (
    '<section class="panel detail"><div class="section-top"><h2>Purchase terms</h2><span>' +
    pct +
    '% filled</span></div><div class="progress" aria-hidden="true"><i style="width:' +
    pct +
    '%"></i></div><dl class="terms"><div><dt>Supplier</dt><dd>' +
    (mode === "live" ? explorerAddress(lot.supplier) : esc(lot.supplier)) +
    "</dd></div><div><dt>Order cutoff</dt><dd>" +
    esc(fmtTime(lot.deadline)) +
    "</dd></div><div><dt>" +
    amountLabel +
    "</dt><dd>" +
    total(lot.unitPrice, lot.pledgedUnits) +
    " tUSD8</dd></div><div><dt>Payment trigger</dt><dd>Final unit committed</dd></div></dl></section>"
  );
}
function roleField() {
  if (mode === "live")
    return (
      '<p class="wallet-note">' +
      (account
        ? "Connected buyer · " + esc(shorten(account))
        : "Connect your wallet to commit or claim.") +
      "</p>"
    );
  return (
    '<label for="buyer">Buying as<select id="buyer">' +
    shops
      .map(
        (shop, i) =>
          '<option value="' +
          i +
          '" ' +
          (demo.buyer === i ? "selected" : "") +
          ">" +
          esc(shop) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function resultBox() {
  return (
    '<div class="action-result" role="status">' +
    esc(status) +
    (receipt
      ? " " + link(receipt, "View transaction ↗", "receipt-link")
      : "") +
    "</div>"
  );
}
function purchase(lot) {
  const expired = isExpired(lot),
    myUnits = own(lot),
    remaining = lot.targetUnits - lot.pledgedUnits;
  const term = mode === "demo" ? "cases" : "units",
    isLive = mode === "live",
    needsWallet = isLive && !account,
    lock = busy ? " disabled" : "";
  let actions = "";
  if (lot.settled) {
    actions =
      '<p class="shelf-label">SUPPLIER PAYMENT</p><div class="value">' +
      total(lot.unitPrice, lot.targetUnits) +
      " <small>tUSD8</small></div><p>The final unit released the full lot payment to the supplier.</p>";
  } else if (expired) {
    actions =
      '<div class="total-line"><span>Your available refund</span><b>' +
      total(lot.unitPrice, myUnits) +
      '<small>tUSD8</small></b></div><button class="primary" id="' +
      (needsWallet ? "wallet-action" : "refund") +
      '" ' +
      ((!myUnits && !needsWallet) || busy ? "disabled" : "") +
      ">" +
      (needsWallet ? "Connect wallet" : "Claim refund") +
      '</button><p class="note">Each merchant can reclaim its own contribution after the cutoff.</p>';
  } else {
    actions =
      '<div class="quantity-line"><label for="qty">' +
      (mode === "demo" ? "Cases" : "Units") +
      '</label><div class="stepper"><button type="button" id="minus" aria-label="Decrease quantity"' +
      lock +
      '>−</button><input id="qty" type="number" min="1" max="4294967295" step="1" inputmode="numeric" value="' +
      esc(amount) +
      '"' +
      lock +
      '><button type="button" id="plus" aria-label="Increase quantity"' +
      lock +
      '>+</button></div></div><div class="total-line"><span>Your commitment</span><b><span id="quote">' +
      total(lot.unitPrice, amount) +
      '</span><small>tUSD8</small></b></div><button class="primary" id="' +
      (needsWallet ? "wallet-action" : "pledge") +
      '"' +
      lock +
      ">" +
      (needsWallet ? "Connect wallet" : "Commit " + term) +
      '</button><p class="note">' +
      remaining +
      " " +
      (remaining === 1 ? (mode === "demo" ? "case" : "unit") : term) +
      " available. The full order pays the supplier in one transaction.</p>";
  }
  return (
    '<section class="panel order-panel"><p class="cap">MERCHANT ORDER</p><h2>' +
    (lot.settled
      ? "Lot settled"
      : expired
        ? "Claim your share"
        : "Reserve your share") +
    "</h2>" +
    roleField() +
    (myUnits > 0 && !expired && !lot.settled
      ? '<p class="wallet-note">Already reserved · ' +
        myUnits +
        " " +
        (myUnits === 1 ? (mode === "demo" ? "case" : "unit") : term) +
        " (" +
        total(lot.unitPrice, myUnits) +
        " tUSD8)</p>"
      : "") +
    actions +
    resultBox() +
    "</section>"
  );
}
function ledger(lot) {
  const events =
    mode === "demo"
      ? lot.events
      : [...publishedReceipts, ...liveEvents].filter(
          (event, i, all) =>
            String(event.id) === String(lot.id) &&
            all.findIndex((e) => e.url === event.url) === i,
        );
  return (
    '<section class="panel ledger"><div class="section-top"><h2>' +
    (mode === "demo" ? "Rehearsal activity" : "Lot receipts") +
    "</h2><span>" +
    events.length +
    " " +
    (events.length === 1 ? "entry" : "entries") +
    "</span></div>" +
    (events.length
      ? "<ul>" +
        events
          .map(
            (e) =>
              "<li><b>" +
              esc(e.title) +
              "</b><span>" +
              (e.url ? link(e.url, "Receipt ↗") : esc(e.amount)) +
              "</span></li>",
          )
          .join("") +
        "</ul>"
      : '<p class="detail-note">Published receipts and confirmed actions from this session appear here.</p>') +
    "</section>"
  );
}
let cutoffTimer;
function render() {
  const oldForm = $("#create-lot");
  const drafts = oldForm && showCreate ? new FormData(oldForm) : null;
  renderSetup();
  const lot = lotNow();
  let body = createForm();
  if (mode === "live" && networkProof)
    body +=
      '<p class="network-proof">Verified from Aevum RPC · ' +
      link(
        networkProof.url,
        "Block " + Number(networkProof.block).toLocaleString("en-US"),
      ) +
      " · " +
      esc(networkProof.symbol) +
      " / " +
      esc(networkProof.decimals) +
      " decimals</p>";
  if (!lot)
    body +=
      '<section class="panel live-empty"><p class="cap">CHAIN 44005</p><h2>Open a purchasing lot</h2><p>Enter a lot number to inspect its supplier, terms and current fill.</p>' +
      (network?.faucet
        ? "<p>" + link(network.faucet, "Get test tokens ↗") + "</p>"
        : "") +
      "</section>";
  else
    body +=
      '<div class="board"><div class="left">' +
      renderHero(lot) +
      terms(lot) +
      '</div><div class="right">' +
      purchase(lot) +
      ledger(lot) +
      "</div></div>";
  $("#workspace").innerHTML = body;
  const form = $("#create-lot");
  if (drafts && form)
    for (const [key, value] of drafts) form.elements[key].value = value;
  clearTimeout(cutoffTimer);
  if (lot && !lot.settled && !isExpired(lot) && !busy) {
    const delay = Math.max(1, lot.deadline * 1000 - Date.now() + 25);
    if (delay <= 2147483647) cutoffTimer = setTimeout(render, delay);
  }
  $("#workspace").setAttribute("aria-busy", String(busy));
  $("#notice").textContent = lot ? "" : status;
}
function showMessage(message, url = null) {
  status = message;
  receipt = url;
  const box = $(".action-result");
  if (box)
    box.innerHTML =
      esc(message) +
      (url ? " " + link(url, "View transaction ↗", "receipt-link") : "");
  else $("#notice").textContent = message;
}
function resetScenario(key) {
  demo = openScenario(key);
  amount = key === "cap" ? 4 : 3;
  status =
    key === "cap"
      ? "Try four cases to see how the order limit protects this lot."
      : "";
  receipt = null;
  render();
}
async function switchMode(next) {
  if (busy) return;
  if (mode === next) return;
  mode = next;
  amount =
    mode === "demo" && demo.key !== "expire"
      ? Math.max(
          1,
          demo.targetUnits - demo.pledgedUnits + (demo.key === "cap" ? 1 : 0),
        )
      : 1;
  status = "";
  receipt = null;
  showCreate = false;
  render();
  const seq = ++requestSeq;
  if (next === "live") {
    try {
      const chain = await netPromise();
      network = await chain.getNetworkInfo();
      account = chain.getAccount() || "";
      if (seq !== requestSeq) return;
      if (!network.contractAddress) {
        render();
        showMessage(
          "The public contract address is awaiting deployment. You can explore both outcomes in Guided demo.",
        );
        return;
      }
      await openLive(directLot || live?.id || 1);
    } catch (error) {
      if (seq === requestSeq) showMessage(error.message);
    }
  }
}
async function openLive(id) {
  const seq = ++requestSeq;
  const chain = await netPromise();
  try {
    const data = await chain.readLot(id);
    if (seq !== requestSeq || mode !== "live") return;
    live = data;
    publishedReceipts = [];
    account = chain.getAccount() || "";
    amount = 1;
    status = "";
    receipt = null;
    render();
    const receipts = await loadPublishedReceipts(
      data,
      network ?? (await chain.getNetworkInfo()),
    );
    if (
      seq !== requestSeq ||
      mode !== "live" ||
      live?.id !== data.id ||
      !receipts.length
    )
      return;
    publishedReceipts = receipts;
    const activity = $(".ledger");
    if (activity) activity.outerHTML = ledger(data);
  } catch (error) {
    if (seq !== requestSeq || mode !== "live") return;
    live = null;
    status = error.message;
    receipt = null;
    render();
  }
}
async function connect() {
  const chain = await netPromise();
  account = await chain.connect();
  if (live) await openLive(live.id);
  render();
}
async function action(name, formData = null) {
  if (busy) return;
  if (mode === "demo") {
    try {
      if (name === "refund") {
        rehearseRefund(demo);
        status = "Refund returned to " + shops[demo.buyer] + ".";
      } else {
        rehearsePledge(demo, Number(amount));
        status = demo.settled
          ? "Order filled. The supplier received 30 tUSD8 in this rehearsal."
          : "Your cases are reserved.";
        amount = 1;
      }
    } catch (error) {
      status = error.message;
    }
    render();
    return;
  }
  const chain = await netPromise();
  if (name === "wallet-action" || name === "connect") {
    try {
      await connect();
    } catch (error) {
      showMessage(error.message);
    }
    return;
  }
  const savedForm = formData && Object.fromEntries(formData.entries());
  const restoreForm = () => {
    if (savedForm && $("#create-lot"))
      for (const [k, v] of Object.entries(savedForm))
        $("#create-lot").elements[k].value = v;
  };
  busy = true;
  status = "Waiting for wallet confirmation…";
  receipt = null;
  render();
  restoreForm();
  try {
    let result;
    if (name === "create") {
      if (!account) account = await chain.connect();
      result = await chain.createLot({
        ...savedForm,
        targetUnits: Number(savedForm.targetUnits),
        deadline: Math.floor(new Date(savedForm.deadline).getTime() / 1000),
      });
    } else if (name === "pledge")
      result = await chain.pledge(live.id, Number(amount), showMessage);
    else result = await chain.refund(live.id);
    liveEvents.unshift({
      id: result.id,
      title: {
        create: "Lot created",
        pledge: "Units committed",
        refund: "Refund claimed",
      }[name],
      url: result.url,
    });
    showCreate = false;
    let refreshNote = "";
    try {
      live = await chain.readLot(result.id);
      amount = 1;
    } catch {
      live = null;
      refreshNote = " Reopen the lot to refresh its state.";
    }
    status = "Confirmed on Aevum, lot " + result.id + "." + refreshNote;
    receipt = result.url;
  } catch (error) {
    status = error.message;
    receipt = null;
  } finally {
    busy = false;
    render();
    restoreForm();
    if (!lotNow() && receipt)
      $("#notice").innerHTML =
        esc(status) + " " + link(receipt, "View transaction ↗");
  }
}
function updateAmount(value) {
  amount = value;
  const q = $("#qty");
  if (q) q.value = value;
  const quote = $("#quote");
  if (quote) quote.textContent = total(lotNow().unitPrice, value);
}
document.addEventListener("click", (event) => {
  const id = event.target.closest("button")?.id;
  if (!id || busy) return;
  if (id === "mode-demo" || id === "mode-live")
    switchMode(id === "mode-demo" ? "demo" : "live");
  else if (id === "check-network") {
    const button = $("#check-network");
    button.disabled = true;
    button.textContent = "Reading chain…";
    netPromise()
      .then((c) => c.probeNetwork())
      .then((proof) => {
        networkProof = proof;
        if (mode === "live") render();
      })
      .catch((err) => {
        if (mode === "live") {
          render();
          showMessage(err.message);
        }
      });
  } else if (id === "reset") resetScenario(demo.key);
  else if (id === "toggle-create") {
    showCreate = !showCreate;
    render();
    if (showCreate) $("#create-lot input")?.focus();
  } else if (id === "minus" || id === "plus")
    updateAmount(
      Math.min(
        4294967295,
        Math.max(1, (Number(amount) || 0) + (id === "plus" ? 1 : -1)),
      ),
    );
  else if (["refund", "pledge", "wallet-action", "connect"].includes(id))
    action(id).catch((err) => showMessage(err.message));
});
document.addEventListener("input", (event) => {
  if (event.target.id === "qty") {
    amount = event.target.value;
    const q = $("#quote");
    if (q) q.textContent = amount ? total(lotNow().unitPrice, amount) : "—";
  }
});
document.addEventListener("change", (event) => {
  if (event.target.id === "scenario") resetScenario(event.target.value);
  if (event.target.id === "buyer") {
    demo.buyer = Number(event.target.value);
    status = "";
    receipt = null;
    render();
  }
});
document.addEventListener("submit", (event) => {
  if (event.target.id === "open-lot") {
    event.preventDefault();
    if (!busy)
      openLive($("#lot-id").value).catch((e) => showMessage(e.message));
  }
  if (event.target.id === "create-lot") {
    event.preventDefault();
    action("create", new FormData(event.target)).catch((e) =>
      showMessage(e.message),
    );
  }
});
render();
netPromise()
  .then((chain) =>
    chain.onWalletChange(async () => {
      if (mode !== "live" || busy) return;
      account = chain.getAccount() || "";
      if (live) await openLive(live.id);
      else render();
    }),
  )
  .catch(() => {});
if (directLot && /^\d+$/.test(directLot)) switchMode("live");
