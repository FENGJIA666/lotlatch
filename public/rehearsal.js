export const shops = ["Garden Kiosk", "Depot Coffee", "Elm Street Café"];
export const cases = {
  fill: "Last three cases",
  cap: "Quantity guard",
  expire: "Refund after cutoff",
};

export function openScenario(key) {
  const expired = key === "expire";
  const reservations = expired ? [2, 4, 0] : [0, 5, 4];
  return {
    key,
    id: expired ? 2 : 1,
    label: "House blend coffee",
    supplier: "North Pier Roasters",
    unitPrice: "2.50",
    targetUnits: 12,
    pledgedUnits: reservations.reduce((a, b) => a + b, 0),
    deadline: Math.floor(Date.now() / 1000) + (expired ? -3600 : 48 * 3600),
    settled: false,
    reservations,
    buyer: 0,
    events: expired
      ? [
          { title: "Garden Kiosk committed 2 cases", amount: "5 tUSD8" },
          { title: "Depot Coffee committed 4 cases", amount: "10 tUSD8" },
        ]
      : [
          { title: "Elm Street Café committed 4 cases", amount: "10 tUSD8" },
          { title: "Depot Coffee committed 5 cases", amount: "12.5 tUSD8" },
        ],
  };
}

export function rehearsePledge(lot, units) {
  if (lot.settled || Date.now() / 1000 >= lot.deadline)
    throw new Error("This purchasing window has closed.");
  const room = lot.targetUnits - lot.pledgedUnits;
  if (!Number.isSafeInteger(units) || units < 1)
    throw new Error("Choose a whole number of cases, starting at one.");
  if (units > room)
    throw new Error(
      "Only " +
        room +
        " cases remain. Reduce your quantity to continue. Your share is unchanged.",
    );
  lot.pledgedUnits += units;
  lot.reservations[lot.buyer] += units;
  lot.events.unshift({
    title:
      shops[lot.buyer] +
      " committed " +
      units +
      " " +
      (units === 1 ? "case" : "cases"),
    amount: units * 2.5 + " tUSD8",
  });
  lot.settled = lot.pledgedUnits === lot.targetUnits;
  if (lot.settled)
    lot.events.unshift({
      title: "Full lot paid to North Pier Roasters",
      amount: "30 tUSD8",
    });
}

export function rehearseRefund(lot) {
  const units = lot.reservations[lot.buyer];
  if (lot.settled || Date.now() / 1000 < lot.deadline || !units)
    throw new Error("Choose a merchant with an available refund.");
  lot.reservations[lot.buyer] = 0;
  lot.events.unshift({
    title: shops[lot.buyer] + " claimed a refund",
    amount: units * 2.5 + " tUSD8",
  });
}
