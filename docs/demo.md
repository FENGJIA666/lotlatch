# LotLatch demo

[Watch the 75-second transaction replay](../public/demo.mp4). English captions follow two confirmed orders on QDay Aevum Testnet, chain 44005. The recording opens the purchasing desk and the explorer after the transactions were confirmed. Each receipt can be opened independently.

| Time | Screen | What to follow |
| --- | --- | --- |
| 0:00–0:09 | [Settled lot](https://fengjia666.github.io/lotlatch/?lot=1) | Riverside co-op orders three oat milk cases at 0.25 tUSD8 each. |
| 0:09–0:18 | [First pledge](https://explorer-test.qday.info/tx/0x1a19baee927478deecd145fb8de5a004ea3dc89430a57e31f48dc7639a9f0d27) | The first buyer transfers 0.50 tUSD8 to LotLatch for two cases. |
| 0:18–0:38 | [Final pledge and supplier transfer](https://explorer-test.qday.info/tx/0x29afa143acea3c3327084a647c55399f06abf4a8065daeafc36edcc6edcf09ef?tab=token_transfers) | The second buyer adds 0.25 tUSD8. In the same transaction, the contract pays all 0.75 tUSD8 to the supplier wallet ending in B0F4. |
| 0:38–0:47 | [Expired lot](https://fengjia666.github.io/lotlatch/?lot=2) | One of twelve units was reserved before the cutoff. |
| 0:47–0:56 | [Original contribution](https://explorer-test.qday.info/tx/0x82e854695c238dc9fa21001df2ff311a8851c364d5d432cd579560799d3dc80a?tab=token_transfers) | The buyer for this lot contributes 0.25 tUSD8 from the wallet ending in B0F4. |
| 0:56–1:06 | [Confirmed buyer refund](https://explorer-test.qday.info/tx/0x06c381f32c9786b8a927b033b6c19532c6a9b717bec787a0d346266933f40cce) | The same buyer initiates the refund. The official tUSD8 transfer sends the funds from LotLatch back to that wallet. |
| 1:06–1:15 | [Purchasing desk](https://fengjia666.github.io/lotlatch/?lot=2) | Use either lot’s receipt link to follow its payment outcome in the explorer. |

## Live presentation guide

Allow 3 minutes 35 seconds for the finalist call. Open both lot links and their receipts before presenting. A presenter who executes a fresh order can read its new amounts and open its receipts after confirmation.

| Time | Show and say |
| --- | --- |
| 0:00–0:30 | Show the three-case oat milk order. “One shop can use two cases. Its neighbour wants one. Their supplier sells all three together. LotLatch lets each take exactly its share.” |
| 0:30–1:10 | Open the first pledge receipt. Point to the buyer, LotLatch and the amount. “Two cases at 0.25 each put 0.50 tUSD8 into the order.” |
| 1:10–1:55 | Open the final pledge’s token transfers and compare the two rows with the named supplier in the desk. “One final case completes the whole lot. The buyer contributes 0.25. The supplier receives 0.75 in the same transaction.” |
| 1:55–2:45 | Switch to the second lot and show the cutoff. Open the original pledge and refund receipts side by side. “This buyer reserved one of twelve cases. The window closed short. Follow its address in both receipts to see the 0.25 tUSD8 return to the same wallet.” |
| 2:45–3:10 | Show the two receipts directly from the desk. “Each merchant can check the money movement independently. The supplier handles fulfillment and the contract handles payment.” |
| 3:10–3:35 | Finish on the settled lot. “One distributor and its existing buying group could start with a recurring order. We would measure how often lots fill, time spent reconciling payments and which shops return the following cycle.” |
