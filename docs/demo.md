# LotLatch demo

[Watch the one-minute browser rehearsal](../public/demo.mp4). The recording uses English captions throughout. It follows the final three cases into a full supplier payment and shows a two-case refund after the cutoff. The recorded interactions use the guided browser workspace.

## Live testnet presentation

**Run time** 3 minutes 35 seconds. Open the lot, the Aevum Testnet explorer and a second, expired lot with a refundable contribution. Use a funded test wallet. Before recording, confirm the supplier address, unit price, remaining quantity and time window from the live lot. Keep the explorer on the transaction itself so the same receipt is easy to find on video.

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:30 | Start on the lot. Point to the total quantity and the units still available. | “Picture a neighbourhood café that needs three cases of house blend coffee. The wholesaler sells lots of twelve. Other cafés nearby would happily take the remaining nine. With LotLatch, each shop commits just its share, and the supplier gets one payment when the lot fills.” |
| 0:30–1:00 | Point to the supplier, price per unit, closing time and existing commitments. Read the displayed values. | “Here’s the offer. We can see who gets paid, what a unit costs and how long the offer stays open. The first merchants have already committed. Their funds are in the contract. I’ll take the remaining units as the last buyer.” |
| 1:00–1:45 | Open the wallet action. Show the remaining quantity and calculated amount. Confirm the required wallet prompts and wait for the receipt. | “My share is the remaining quantity times the unit price. The wallet shows the amount I’m committing in test tUSD8. My contribution completes the lot. At that point the contract has everything it needs to pay the named supplier.” |
| 1:45–2:25 | Open the confirmed final contribution transaction. Show its success, the official tUSD8 contract, and the token transfer whose recipient is the supplier. Read the exact amount and compare it with the lot total. | “Here’s the payment on Aevum. This transfer goes to the supplier address from the offer. The amount matches the whole lot, including the earlier commitments. The last merchant and the supplier can both open this same receipt.” |
| 2:25–3:05 | Switch to the second, expired lot. Show the unfilled quantity, switch to a contributing wallet, claim its refund, then open that confirmed receipt. | “Now imagine the order closes a few units short. This merchant can claim the amount it put in. Here’s the refund going back to its wallet. Each shop can do this independently.” |
| 3:05–3:35 | Return to the two lot results. End on the supplier payment receipt and the public demo link. | “A wholesaler wants one complete order. A stall wants to buy only what it can use. LotLatch gives both sides the same terms, the same deadline and a receipt they can check for themselves. A natural first pilot is one distributor, one regular order cycle and a group of merchants already buying from its catalogue.” |

For the guided coffee rehearsal, the numbers are 12 cases at 2.50 tUSD8 each, with nine already reserved. The last café contributes 7.50 tUSD8 for three cases, bringing the supplier total to 30 tUSD8. The expired-lot example returns 5 tUSD8 for two cases. The guided rehearsal runs in the browser. Use the amounts and receipts from the live lot for the testnet presentation.

### Live presentation notes

Use actual displayed amounts in the narration. Say “confirmed” after the explorer or the app shows a successful receipt. If a block takes longer than the available slot, open a previously confirmed transaction for the same release and introduce it as the earlier run. For a recorded cut, keep both transaction links with the demo and identify cuts across the confirmation wait. The contract controls payment. The supplier handles delivery.
